import {AdhanVoice} from '../types';
import {
  deleteNativeVoiceFile,
  downloadNativeVoiceFile,
} from '../utils/nativeBridge';
import {
  AUDIO_CACHE_NAME,
  invalidateOfflineAudioCacheUrl,
  isAudioCached,
} from '../utils/offlineAudioCache';
import {
  deleteDownloadRecord,
  idbDelete,
  listDownloadRecords,
  saveAudioBlobToIdb,
  saveDownloadRecord,
  STORE_AUDIO_BLOBS,
} from '../utils/offlineDb';
import {isNativeCapacitorAndroid} from '../utils/permissions';

export type VoiceDownloadStatus =
  | 'bundled'
  | 'not_downloaded'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface VoiceDownloadProgress {
  status: VoiceDownloadStatus;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  errorAr?: string;
}

const LOCAL_STORAGE_DOWNLOADED_KEY = 'alzahabi_downloaded_adhan_voices_v1';

const stateMap = new Map<string, VoiceDownloadProgress>();
const activeControllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();
let hydrated = false;
let hydratingPromise: Promise<void> | null = null;

function notifyAll() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

function readStoredDownloadedIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_DOWNLOADED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function writeStoredDownloadedIds(ids: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_STORAGE_DOWNLOADED_KEY,
      JSON.stringify(Array.from(ids)),
    );
  } catch {
    // ignore storage quota
  }
}

function markStoredDownloaded(voiceId: string, saved: boolean) {
  const ids = readStoredDownloadedIds();
  if (saved) ids.add(voiceId);
  else ids.delete(voiceId);
  writeStoredDownloadedIds(ids);
}

