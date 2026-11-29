import {getAyahAudioUrl} from '../data/reciters';
import {ReciterId} from '../types';
import {AUDIO_CACHE_NAME} from './offlineAudioCache';
import {readAudioBlobFromIdb} from './offlineDb';

// Official Quran.com v4 Recitation IDs with exact word-level millisecond segments
const QURAN_COM_RECITATION_IDS: Partial<Record<ReciterId, number>> = {
  abdulbasit: 2,
  sudais: 3,
  shatri: 4,
  rifai: 5,
  husary: 6,
  alafasy: 7,
  minshawi: 9,
  shuraim: 10,
  tablawi: 11,
};

interface AyahWordTimingCacheEntry {
  audioUrl: string;
  segments: Array<[number, number, number, number]>; // [0-based, 1-based, startMs, endMs]
}

const wordTimingCache = new Map<string, AyahWordTimingCacheEntry | null>();

async function fetchQuranComWordTimings(
  reciterId: ReciterId,
  surahNumber: number,
  ayahNumber: number,
): Promise<AyahWordTimingCacheEntry | null> {
  const qcomId = QURAN_COM_RECITATION_IDS[reciterId];
  if (!qcomId) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const cacheKey = `${qcomId}:${surahNumber}:${ayahNumber}`;
  if (wordTimingCache.has(cacheKey)) {
    return wordTimingCache.get(cacheKey) || null;
  }

  try {
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller
      ? window.setTimeout(() => controller.abort(), 3200)
      : 0;
    const res = await fetch(
      `https://api.quran.com/api/v4/recitations/${qcomId}/by_ayah/${surahNumber}:${ayahNumber}?fields=segments`,
      controller ? {signal: controller.signal} : undefined,
    );
    if (timer) window.clearTimeout(timer);
    if (!res.ok) {
      wordTimingCache.set(cacheKey, null);
      return null;
    }
    const json = (await res.json()) as {
      audio_files?: Array<{
        url?: string;
        segments?: Array<[number, number, number, number]>;
      }>;
    };
    const file = json?.audio_files?.[0];
    if (
      !file?.url ||
      !Array.isArray(file.segments) ||
      file.segments.length === 0
    ) {
      wordTimingCache.set(cacheKey, null);
      return null;
    }
    const cleanUrl = file.url.startsWith('http')
      ? file.url
      : `https://audio.qurancdn.com/${file.url}`;
    const entry: AyahWordTimingCacheEntry = {
      audioUrl: cleanUrl,
      segments: file.segments,
    };
    wordTimingCache.set(cacheKey, entry);
    return entry;
  } catch {
    return null;
  }
}

/**
 * Computes phonological speech weight for an Arabic Quranic token so we can map
 * exact word index within an ayah recitation to its acoustic time slice when no API segments exist.
 */
function getArabicTokenWeight(token: string): number {
  const letters = token.replace(/[\s\u06D6-\u06ED]/g, '');
  let weight = 0;
  for (const ch of letters) {
    if ('اويى'.includes(ch) || ch === '\u0670' || ch === '\u0653') {
      weight += 1.85;
    } else if (ch === '\u0651') {
      weight += 0.65;
    } else if (/[\u064B-\u065F]/.test(ch)) {
      weight += 0.2;
    } else if (/[\u0621-\u064A]/.test(ch)) {
      weight += 1.0;
    }
  }
  return Math.max(1.8, weight);
}

function computeWordTimeRatios(
  tokens: string[],
  targetWordIdx: number,
): {startRatio: number; endRatio: number} {
  if (tokens.length <= 1 || targetWordIdx < 0 || targetWordIdx >= tokens.length) {
    return {startRatio: 0, endRatio: 1};
  }
  const weights = tokens.map(getArabicTokenWeight);
  const total = weights.reduce((acc, w) => acc + w, 0);
  if (total <= 0) return {startRatio: 0, endRatio: 1};

  let before = 0;
  for (let i = 0; i < targetWordIdx; i++) {
    before += weights[i];
  }
  const current = weights[targetWordIdx];
  const padBefore = Math.min(0.03, 0.07 / tokens.length);
  const padAfter = Math.min(0.045, 0.09 / tokens.length);

  return {
    startRatio: Math.max(0, before / total - padBefore),
    endRatio: Math.min(1, (before + current) / total + padAfter),
  };
}

