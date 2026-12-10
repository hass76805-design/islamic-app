import {RAFIQI_WORDS_30, RafiqiWordEntry} from '../data/rafiqiData';
import {readAudioBlobFromIdb, saveAudioBlobToIdb} from './offlineDb';

const ttsObjectUrlCache = new Map<string, string>();
const inflightTtsRequests = new Map<string, Promise<string | null>>();

export const STARTUP_DUA_TEXT =
  'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ، اللَّهُمَّ افْتَحْ لَنَا أَبْوَابَ رَحْمَتِكَ، وَبَارِكْ لَنَا فِي يَوْمِنَا هَذَا، وَاجْعَلِ الْقُرْآنَ الْعَظِيمَ رَبِيعَ قُلُوبِنَا وَنُورَ صُدُورِنَا وَجَلَاءَ أَحْزَانِنَا.';

export const SPLASH_QURAN_LIGHT_DUA_TEXT =
  'اللَّهُمَّ اجْعَلِ الْقُرْآنَ نُورَ صُدُورِنَا';

function getTtsCacheKey(text: string, sheikhId?: string): string {
  const prefix = sheikhId ? `sheikh-voice-${sheikhId}-v1` : 'rafiqi-sheikh-tts-v1';
  return `${prefix}:${text.trim()}`;
}

export async function readCachedSheikhAudioObjectUrl(
  text: string,
  sheikhId?: string,
): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const cacheKey = getTtsCacheKey(trimmed, sheikhId);
  if (ttsObjectUrlCache.has(cacheKey)) {
    return ttsObjectUrlCache.get(cacheKey)!;
  }
  try {
    const existingBlob = await readAudioBlobFromIdb(cacheKey);
    if (existingBlob && existingBlob.size > 0) {
      const objUrl = URL.createObjectURL(existingBlob);
      ttsObjectUrlCache.set(cacheKey, objUrl);
      return objUrl;
    }
  } catch {
    // ignore IndexedDB error
  }
  return null;
}

function base64ToWavBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], {type: mimeType});
}

/**
 * Resolves a playable ObjectURL containing a real human Sheikh voice (WAV)
 * from IndexedDB (offline-first) or generates and persists it via /api/rafiqi-tts.
 */
export async function resolveSheikhHumanVoiceUrl(
  text: string,
  sheikhId?: string,
  sheikhName?: string,
): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const cacheKey = getTtsCacheKey(trimmed, sheikhId);

  if (ttsObjectUrlCache.has(cacheKey)) {
    return ttsObjectUrlCache.get(cacheKey)!;
  }

  const inflight = inflightTtsRequests.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const task = (async (): Promise<string | null> => {
    try {
      const existingBlob = await readAudioBlobFromIdb(cacheKey);
      if (existingBlob && existingBlob.size > 0) {
        const objUrl = URL.createObjectURL(existingBlob);
        ttsObjectUrlCache.set(cacheKey, objUrl);
        return objUrl;
      }
    } catch {
      // ignore IndexedDB read error
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return null;
    }

    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 14000);
      const res = await fetch('/api/rafiqi-tts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: controller.signal,
        body: JSON.stringify({
          text: trimmed,
          ...(sheikhId ? {sheikhId} : {}),
          ...(sheikhName ? {sheikhName} : {}),
        }),
      });
      window.clearTimeout(timer);
      if (!res.ok) return null;
      const data = (await res.json()) as {
        ok?: boolean;
        audioBase64?: string;
        mimeType?: string;
      };
      if (!data?.ok || !data.audioBase64) return null;

      const blob = base64ToWavBlob(
        data.audioBase64,
        data.mimeType || 'audio/wav',
      );
      if (blob.size === 0) return null;

      await saveAudioBlobToIdb(cacheKey, blob);
      const objUrl = URL.createObjectURL(blob);
      ttsObjectUrlCache.set(cacheKey, objUrl);
      return objUrl;
    } catch {
      return null;
    }
  })();

  inflightTtsRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inflightTtsRequests.delete(cacheKey);
  }
}

/**
 * Requests a warm, compassionate real Sheikh response tailored to what the user shared,
 * while falling back cleanly to the curated entry reply when offline.
 */