export function subscribeAdhanVoiceDownloads(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getVoiceDownloadState(voice: AdhanVoice): VoiceDownloadProgress {
  if (voice.isOfflineBundled) {
    return {
      status: 'bundled',
      percent: 100,
      downloadedBytes: Math.round((voice.estimatedMb || 0.5) * 1024 * 1024),
      totalBytes: Math.round((voice.estimatedMb || 0.5) * 1024 * 1024),
    };
  }
  const existing = stateMap.get(voice.id);
  if (existing) return existing;

  const storedIds = readStoredDownloadedIds();
  if (storedIds.has(voice.id)) {
    const fallbackTotal = Math.round((voice.estimatedMb || 1.5) * 1024 * 1024);
    const hydratedEntry: VoiceDownloadProgress = {
      status: 'downloaded',
      percent: 100,
      downloadedBytes: fallbackTotal,
      totalBytes: fallbackTotal,
    };
    stateMap.set(voice.id, hydratedEntry);
    return hydratedEntry;
  }

  return {
    status: 'not_downloaded',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: Math.round((voice.estimatedMb || 1.5) * 1024 * 1024),
  };
}

export function isVoiceAvailableOffline(voice: AdhanVoice): boolean {
  if (voice.isOfflineBundled) return true;
  return getVoiceDownloadState(voice).status === 'downloaded';
}

export async function hydrateDownloadedAdhanVoices(
  voices: AdhanVoice[],
): Promise<void> {
  if (hydrated) return;
  if (hydratingPromise) return hydratingPromise;

  hydratingPromise = (async () => {
    try {
      const records = await listDownloadRecords();
      const recordIds = new Set(
        records
          .filter((r) => r.downloaded && r.id.startsWith('adhan-voice:'))
          .map((r) => r.id.replace('adhan-voice:', '')),
      );
      const localIds = readStoredDownloadedIds();

      await Promise.all(
        voices
          .filter((v) => !v.isOfflineBundled)
          .map(async (voice) => {
            const active = stateMap.get(voice.id);
            if (active && active.status === 'downloading') return;
            const cached = await isAudioCached(voice.url);
            if (cached || recordIds.has(voice.id) || localIds.has(voice.id)) {
              const total = Math.round((voice.estimatedMb || 1.5) * 1024 * 1024);
              stateMap.set(voice.id, {
                status: 'downloaded',
                percent: 100,
                downloadedBytes: total,
                totalBytes: total,
              });
              markStoredDownloaded(voice.id, true);
            } else {
              stateMap.set(voice.id, {
                status: 'not_downloaded',
                percent: 0,
                downloadedBytes: 0,
                totalBytes: Math.round((voice.estimatedMb || 1.5) * 1024 * 1024),
              });
            }
          }),
      );
      hydrated = true;
      notifyAll();
    } finally {
      hydratingPromise = null;
    }
  })();

  return hydratingPromise;
}

export async function downloadAdhanVoice(voice: AdhanVoice): Promise<boolean> {
  if (voice.isOfflineBundled) return true;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    stateMap.set(voice.id, {
      status: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: Math.round((voice.estimatedMb || 1.5) * 1024 * 1024),
      errorAr: 'لا يوجد اتصال بالإنترنت لتحميل هذا الصوت الآن',
    });
    notifyAll();
    return false;
  }

  const prevController = activeControllers.get(voice.id);
  if (prevController) {
    prevController.abort();
    activeControllers.delete(voice.id);
  }

  const controller = new AbortController();
  activeControllers.set(voice.id, controller);

  const fallbackTotal = Math.max(
    100_000,
    Math.round((voice.estimatedMb || 1.5) * 1024 * 1024),
  );
  stateMap.set(voice.id, {
    status: 'downloading',
    percent: 2,
    downloadedBytes: 0,
    totalBytes: fallbackTotal,
  });
  notifyAll();

  try {
    const response = await fetch(voice.url, {
      mode: 'cors',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const headerLen = Number(response.headers.get('content-length') || '0');
    const totalBytes = headerLen > 0 ? headerLen : fallbackTotal;

    let blob: Blob;
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        if (controller.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          const pct = Math.min(
            98,
            Math.max(3, Math.round((received / Math.max(totalBytes, received)) * 100)),
          );
          stateMap.set(voice.id, {
            status: 'downloading',
            percent: pct,
            downloadedBytes: received,
            totalBytes: Math.max(totalBytes, received),
          });
          notifyAll();
        }
      }
      blob = new Blob(chunks as BlobPart[], {type: 'audio/mpeg'});
    } else {
      blob = await response.blob();
    }

    if (blob.size < 10_000) {
      throw new Error('حجم الملف الصوتي غير صالح');
    }

    await saveAudioBlobToIdb(voice.url, blob);

    if (typeof caches !== 'undefined') {
      const cacheHeaders = new Headers({
        'Content-Type': blob.type || 'audio/mpeg',
        'Content-Length': String(blob.size),
      });
      const cachedResponse = new Response(blob, {
        status: 200,
        statusText: 'OK',
        headers: cacheHeaders,
      });
      for (const bucket of ['audio-cache-v1', AUDIO_CACHE_NAME]) {
        try {
          const cache = await caches.open(bucket);
          await cache.put(voice.url, cachedResponse.clone());
        } catch {
          // ignore cache put failure
        }
      }
    }

    if (isNativeCapacitorAndroid()) {
      await downloadNativeVoiceFile(voice.id, voice.url).catch(() => false);
    }

    await saveDownloadRecord({
      id: `adhan-voice:${voice.id}`,
      title: voice.nameAr,
      url: voice.url,
      size: blob.size,
      downloaded: true,
      progress: 100,
      sectionId: voice.category === 'qiyam' ? 'qiyam' : 'adhan',
      updatedAt: Date.now(),
    });

    markStoredDownloaded(voice.id, true);
    stateMap.set(voice.id, {
      status: 'downloaded',
      percent: 100,
      downloadedBytes: blob.size,
      totalBytes: blob.size,
    });
    activeControllers.delete(voice.id);
    notifyAll();
    return true;
  } catch (err) {
    activeControllers.delete(voice.id);
    if (err instanceof DOMException && err.name === 'AbortError') {
      stateMap.set(voice.id, {
        status: 'not_downloaded',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: fallbackTotal,
      });
      notifyAll();
      return false;
    }

    stateMap.set(voice.id, {
      status: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: fallbackTotal,
      errorAr: 'تعذر تحميل الصوت، تأكد من الاتصال بالإنترنت وحاول مرة أخرى',
    });
    notifyAll();
    return false;
  }
}

export function cancelAdhanVoiceDownload(voiceId: string): void {
  const controller = activeControllers.get(voiceId);
  if (controller) {
    controller.abort();
    activeControllers.delete(voiceId);
  }
  const existing = stateMap.get(voiceId);
  stateMap.set(voiceId, {
    status: 'not_downloaded',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: existing?.totalBytes || 1_500_000,
  });
  notifyAll();
}

export async function deleteDownloadedAdhanVoice(voice: AdhanVoice): Promise<void> {
  if (voice.isOfflineBundled) return;
  cancelAdhanVoiceDownload(voice.id);
  await Promise.allSettled([
    idbDelete(STORE_AUDIO_BLOBS, voice.url),
    invalidateOfflineAudioCacheUrl(voice.url),
    deleteDownloadRecord(`adhan-voice:${voice.id}`),
    isNativeCapacitorAndroid()
      ? deleteNativeVoiceFile(voice.id)
      : Promise.resolve(false),
  ]);
  markStoredDownloaded(voice.id, false);
  stateMap.set(voice.id, {
    status: 'not_downloaded',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: Math.round((voice.estimatedMb || 1.5) * 1024 * 1024),
  });
  notifyAll();
}