/**
 * Finds local energy valleys around expected start/end so the Sheikh snippet starts
 * cleanly before the word and stops right after the word without cutting syllables.
 */
function findWordSliceBoundsInBuffer(
  buffer: AudioBuffer,
  startRatio: number,
  endRatio: number,
): {startSec: number; endSec: number} {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const totalSec = buffer.duration;
  const frameLen = Math.max(1, Math.floor(sr * 0.015));
  const frameCount = Math.floor(data.length / frameLen);
  if (frameCount < 8) {
    return {startSec: 0, endSec: totalSec};
  }

  const energies = new Float32Array(frameCount);
  let peak = 0;
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const base = f * frameLen;
    for (let i = 0; i < frameLen; i++) {
      const v = data[base + i];
      sum += v * v;
    }
    const rms = Math.sqrt(sum / frameLen);
    energies[f] = rms;
    if (rms > peak) peak = rms;
  }

  const silenceThreshold = Math.max(0.004, peak * 0.045);
  let firstSpeechFrame = 0;
  while (
    firstSpeechFrame < frameCount - 1 &&
    energies[firstSpeechFrame] < silenceThreshold
  ) {
    firstSpeechFrame++;
  }
  let lastSpeechFrame = frameCount - 1;
  while (
    lastSpeechFrame > firstSpeechFrame &&
    energies[lastSpeechFrame] < silenceThreshold
  ) {
    lastSpeechFrame--;
  }

  const speechStartSec = Math.max(0, (firstSpeechFrame * frameLen) / sr - 0.04);
  const speechEndSec = Math.min(
    totalSec,
    ((lastSpeechFrame + 1) * frameLen) / sr + 0.05,
  );
  const activeSpan = Math.max(0.4, speechEndSec - speechStartSec);

  let rawStartSec = speechStartSec + startRatio * activeSpan;
  let rawEndSec = speechStartSec + endRatio * activeSpan;

  const snapSearchFrames = Math.ceil(0.16 / 0.015);
  const snapToValley = (targetSec: number): number => {
    const center = Math.round((targetSec * sr) / frameLen);
    const from = Math.max(firstSpeechFrame, center - snapSearchFrames);
    const to = Math.min(lastSpeechFrame, center + snapSearchFrames);
    let bestFrame = center;
    let bestEnergy = Number.POSITIVE_INFINITY;
    for (let f = from; f <= to; f++) {
      if (energies[f] < bestEnergy) {
        bestEnergy = energies[f];
        bestFrame = f;
      }
    }
    return (bestFrame * frameLen) / sr;
  };

  if (startRatio > 0.02) {
    rawStartSec = Math.max(speechStartSec, snapToValley(rawStartSec) - 0.03);
  } else {
    rawStartSec = speechStartSec;
  }

  if (endRatio < 0.98) {
    rawEndSec = Math.min(speechEndSec, snapToValley(rawEndSec) + 0.06);
  } else {
    rawEndSec = speechEndSec;
  }

  if (rawEndSec - rawStartSec < 0.55) {
    rawEndSec = Math.min(totalSec, rawStartSec + 0.65);
  }

  return {
    startSec: Math.max(0, rawStartSec),
    endSec: Math.min(totalSec, rawEndSec),
  };
}

let activeWordCtx: AudioContext | null = null;
let activeWordSource: AudioBufferSourceNode | null = null;
let activeWordAudioEl: HTMLAudioElement | null = null;
let activeWordStopTimer: number | null = null;
let activeBlobUrl: string | null = null;
let activeSessionId = 0;

