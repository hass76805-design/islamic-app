import {CalculationMethodId, PrayerKey} from '../types';

export const ALADHAN_CACHE_STORAGE_KEY = 'alzahabi_aladhan_api_cache_v1';

export interface AladhanDayTimings {
  dateKey: string;
  fajr: string;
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

export function hydrateAladhanCacheToMemory(): void {
  // No-op: prayer timings are calculated 100% locally offline on-device.
}

export function getCachedAladhanDayTimings(): AladhanDayTimings | null {
  return null;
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

export async function syncAladhanMonthlyPrayerTimes(): Promise<AladhanMonthlyCache | null> {
  // Disabled intentionally: all prayer timings are computed locally offline using Egyptian General Authority of Survey.
  return null;
}
