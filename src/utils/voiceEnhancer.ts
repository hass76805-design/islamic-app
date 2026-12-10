/**
 * Web Audio DSP Quran Voice Enhancer
 * Cleans user's recorded voice without AI:
 * - Highpass to remove air, breath pops, and low rumble
 * - Low-mid notch to remove room mud and boxiness
 * - Vocal presence EQ to clarify Arabic recitation and tajweed diction
 * - High-shelf gentle attenuation to cut mic hiss
 * - Dynamics compressor to balance soft and loud recitation
 * - Subtle Mosque acoustic reverb (صدى مسجد خفيف) keeping the user's authentic voice
 */

function createMosqueImpulse(
  ctx: BaseAudioContext,
  duration = 1.8,
  decay = 2.4,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const left = impulse.getChannelData(0);
  const right = impulse.getChannelData(1);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Exponential decay curve
    const env = Math.exp((-decay * t) / duration);
    // Soft random noise with mild stereophonic offset
    left[i] = (Math.random() * 2 - 1) * env;
    right[i] = (Math.random() * 2 - 1) * env;
  }

  return impulse;
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numOfChan = buffer.numberOfChannels;
  const length = buffer.length * numOfChan * 2 + 44;
  const out = new DataView(new ArrayBuffer(length));
  let pos = 0;

  function setUint16(data: number) {
    out.setUint16(pos, data, true);
    pos += 2;
  }
  function setUint32(data: number) {
    out.setUint32(pos, data, true);
    pos += 4;
  }

  // RIFF identifier
  setUint32(0x46464952); // "RIFF"
  setUint32(length - 8);
  setUint32(0x45564157); // "WAVE"

  // fmt sub-chunk
  setUint32(0x20746d66); // "fmt "
  setUint32(16); // SubChunk1Size (16 for PCM)
  setUint16(1); // AudioFormat (1 = PCM)
  setUint16(numOfChan);
  setUint32(buffer.sampleRate);
  setUint32(buffer.sampleRate * 2 * numOfChan); // byte rate
  setUint16(numOfChan * 2); // block align
  setUint16(16); // bits per sample

  // data sub-chunk
  setUint32(0x61746164); // "data"
  setUint32(length - pos - 4);

  // Interleave channels
  for (let i = 0; i < buffer.length; i++) {
    for (let channel = 0; channel < numOfChan; channel++) {
      let sample = buffer.getChannelData(channel)[i];
      sample = Math.max(-1, Math.min(1, sample));
      out.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      pos += 2;
    }
  }

  return new Blob([out.buffer], {type: 'audio/wav'});
}

export interface EnhancedVoiceResult {
  enhancedBlob: Blob;
  enhancedUrl: string;
  originalUrl: string;
  durationSec: number;
}

export async function enhanceQuranVoice(
  rawBlob: Blob,
): Promise<EnhancedVoiceResult> {
  const originalUrl = URL.createObjectURL(rawBlob);

  const AudioCtxClass =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext})
      .webkitAudioContext;

  if (!AudioCtxClass) {
    return {
      enhancedBlob: rawBlob,
      enhancedUrl: originalUrl,
      originalUrl,
      durationSec: 0,
    };
  }

  const decodeCtx = new AudioCtxClass();
  try {
    const arrayBuffer = await rawBlob.arrayBuffer();
    const decodedBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
    const durationSec = decodedBuffer.duration;

    const sampleRate = decodedBuffer.sampleRate;
    const length = decodedBuffer.length;
    // Stereo output for ambient acoustics
    const offlineCtx = new OfflineAudioContext(2, length, sampleRate);

    const source = offlineCtx.createBufferSource();
    source.buffer = decodedBuffer;

    // 1. Highpass filter to eliminate microphone handling noise & air draft
    const highpass = offlineCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 90;
    highpass.Q.value = 0.7;

    // 2. Mud reduction notch (boxiness removal)
    const mudFilter = offlineCtx.createBiquadFilter();
    mudFilter.type = 'peaking';
    mudFilter.frequency.value = 260;
    mudFilter.gain.value = -3.0;
    mudFilter.Q.value = 1.2;

    // 3. Quranic articulation & presence boost (enhances reciter's clarity)
    const clarityFilter = offlineCtx.createBiquadFilter();
    clarityFilter.type = 'peaking';
    clarityFilter.frequency.value = 3200;
    clarityFilter.gain.value = 3.5;
    clarityFilter.Q.value = 1.0;

    // 4. High-shelf to soften harsh hiss & air sibilance
    const hissFilter = offlineCtx.createBiquadFilter();
    hissFilter.type = 'highshelf';
    hissFilter.frequency.value = 8000;
    hissFilter.gain.value = -2.0;

    // 5. Vocal Dynamics Compressor
    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 10;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.15;

    // 6. Mosque Reverb (صدى مسجد نقي بدون أي تشويش)
    const convolver = offlineCtx.createConvolver();
    convolver.buffer = createMosqueImpulse(offlineCtx, 1.8, 2.5);

    const reverbWarmth = offlineCtx.createBiquadFilter();
    reverbWarmth.type = 'lowpass';
    reverbWarmth.frequency.value = 3200;
    reverbWarmth.Q.value = 0.7;

    // Wet and Dry Gains
    const dryGain = offlineCtx.createGain();
    dryGain.gain.value = 0.86; // 86% direct authentic voice

    const wetGain = offlineCtx.createGain();
    wetGain.gain.value = 0.14; // 14% warm sacred acoustics without hiss

    // Connect audio graph
    source.connect(highpass);
    highpass.connect(mudFilter);
    mudFilter.connect(clarityFilter);
    clarityFilter.connect(hissFilter);
    hissFilter.connect(compressor);

    // Split into dry and wet
    compressor.connect(dryGain);
    dryGain.connect(offlineCtx.destination);

    compressor.connect(convolver);
    convolver.connect(reverbWarmth);
    reverbWarmth.connect(wetGain);
    wetGain.connect(offlineCtx.destination);

    source.start(0);

    const renderedBuffer = await offlineCtx.startRendering();
    const enhancedBlob = audioBufferToWavBlob(renderedBuffer);
    const enhancedUrl = URL.createObjectURL(enhancedBlob);

    return {
      enhancedBlob,
      enhancedUrl,
      originalUrl,
      durationSec,
    };
  } finally {
    void decodeCtx.close().catch(() => {});
  }
}