export function stopSheikhWordPlayback(): void {
  activeSessionId++;
  if (activeWordStopTimer !== null) {
    window.clearTimeout(activeWordStopTimer);
    activeWordStopTimer = null;
  }
  if (activeWordSource) {
    try {
      activeWordSource.stop();
    } catch {
      // ignore
    }
    activeWordSource = null;
  }
  if (activeWordCtx) {
    activeWordCtx.close().catch(() => {});
    activeWordCtx = null;
  }
  if (activeWordAudioEl) {
    activeWordAudioEl.pause();
    activeWordAudioEl.currentTime = 0;
  }
  if (activeBlobUrl) {
    URL.revokeObjectURL(activeBlobUrl);
    activeBlobUrl = null;
  }
}

async function loadDecodableAudioBytes(url: string): Promise<ArrayBuffer | null> {
  try {
    const idbBlob = await readAudioBlobFromIdb(url);
    if (idbBlob && idbBlob.size > 0) {
      return await idbBlob.arrayBuffer();
    }
  } catch {
    // continue
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const cachedRes = (await cache.match(url)) || (await caches.match(url));
      if (cachedRes && cachedRes.type !== 'opaque' && cachedRes.ok) {
        return await cachedRes.arrayBuffer();
      }
    } catch {
      // continue
    }
  }

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const res = await fetch(url, {mode: 'cors'});
      if (res.ok) {
        return await res.arrayBuffer();
      }
    } catch {
      // ignore CORS fetch failure
    }
  }

  return null;
}

/**
 * Pronounces ONLY the specific target word in the selected Sheikh's real voice:
 * 1) Uses exact millisecond word-level segments from Quran.com v4 recitations API when available
 * 2) Falls back to acoustic energy-valley slicing of the Sheikh's offline/online EveryAyah MP3
 */
