import {CalculationMethodId, PrayerKey} from '../types';
import {readAppStateFromIdb, saveAppStateToIdb} from './offlineDb';

export const ALADHAN_CACHE_STORAGE_KEY = 'alzahabi_aladhan_api_cache_v1';

export interface AladhanDayTimings {
  dateKey: string; // YYYY-MM-DD
  fajr: string; // HH:mm
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface AladhanMonthlyCache {
  cacheKey: string;
  fetchedAt: number;
  latitude: number;
  longitude: number;
  methodId: CalculationMethodId;
  days: Record<string, AladhanDayTimings>;
}

const memoryAladhanDays: Record<string, AladhanDayTimings> = {};

function mapMethodToAladhanCode(methodId: CalculationMethodId): number {
  switch (methodId) {
    case 'Egyptian':
      return 5; // الهيئة المصرية العامة للمساحة (Egyptian General Authority of Survey)
    case 'UmmAlQura':
      return 4;
    case 'MuslimWorldLeague':
      return 3;
    case 'NorthAmerica':
      return 2;
    case 'Karachi':
      return 1;
    case 'Kuwait':
      return 9;
    case 'Qatar':
      return 10;
    case 'France':
      return 12;
    case 'Dubai':
      return 16;
    default:
      return 5;
  }
}

function cleanAladhanHHMM(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const match = raw.match(/(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function buildLocationScopeKey(
  lat: number,
  lng: number,
  methodId: CalculationMethodId,
): string {
  return `${lat.toFixed(2)}_${lng.toFixed(2)}_${methodId}`;
}

export function hydrateAladhanCacheToMemory(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(ALADHAN_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as AladhanMonthlyCache;
    if (parsed && parsed.days) {
      for (const [k, v] of Object.entries(parsed.days)) {
        memoryAladhanDays[`${parsed.cacheKey}::${k}`] = v;
      }
    }
  } catch {
    // ignore invalid cache
  }
}

hydrateAladhanCacheToMemory();

export function getCachedAladhanDayTimings(
  latitude: number,
  longitude: number,
  date: Date,
  methodId: CalculationMethodId,
): AladhanDayTimings | null {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const dateKey = `${y}-${m}-${d}`;
  const scopeKey = buildLocationScopeKey(latitude, longitude, methodId);
  return memoryAladhanDays[`${scopeKey}::${dateKey}`] || null;
}

export function parseHHMMOnDate(
  dateRef: Date,
  hhmm: string,
  offsetMinutes = 0,
): Date | null {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return null;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  const res = new Date(
    dateRef.getFullYear(),
    dateRef.getMonth(),
    dateRef.getDate(),
    hh,
    mm,
    0,
    0,
  );
  if (offsetMinutes) {
    res.setMinutes(res.getMinutes() + offsetMinutes);
  }
  return res;
}

export function getAladhanTimeForPrayerKey(
  day: AladhanDayTimings,
  key: PrayerKey,
): string {
  return day[key] || '';
}

/**
 * Fetches monthly prayer timings from Aladhan API
 * (defaulting to Egyptian General Authority of Survey method=5 & Beni Suef coords if passed)
 * and persists offline in localStorage + IndexedDB.
 */
export async function syncAladhanMonthlyPrayerTimes(opts: {
  latitude: number;
  longitude: number;
  methodId: CalculationMethodId;
  school?: 'Shafi' | 'Hanafi';
}): Promise<AladhanMonthlyCache | null> {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const methodCode = mapMethodToAladhanCode(opts.methodId);
  const schoolCode = opts.school === 'Hanafi' ? 1 : 0;
  const scopeKey = buildLocationScopeKey(
    opts.latitude,
    opts.longitude,
    opts.methodId,
  );

  try {
    if (typeof window !== 'undefined') {
      const existingRaw = window.localStorage.getItem(ALADHAN_CACHE_STORAGE_KEY);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as AladhanMonthlyCache;
        const todayKey = `${year}-${String(month).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (
          existing &&
          existing.cacheKey === scopeKey &&
          existing.days?.[todayKey] &&
          Date.now() - existing.fetchedAt < 12 * 60 * 60 * 1000
        ) {
          return existing;
        }
      }
    }
  } catch {
    // proceed to fetch
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const idb = await readAppStateFromIdb<AladhanMonthlyCache>(
      ALADHAN_CACHE_STORAGE_KEY,
    );
    if (idb && idb.days) {
      for (const [k, v] of Object.entries(idb.days)) {
        memoryAladhanDays[`${idb.cacheKey}::${k}`] = v;
      }
      return idb;
    }
    return null;
  }

  const fetchMonth = async (y: number, m: number) => {
    const url = `https://api.aladhan.com/v1/calendar/${y}/${m}?latitude=${encodeURIComponent(
      opts.latitude,
    )}&longitude=${encodeURIComponent(opts.longitude)}&method=${methodCode}&school=${schoolCode}`;
    const res = await fetch(url);
    if (!res.ok) return {};
    const json = (await res.json()) as {
      data?: Array<{
        timings?: Record<string, string>;
        date?: {gregorian?: {date?: string}};
      }>;
    };
    const out: Record<string, AladhanDayTimings> = {};
    for (const row of json.data || []) {
      const gregDate = row.date?.gregorian?.date; // DD-MM-YYYY
      const t = row.timings;
      if (!gregDate || !t) continue;
      const [dd, mm, yyyy] = gregDate.split('-');
      if (!dd || !mm || !yyyy) continue;
      const dateKey = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
      const fajr = cleanAladhanHHMM(t.Fajr);
      const sunrise = cleanAladhanHHMM(t.Sunrise);
      const dhuhr = cleanAladhanHHMM(t.Dhuhr);
      const asr = cleanAladhanHHMM(t.Asr);
      const maghrib = cleanAladhanHHMM(t.Maghrib);
      const isha = cleanAladhanHHMM(t.Isha);
      if (fajr && dhuhr && asr && maghrib && isha) {
        out[dateKey] = {
          dateKey,
          fajr,
          sunrise: sunrise || '06:00',
          dhuhr,
          asr,
          maghrib,
          isha,
        };
      }
    }
    return out;
  };

  try {
    const nextMonthDate = new Date(year, month, 1);
    const [curDays, nextDays] = await Promise.all([
      fetchMonth(year, month),
      fetchMonth(nextMonthDate.getFullYear(), nextMonthDate.getMonth() + 1),
    ]);
    const mergedDays = {...curDays, ...nextDays};
    if (Object.keys(mergedDays).length === 0) return null;

    const payload: AladhanMonthlyCache = {
      cacheKey: scopeKey,
      fetchedAt: Date.now(),
      latitude: opts.latitude,
      longitude: opts.longitude,
      methodId: opts.methodId,
      days: mergedDays,
    };

    for (const [k, v] of Object.entries(mergedDays)) {
      memoryAladhanDays[`${scopeKey}::${k}`] = v;
    }

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          ALADHAN_CACHE_STORAGE_KEY,
          JSON.stringify(payload),
        );
      } catch {
        // ignore quota
      }
    }
    void saveAppStateToIdb(ALADHAN_CACHE_STORAGE_KEY, payload);
    return payload;
  } catch {
    return null;
  }
}