export async function generatePersonalizedSheikhReply(
  userSpeech: string,
  matchedEntry: RafiqiWordEntry,
): Promise<string> {
  const fallback = matchedEntry.replyAr;
  const trimmed = userSpeech.trim();
  if (
    !trimmed ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return fallback;
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    const res = await fetch('/api/rafiqi-sheikh-reply', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: controller.signal,
      body: JSON.stringify({
        userMessage: trimmed,
        matchedWordAr: matchedEntry.wordAr,
        matchedSurahNameAr: matchedEntry.surahNameAr,
        matchedAyahNumber: matchedEntry.ayahNumber,
        matchedAyahTextAr: matchedEntry.ayahTextAr,
        fallbackReplyAr: fallback,
      }),
    });
    window.clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = (await res.json()) as {ok?: boolean; replyText?: string};
    const reply = data?.replyText?.trim();
    return reply && reply.length > 8 ? reply : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Pre-downloads and stores all 30 Sheikh replies in IndexedDB when the user
 * downloads the Rafiqi section for offline playback.
 */
export async function prewarmRafiqiSheikhVoicesOffline(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  for (const entry of RAFIQI_WORDS_30) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
    const cacheKey = getTtsCacheKey(entry.replyAr);
    try {
      const existing = await readAudioBlobFromIdb(cacheKey);
      if (existing && existing.size > 0) continue;
    } catch {
      // continue
    }
    await resolveSheikhHumanVoiceUrl(entry.replyAr);
  }
}

/**
 * Pre-warms the startup opening Dua human voice into IndexedDB so subsequent launches
 * play it instantaneously even completely offline.
 */
export async function prewarmStartupDuaVoiceOffline(): Promise<string | null> {
  return resolveSheikhHumanVoiceUrl(SPLASH_QURAN_LIGHT_DUA_TEXT);
}

export type RafiqiSearchCategory =
  | 'all'
  | 'hadith'
  | 'fatwa'
  | 'quran'
  | 'video';

export interface RafiqiExternalLink {
  title: string;
  url: string;
}

export interface RafiqiSearchResult {
  query: string;
  titleAr: string;
  categoryAr: string;
  answerAr: string;
  referenceTextAr: string;
  referenceSourceAr: string;
  spokenSummaryAr: string;
  sourceLinks: RafiqiExternalLink[];
  videoLinks: RafiqiExternalLink[];
  cachedAt?: number;
}

const RAFIQI_SEARCH_CACHE_KEY = 'alzahabi_rafiqi_search_cache_v1';

export function readCachedRafiqiSearches(): RafiqiSearchResult[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RAFIQI_SEARCH_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RafiqiSearchResult[]) : [];
  } catch {
    return [];
  }
}

function saveRafiqiSearchToCache(entry: RafiqiSearchResult) {
  if (typeof window === 'undefined') return;
  try {
    const existing = readCachedRafiqiSearches().filter(
      (item) => item.query.trim() !== entry.query.trim(),
    );
    const updated = [{...entry, cachedAt: Date.now()}, ...existing].slice(0, 25);
    window.localStorage.setItem(
      RAFIQI_SEARCH_CACHE_KEY,
      JSON.stringify(updated),
    );
  } catch {
    // ignore storage limits
  }
}

export async function searchRafiqiIslamicKnowledge(
  query: string,
  category: RafiqiSearchCategory = 'all',
): Promise<RafiqiSearchResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  // Check local offline cache first if offline
  const cached = readCachedRafiqiSearches().find(
    (item) =>
      item.query.trim().toLowerCase() === trimmed.toLowerCase() ||
      item.titleAr.trim().toLowerCase().includes(trimmed.toLowerCase()),
  );
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return cached || null;
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16000);
    const res = await fetch('/api/rafiqi-search', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: controller.signal,
      body: JSON.stringify({query: trimmed, category}),
    });
    window.clearTimeout(timer);
    if (!res.ok) return cached || null;
    const data = (await res.json()) as {
      ok?: boolean;
      result?: RafiqiSearchResult;
    };
    if (!data?.ok || !data.result) return cached || null;
    saveRafiqiSearchToCache(data.result);
    return data.result;
  } catch {
    return cached || null;
  }
}
