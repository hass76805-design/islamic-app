// Strict Singleton AudioManager across the entire web/WebView runtime.
// Guarantees ONLY ONE audio plays at a time and calls stop + release before playing the next one.

export let isAdhanPlaying = false;

export function getIsAdhanPlaying(): boolean {
  return isAdhanPlaying;
}

export function setIsAdhanPlaying(value: boolean): void {
  isAdhanPlaying = Boolean(value);
}

export class AppAudioManager {
  private static instance: AppAudioManager | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private stopCallbacks = new Set<() => void>();
  private _isPlaying = false;
  private endListener: (() => void) | null = null;
  private errorListener: (() => void) | null = null;

  private constructor() {}

  public static getInstance(): AppAudioManager {
    if (!AppAudioManager.instance) {
      AppAudioManager.instance = new AppAudioManager();
    }
    return AppAudioManager.instance;
  }

  public get isPlaying(): boolean {
    if (!this.currentAudio) {
      this._isPlaying = false;
      return false;
    }
    return this._isPlaying && !this.currentAudio.paused && !this.currentAudio.ended;
  }

  public stopAndRelease(): void {
    if (this.currentAudio) {
      const el = this.currentAudio;
      if (this.endListener) {
        el.removeEventListener('ended', this.endListener);
        this.endListener = null;
      }
      if (this.errorListener) {
        el.removeEventListener('error', this.errorListener);
        this.errorListener = null;
      }
      try {
        el.pause();
        el.currentTime = 0;
        el.onended = null;
        el.onerror = null;
        el.removeAttribute('src');
        el.load();
      } catch {
        // ignore cleanup failure
      }
      this.currentAudio = null;
    }

    for (const cb of this.stopCallbacks) {
      try {
        cb();
      } catch {
        // ignore
      }
    }
    this.stopCallbacks.clear();
    this._isPlaying = false;
    isAdhanPlaying = false;
  }

  public registerExclusive(
    audio: HTMLAudioElement,
    onForcedStop?: () => void,
  ): () => void {
    if (this.currentAudio && this.currentAudio !== audio) {
      this.stopAndRelease();
    }

    this.currentAudio = audio;
    this._isPlaying = !audio.paused && !audio.ended;

    if (onForcedStop) {
      this.stopCallbacks.add(onForcedStop);
    }

    const handleEndedOrError = () => {
      if (this.currentAudio === audio) {
        try {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        } catch {
          // ignore
        }
        this._isPlaying = false;
        isAdhanPlaying = false;
      }
    };

    const handlePlay = () => {
      if (this.currentAudio === audio) {
        this._isPlaying = true;
      }
    };

    if (this.endListener) {
      audio.removeEventListener('ended', this.endListener);
    }
    if (this.errorListener) {
      audio.removeEventListener('error', this.errorListener);
    }
    this.endListener = handleEndedOrError;
    this.errorListener = handleEndedOrError;
    audio.addEventListener('ended', handleEndedOrError);
    audio.addEventListener('error', handleEndedOrError);
    audio.addEventListener('play', handlePlay, {once: true});

    return () => {
      if (onForcedStop) {
        this.stopCallbacks.delete(onForcedStop);
      }
      if (this.currentAudio === audio) {
        audio.removeEventListener('ended', handleEndedOrError);
        audio.removeEventListener('error', handleEndedOrError);
        try {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        } catch {
          // ignore
        }
        this.currentAudio = null;
        this._isPlaying = false;
        isAdhanPlaying = false;
      }
    };
  }
}

export function registerExclusiveAudio(
  audio: HTMLAudioElement,
  onForcedStop?: () => void,
): () => void {
  return AppAudioManager.getInstance().registerExclusive(audio, onForcedStop);
}

export function stopAllExclusiveAudio(): void {
  AppAudioManager.getInstance().stopAndRelease();
}
