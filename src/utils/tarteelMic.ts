export interface TarteelVoiceFrame {
  /** Normalized mic volume 0..1 for the live pulsing Tarteel circle */
  level: number;
  /** 12 bar heights (12..100) for compact sound wave display */
  waveBars: number[];
  /** Whether voice energy currently exceeds room noise floor */
  isSpeaking: boolean;
}

export interface TarteelMicOptions {
  /** Called at ~30fps with smooth live voice level & wave bars */
  onVoiceFrame?: (frame: TarteelVoiceFrame) => void;
  /** Whether to stream audio to cloud Whisper API (defaults to false for 100% local, zero-quota recitation) */
  enableCloudTranscription?: boolean;
  /** Called immediately whenever AI returns spoken Arabic words for a 1s chunk */
  onTranscript?: (arabicText: string) => void;
  /** Optional check: when true, discard captured audio (e.g., while Sheikh MP3 plays) */
  shouldIgnoreAudio?: () => boolean;
  /** Called only on hard fatal failure (e.g. permission denied or unsupported browser) */
  onError?: (kind: 'denied' | 'unsupported' | 'network', message: string) => void;
  /** Called when mic opens and closes */
  onStateChange?: (active: boolean) => void;
}

export interface TarteelMicController {
  stop: () => void;
  isActive: () => boolean;
}

const TARGET_SAMPLE_RATE = 16000;
const RING_SECONDS = 5;
const RING_CAPACITY = TARGET_SAMPLE_RATE * RING_SECONDS;
const PRE_ROLL_SAMPLES = Math.round(TARGET_SAMPLE_RATE * 0.24); // 240ms pre-roll so words never clip at boundaries
const MAX_CHUNK_SAMPLES = Math.round(TARGET_SAMPLE_RATE * 1.35);
const MAX_CONCURRENT_REQUESTS = 4;
const FETCH_TIMEOUT_MS = 4000;
const SEQ_WAIT_SKIP_MS = 1400;

function downsampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate <= TARGET_SAMPLE_RATE) {
    return input;
  }
  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    out[i] = count > 0 ? sum / count : 0;
  }
  return out;
}

function encodeWavBase64(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): string {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Mono
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  // Soft-voice auto-normalization: boost quiet speech cleanly (up to 7.5x) so Gemini hears whispers clearly
  let peak = 0;
  for (let i = 0; i < numSamples; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  const boostGain = peak >= 0.0025 && peak < 0.35 ? Math.min(7.5, 0.45 / peak) : 1;

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] * boostGain));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Starts a single continuous silent Tarteel-style microphone session:
 * - Opens getUserMedia({ audio: true }) ONCE with zero chimes/beeps
 * - Uses AudioContext + AnalyserNode for real-time pulsing wave + voice detection
 * - Captures continuous PCM WAV slices & streams concurrently without blocking/stalling
 * - Auto-recovers silently if OS interrupts the recorder, AudioContext, or track
 */
