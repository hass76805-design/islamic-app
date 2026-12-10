// Coordinates audio playback across components so two clips never overlap or distort.

let currentActiveAudio: HTMLAudioElement | null = null;
const activeStopCallbacks = new Set<() => void>();

export function registerExclusiveAudio(
  audio: HTMLAudioElement,
  onForcedStop?: () => void,
): () => void {
  if (currentActiveAudio && currentActiveAudio !== audio) {
    try {
      currentActiveAudio.pause();
    } catch {
      // ignore
    }
    for (const cb of activeStopCallbacks) {
      try {
        cb();
      } catch {
        // ignore
      }
    }
    activeStopCallbacks.clear();
  }

  currentActiveAudio = audio;
  if (onForcedStop) {
    activeStopCallbacks.add(onForcedStop);
  }

  return () => {
    if (onForcedStop) {
      activeStopCallbacks.delete(onForcedStop);
    }
    if (currentActiveAudio === audio) {
      currentActiveAudio = null;
    }
  };
}

export function stopAllExclusiveAudio(): void {
  if (currentActiveAudio) {
    try {
      currentActiveAudio.pause();
    } catch {
      // ignore
    }
    currentActiveAudio = null;
  }
  for (const cb of activeStopCallbacks) {
    try {
      cb();
    } catch {
      // ignore
    }
  }
  activeStopCallbacks.clear();
}