export async function playSheikhSingleWord(opts: {
  reciterId: ReciterId;
  surahNumber: number;
  ayahNumber: number;
  ayahTokens: string[];
  targetWordIdx: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}): Promise<void> {
  stopSheikhWordPlayback();
  const mySession = activeSessionId;

  const {
    reciterId,
    surahNumber,
    ayahNumber,
    ayahTokens,
    targetWordIdx,
    onStart,
    onEnd,
    onError,
  } = opts;

  onStart?.();

  // Check for exact millisecond segments in the chosen Sheikh's recitation
  const timingInfo = await fetchQuranComWordTimings(
    reciterId,
    surahNumber,
    ayahNumber,
  );
  if (mySession !== activeSessionId) return;

  let exactStartSec: number | null = null;
  let exactEndSec: number | null = null;
  let primaryUrl = getAyahAudioUrl(reciterId, surahNumber, ayahNumber);

  if (timingInfo && timingInfo.segments.length > 0) {
    primaryUrl = timingInfo.audioUrl;
    const segs = timingInfo.segments;
    const mappedIdx =
      segs.length === ayahTokens.length
        ? targetWordIdx
        : Math.min(
            segs.length - 1,
            Math.max(
              0,
              Math.round(
                (targetWordIdx / Math.max(1, ayahTokens.length - 1)) *
                  (segs.length - 1),
              ),
            ),
          );
    const seg = segs[mappedIdx];
    if (seg && seg.length >= 4 && typeof seg[2] === 'number' && typeof seg[3] === 'number') {
      exactStartSec = Math.max(0, (seg[2] - 35) / 1000);
      exactEndSec = Math.max(exactStartSec + 0.32, (seg[3] + 55) / 1000);
    }
  }

  const {startRatio, endRatio} = computeWordTimeRatios(
    ayahTokens,
    targetWordIdx,
  );

  // Attempt precision Web Audio buffer word slicing only when no exact Quran.com timestamps exist
  // (avoids AudioContext grabbing audio focus from active continuous mic when HTML5 Audio seek suffices)
  const AudioCtx =
    typeof window !== 'undefined' &&
    (exactStartSec === null || exactEndSec === null)
      ? window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext
      : undefined;

  if (AudioCtx) {
    let bytes = await loadDecodableAudioBytes(primaryUrl);
    if (!bytes && primaryUrl !== getAyahAudioUrl(reciterId, surahNumber, ayahNumber)) {
      bytes = await loadDecodableAudioBytes(
        getAyahAudioUrl(reciterId, surahNumber, ayahNumber),
      );
      exactStartSec = null;
      exactEndSec = null;
    }
    if (mySession !== activeSessionId) return;

    if (bytes) {
      try {
        const ctx = new AudioCtx();
        activeWordCtx = ctx;
        const decoded = await ctx.decodeAudioData(bytes.slice(0));
        if (mySession !== activeSessionId) {
          ctx.close().catch(() => {});
          return;
        }

        const bounds =
          exactStartSec !== null &&
          exactEndSec !== null &&
          exactEndSec <= decoded.duration + 0.25
            ? {
                startSec: Math.min(decoded.duration - 0.1, exactStartSec),
                endSec: Math.min(decoded.duration, exactEndSec),
              }
            : findWordSliceBoundsInBuffer(decoded, startRatio, endRatio);

        const playDuration = Math.max(0.35, bounds.endSec - bounds.startSec);
        const rate = 0.92;

        const gainNode = ctx.createGain();
        const now = ctx.currentTime;
        const realDur = playDuration / rate;
        gainNode.gain.setValueAtTime(0.001, now);
        gainNode.gain.linearRampToValueAtTime(1.0, now + 0.02);
        gainNode.gain.setValueAtTime(
          1.0,
          Math.max(now + 0.03, now + realDur - 0.04),
        );
        gainNode.gain.linearRampToValueAtTime(0.001, now + realDur);

        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.value = rate;
        src.connect(gainNode);
        gainNode.connect(ctx.destination);
        activeWordSource = src;

        src.onended = () => {
          activeWordSource = null;
          ctx.close().catch(() => {});
          if (activeWordCtx === ctx) activeWordCtx = null;
          onEnd?.();
        };

        src.start(0, bounds.startSec, playDuration);
        return;
      } catch {
        activeWordCtx?.close().catch(() => {});
        activeWordCtx = null;
      }
    }
  }

  // Strictly-bounded <audio> fallback (only plays the exact word span, never the full ayah)
  try {
    const fallbackUrl = getAyahAudioUrl(reciterId, surahNumber, ayahNumber);
    let playSrc = primaryUrl;
    const idbBlob = await readAudioBlobFromIdb(fallbackUrl);
    if (idbBlob && idbBlob.size > 0) {
      activeBlobUrl = URL.createObjectURL(idbBlob);
      playSrc = activeBlobUrl;
    }

    if (!activeWordAudioEl) {
      activeWordAudioEl = new Audio();
    }
    const audio = activeWordAudioEl;
    audio.src = playSrc;
    audio.playbackRate = 0.92;

    const cleanup = () => {
      if (activeWordStopTimer !== null) {
        window.clearTimeout(activeWordStopTimer);
        activeWordStopTimer = null;
      }
      audio.onloadedmetadata = null;
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
    };

    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      let startSec = 0;
      let sliceDur = 0.9;

      if (exactStartSec !== null && exactEndSec !== null && (dur === 0 || exactEndSec <= dur + 0.3)) {
        startSec = exactStartSec;
        sliceDur = Math.max(0.38, exactEndSec - exactStartSec);
      } else if (dur > 0.6 && ayahTokens.length > 1) {
        const usableStart = Math.min(0.2, dur * 0.06);
        const usableEnd = Math.max(usableStart + 0.4, dur - Math.min(0.25, dur * 0.06));
        const span = usableEnd - usableStart;
        startSec = usableStart + startRatio * span;
        sliceDur = Math.max(0.55, (endRatio - startRatio) * span + 0.12);
      }

      const targetEndSec = startSec + sliceDur;
      try {
        audio.currentTime = startSec;
      } catch {
        // ignore seek errors on streaming
      }

      audio.ontimeupdate = () => {
        if (audio.currentTime >= targetEndSec) {
          audio.pause();
          cleanup();
          onEnd?.();
        }
      };

      activeWordStopTimer = window.setTimeout(() => {
        audio.pause();
        cleanup();
        onEnd?.();
      }, ((sliceDur / 0.92) + 1.5) * 1000);
    };

    audio.onended = () => {
      cleanup();
      onEnd?.();
    };
    audio.onerror = () => {
      cleanup();
      onError?.();
    };

    await audio.play();
  } catch {
    stopSheikhWordPlayback();
    onError?.();
  }
}