export async function startTarteelMic(
  options: TarteelMicOptions,
): Promise<TarteelMicController> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    options.onError?.(
      'unsupported',
      'المتصفح لا يدعم تشغيل الميكروفون — يمكنك استخدام الكتابة أدناه.',
    );
    return {
      stop: () => {},
      isActive: () => false,
    };
  }

  let closedByUser = false;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let zeroGainNode: GainNode | null = null;
  let mediaRecorder: MediaRecorder | null = null;
  let rafId: number | null = null;
  let heartbeatTimer: number | null = null;
  let healTimer: number | null = null;
  let active = false;

  // Rolling 16kHz PCM ring buffer for header-safe WAV slices
  const pcmRing = new Float32Array(RING_CAPACITY);
  let totalWrittenSamples = 0;
  let lastDispatchedSample = 0;
  let webmHeaderBlob: Blob | null = null;
  let useRecorderFallback = false;

  // Live voice energy tracking
  const noiseSamples: number[] = [];
  let noiseFloor = 0.008;
  let smoothLevel = 0;
  let lastUiTickAt = 0;
  let lastProcessTickAt = 0;
  let hadVoiceInWindow = false;
  let voiceFramesInWindow = 0;
  let lastSpokenAt = 0;
  let nextSeq = 1;
  let nextExpectedSeq = 1;
  const completedBySeq = new Map<number, string>();
  const seqCreatedAt = new Map<number, number>();
  let pendingQueueCount = 0;
  let offlineNotified = false;

  // Analyser state shared across RAF + interval heartbeat
  let speechWindowStart = 0;
  let peakRmsInWindow = 0;
  let silenceStreakStart = 0;
  let flushedForPause = true;

  const acquireResources = async (): Promise<boolean> => {
    if (closedByUser) return false;
    try {
      let s: MediaStream;
      try {
        s = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch {
        s = await navigator.mediaDevices.getUserMedia({audio: true});
      }
      if (closedByUser) {
        for (const t of s.getTracks()) t.stop();
        return false;
      }
      stream = s;

      // Silent auto-heal if browser/OS drops hardware track unexpectedly
      for (const track of s.getTracks()) {
        track.onended = () => {
          if (closedByUser) return;
          if (healTimer !== null) window.clearTimeout(healTimer);
          healTimer = window.setTimeout(() => {
            if (!closedByUser) {
              cleanupStreamOnly();
              void acquireResources();
            }
          }, 220);
        };
      }

      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;

      if (!AudioCtxCtor) {
        options.onError?.('unsupported', 'المتصفح لا يدعم معالجة الصوت.');
        return false;
      }

      const ctx = new AudioCtxCtor();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      ctx.onstatechange = () => {
        if (!closedByUser && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
      };
      audioCtx = ctx;

      const src = ctx.createMediaStreamSource(s);
      sourceNode = src;

      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      an.smoothingTimeConstant = 0.55;
      src.connect(an); // Never connected to ctx.destination -> 100% silent
      analyser = an;

      // Passive 2048-sample (~42ms) PCM capture routed through strict zero-gain silencer node
      try {
        const sp = ctx.createScriptProcessor(2048, 1, 1);
        const zGain = ctx.createGain();
        zGain.gain.value = 0;
        sp.onaudioprocess = (ev) => {
          if (closedByUser || options.shouldIgnoreAudio?.()) return;
          const raw = ev.inputBuffer.getChannelData(0);
          const down = downsampleTo16k(raw, ctx.sampleRate);
          for (let i = 0; i < down.length; i++) {
            pcmRing[totalWrittenSamples % RING_CAPACITY] = down[i];
            totalWrittenSamples++;
          }
        };
        src.connect(sp);
        sp.connect(zGain);
        zGain.connect(ctx.destination);
        scriptNode = sp;
        zeroGainNode = zGain;
        useRecorderFallback = false;
      } catch {
        useRecorderFallback = true;
        startContinuousRecorder(s);
      }

      startAnalyserLoop();
      active = true;
      options.onStateChange?.(true);
      return true;
    } catch {
      if (!closedByUser) {
        options.onError?.(
          'denied',
          'يرجى السماح بصلاحية الميكروفون أو استخدام الكتابة أدناه للتصحيح.',
        );
      }
      return false;
    }
  };

  const flushOrderedTranscripts = () => {
    const nowMs = performance.now();
    // Skip any stalled earlier sequence if newer chunks are already waiting past SEQ_WAIT_SKIP_MS
    while (!completedBySeq.has(nextExpectedSeq) && nextExpectedSeq < nextSeq) {
      const startedAt = seqCreatedAt.get(nextExpectedSeq);
      const hasNewerReady = Array.from(completedBySeq.keys()).some(
        (k) => k > nextExpectedSeq,
      );
      if (
        hasNewerReady &&
        startedAt !== undefined &&
        nowMs - startedAt >= SEQ_WAIT_SKIP_MS
      ) {
        seqCreatedAt.delete(nextExpectedSeq);
        nextExpectedSeq++;
      } else {
        break;
      }
    }

    while (completedBySeq.has(nextExpectedSeq)) {
      const txt = completedBySeq.get(nextExpectedSeq) || '';
      completedBySeq.delete(nextExpectedSeq);
      seqCreatedAt.delete(nextExpectedSeq);
      nextExpectedSeq++;
      if (txt && !closedByUser && !options.shouldIgnoreAudio?.()) {
        options.onTranscript?.(txt);
      }
    }
  };

  const sendPayloadAsync = (
    payloadPromise: Promise<{base64: string; mimeType: string}>,
  ) => {
    const mySeq = nextSeq++;
    seqCreatedAt.set(mySeq, performance.now());
    pendingQueueCount++;
    const abortCtrl = new AbortController();
    const timeoutId = window.setTimeout(() => {
      abortCtrl.abort();
    }, FETCH_TIMEOUT_MS);

    void payloadPromise
      .then(async ({base64, mimeType}) => {
        if (closedByUser || options.shouldIgnoreAudio?.() || base64.length < 64) {
          if (mySeq >= nextExpectedSeq) completedBySeq.set(mySeq, '');
          flushOrderedTranscripts();
          return;
        }

        const resp = await fetch('/api/transcribe-quran', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            audioBase64: base64,
            mimeType,
          }),
          signal: abortCtrl.signal,
        });

        if (!resp.ok) {
          if (mySeq >= nextExpectedSeq) completedBySeq.set(mySeq, '');
          flushOrderedTranscripts();
          return;
        }

        const json = (await resp.json()) as {
          ok?: boolean;
          text?: string;
          reason?: string;
        };
        if (closedByUser || options.shouldIgnoreAudio?.()) {
          if (mySeq >= nextExpectedSeq) completedBySeq.set(mySeq, '');
          flushOrderedTranscripts();
          return;
        }

        if (mySeq >= nextExpectedSeq) {
          if (json.ok && typeof json.text === 'string' && json.text.trim()) {
            completedBySeq.set(mySeq, json.text.trim());
          } else {
            completedBySeq.set(mySeq, '');
            if (json.reason === 'no_api_key' && !offlineNotified) {
              offlineNotified = true;
              options.onError?.(
                'network',
                'الذكاء الاصطناعي للتعرف الصوتي غير متاح حالياً — يمكنك استخدام الكتابة أدناه.',
              );
            }
          }
        }
        flushOrderedTranscripts();
      })
      .catch(() => {
        if (mySeq >= nextExpectedSeq) completedBySeq.set(mySeq, '');
        flushOrderedTranscripts();
        if (
          typeof navigator !== 'undefined' &&
          !navigator.onLine &&
          !offlineNotified
        ) {
          offlineNotified = true;
          options.onError?.(
            'network',
            'يرجى الاتصال بالإنترنت للتصحيح الصوتي الذكي، أو استخدام الكتابة أدناه.',
          );
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        pendingQueueCount = Math.max(0, pendingQueueCount - 1);
      });
  };

  const dispatchAudioSlice = (fallbackBlob?: Blob) => {
    const cloudTranscription = options.enableCloudTranscription !== false;
    if (
      closedByUser ||
      options.shouldIgnoreAudio?.() ||
      !cloudTranscription
    ) {
      hadVoiceInWindow = false;
      voiceFramesInWindow = 0;
      lastDispatchedSample = totalWrittenSamples;
      return;
    }

    // Never wipe pending voice flags if queue is temporarily full — let next tick send it!
    if (pendingQueueCount >= MAX_CONCURRENT_REQUESTS) {
      return;
    }

    const spokeEnough = hadVoiceInWindow && voiceFramesInWindow >= 1;
    if (!spokeEnough) {
      hadVoiceInWindow = false;
      voiceFramesInWindow = 0;
      lastDispatchedSample = totalWrittenSamples;
      return;
    }

    const availableSamples = Math.min(RING_CAPACITY, totalWrittenSamples);
    const deltaSamples = totalWrittenSamples - lastDispatchedSample;
    const startOffset =
      availableSamples > 0
        ? Math.max(
            totalWrittenSamples - availableSamples,
            Math.max(0, lastDispatchedSample - PRE_ROLL_SAMPLES),
          )
        : 0;
    const clampedLength = Math.min(
      MAX_CHUNK_SAMPLES,
      Math.max(0, totalWrittenSamples - startOffset),
    );

    if (deltaSamples >= TARGET_SAMPLE_RATE * 0.14 && clampedLength >= TARGET_SAMPLE_RATE * 0.26) {
      hadVoiceInWindow = false;
      voiceFramesInWindow = 0;
      lastDispatchedSample = totalWrittenSamples;
      const slice = new Float32Array(clampedLength);
      for (let i = 0; i < clampedLength; i++) {
        slice[i] = pcmRing[(startOffset + i) % RING_CAPACITY];
      }
      const wavBase64 = encodeWavBase64(slice, TARGET_SAMPLE_RATE);
      sendPayloadAsync(
        Promise.resolve({
          base64: wavBase64,
          mimeType: 'audio/wav',
        }),
      );
    } else if (fallbackBlob && fallbackBlob.size > 400) {
      hadVoiceInWindow = false;
      voiceFramesInWindow = 0;
      lastDispatchedSample = totalWrittenSamples;
      const targetBlob =
        webmHeaderBlob && webmHeaderBlob !== fallbackBlob && fallbackBlob.type.includes('webm')
          ? new Blob([webmHeaderBlob, fallbackBlob], {type: fallbackBlob.type})
          : fallbackBlob;
      sendPayloadAsync(
        blobToBase64(targetBlob).then((b64) => ({
          base64: b64,
          mimeType: targetBlob.type || 'audio/webm',
        })),
      );
    }
  };

  const startContinuousRecorder = (s: MediaStream) => {
    if (closedByUser || typeof MediaRecorder === 'undefined') return;
    try {
      const preferredMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const mimeType =
        preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const rec = mimeType
        ? new MediaRecorder(s, {mimeType})
        : new MediaRecorder(s);

      rec.ondataavailable = (ev) => {
        if (closedByUser) return;
        if (!webmHeaderBlob && ev.data.size > 0) {
          webmHeaderBlob = ev.data;
        }
        if (ev.data.size > 0) {
          dispatchAudioSlice(ev.data);
        }
      };

      rec.onerror = () => {
        if (closedByUser) return;
        window.setTimeout(() => {
          if (!closedByUser && stream && stream.active) {
            startContinuousRecorder(stream);
          }
        }, 180);
      };

      rec.onstop = () => {
        if (closedByUser) return;
        window.setTimeout(() => {
          if (!closedByUser && stream && stream.active) {
            startContinuousRecorder(stream);
          }
        }, 180);
      };

      mediaRecorder = rec;
      rec.start(450);
    } catch {
      // ignore
    }
  };

  const startAnalyserLoop = () => {
    if (!analyser) return;
    const timeBuf = new Uint8Array(analyser.fftSize);
    const freqBuf = new Uint8Array(analyser.frequencyBinCount);
    speechWindowStart = 0;
    peakRmsInWindow = 0;
    silenceStreakStart = 0;
    flushedForPause = true;

    const processAudioFrame = (now: number, updateUi: boolean) => {
      if (closedByUser || !analyser) return;
      lastProcessTickAt = now;

      if (audioCtx && audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }

      analyser.getByteTimeDomainData(timeBuf);
      analyser.getByteFrequencyData(freqBuf);

      let sumSq = 0;
      for (let i = 0; i < timeBuf.length; i++) {
        const centered = (timeBuf[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / timeBuf.length);

      // Keep noise floor tightly bounded so even very quiet/soft recitation is detected cleanly
      if (noiseSamples.length < 18) {
        noiseSamples.push(rms);
        const avg = noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length;
        noiseFloor = Math.max(0.0018, Math.min(0.0075, avg));
      } else if (rms < noiseFloor * 1.35) {
        noiseFloor = Math.max(0.0018, Math.min(0.0075, noiseFloor * 0.96 + rms * 0.04));
      }

      const speechThreshold = Math.max(0.0036, noiseFloor * 1.35);
      const ignoredNow = Boolean(options.shouldIgnoreAudio?.());
      const rawSpeaking = rms >= speechThreshold && !ignoredNow;
      if (rawSpeaking) {
        lastSpokenAt = now;
      }
      // 180ms speech hangover so soft endings / madd letters stay active cleanly without lagging silence freeze
      const isSpeaking =
        !ignoredNow && (rawSpeaking || (lastSpokenAt > 0 && now - lastSpokenAt < 180));

      if (isSpeaking) {
        hadVoiceInWindow = true;
        voiceFramesInWindow++;
        if (speechWindowStart === 0) speechWindowStart = now;
        if (rms > peakRmsInWindow) peakRmsInWindow = rms;
        silenceStreakStart = 0;
        flushedForPause = false;

        // Fast PCM WAV flush on syllable dip after >=240ms OR steady 360ms window while speaking continuously
        if (!useRecorderFallback) {
          const speechDur = now - speechWindowStart;
          const isDip = speechDur >= 240 && rms < peakRmsInWindow * 0.62;
          if ((isDip || speechDur >= 360) && pendingQueueCount < MAX_CONCURRENT_REQUESTS) {
            speechWindowStart = now;
            peakRmsInWindow = rms;
            dispatchAudioSlice();
          }
        }
      } else {
        if (silenceStreakStart === 0) silenceStreakStart = now;
        // Fast pause flush after >= 90ms quiet following spoken audio
        if (
          !flushedForPause &&
          hadVoiceInWindow &&
          now - silenceStreakStart >= 90
        ) {
          if (useRecorderFallback) {
            flushedForPause = true;
            speechWindowStart = 0;
            peakRmsInWindow = 0;
            try {
              if (mediaRecorder && mediaRecorder.state === 'recording') {
                mediaRecorder.requestData();
              }
            } catch {
              // ignore
            }
          } else if (pendingQueueCount < MAX_CONCURRENT_REQUESTS) {
            flushedForPause = true;
            speechWindowStart = 0;
            peakRmsInWindow = 0;
            dispatchAudioSlice();
          }
        } else if (now - silenceStreakStart >= 280) {
          speechWindowStart = 0;
          peakRmsInWindow = 0;
        }
      }

      // Also auto-flush stalled sequences if a newer response was stuck waiting on timeout
      flushOrderedTranscripts();

      if (updateUi && now - lastUiTickAt >= 32) {
        lastUiTickAt = now;
        const rawNorm = rawSpeaking
          ? Math.max(
              0.08,
              Math.min(1, (rms - noiseFloor * 0.9) / Math.max(0.06, noiseFloor * 5.0)),
            )
          : 0;
        smoothLevel =
          rawNorm > smoothLevel
            ? smoothLevel * 0.32 + rawNorm * 0.68
            : smoothLevel * 0.58 + rawNorm * 0.42;
        if (!rawSpeaking && smoothLevel < 0.04) {
          smoothLevel = 0;
        }

        const bars: number[] = [];
        for (let b = 0; b < 12; b++) {
          const bin = freqBuf[2 + b * 2] || 0;
          bars.push(
            Math.min(
              100,
              Math.max(12, Math.round((bin / 200) * 100 + (rawSpeaking ? 16 : 0))),
            ),
          );
        }
        options.onVoiceFrame?.({
          level: smoothLevel,
          waveBars: bars,
          isSpeaking: rawSpeaking,
        });
      }
    };

    const tick = (now: number) => {
      if (closedByUser || !analyser) {
        rafId = null;
        return;
      }
      processAudioFrame(now, true);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    // Backup interval heartbeat so audio streaming NEVER stops if RAF throttles
    if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
    heartbeatTimer = window.setInterval(() => {
      if (closedByUser || !analyser) return;
      const now = performance.now();
      if (now - lastProcessTickAt >= 120) {
        processAudioFrame(now, false);
      } else {
        flushOrderedTranscripts();
      }
    }, 120);
  };

  const cleanupStreamOnly = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    try {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.ondataavailable = null;
        mediaRecorder.onerror = null;
        mediaRecorder.onstop = null;
        mediaRecorder.stop();
      }
    } catch {
      // ignore
    }
    mediaRecorder = null;

    try {
      scriptNode?.disconnect();
      zeroGainNode?.disconnect();
      sourceNode?.disconnect();
      analyser?.disconnect();
    } catch {
      // ignore
    }
    scriptNode = null;
    zeroGainNode = null;
    sourceNode = null;
    analyser = null;

    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      stream = null;
    }
  };

  await acquireResources();

  return {
    stop: () => {
      if (closedByUser) return;
      closedByUser = true;
      active = false;
      if (healTimer !== null) {
        window.clearTimeout(healTimer);
        healTimer = null;
      }
      cleanupStreamOnly();
      options.onVoiceFrame?.({
        level: 0,
        waveBars: [16, 20, 26, 22, 18, 24, 28, 20, 16, 22, 18, 14],
        isSpeaking: false,
      });
      options.onStateChange?.(false);
    },
    isActive: () => active && !closedByUser,
  };
}
