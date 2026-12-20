import React, {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {UserLocation} from '../types';
import {ensureNativePrayerService} from '../utils/nativeBridge';
import {
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  isNativeCapacitorAndroid,
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeFullScreenIntentSettings,
  openNativeNotificationSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestRealNotificationPermission,
  subscribePermissionChanges,
} from '../utils/permissions';

interface AdhanPermissionGateProps {
  onSaveLocation?: (loc: UserLocation) => void;
  onCompleted: () => void;
  onCancel?: () => void;
}

export type CoreAdhanPermKey =
  | 'notifications'
  | 'exactAlarm'
  | 'fullScreenIntent'
  | 'battery';

interface CorePermItem {
  key: CoreAdhanPermKey;
  titleAr: string;
  descAr: string;
  icon: React.ReactNode;
}

const CORE_PERMISSION_ITEMS: CorePermItem[] = [
  {
    key: 'notifications',
    titleAr: 'إذن الإشعارات',
    descAr: 'لعرض إشعار الأذان وإبقاء الخدمة تعمل أثناء رفع الأذان.',
    icon: <BellRing className="h-5 w-5" />,
  },
  {
    key: 'exactAlarm',
    titleAr: 'إذن الأذان الدقيق',
    descAr: 'لتشغيل الأذان في معاده بالثانية بدون تأخير من أندرويد.',
    icon: <Clock className="h-5 w-5" />,
  },
  {
    key: 'fullScreenIntent',
    titleAr: 'إذن الظهور فوق القفل',
    descAr: 'لفتح شاشة الأذان كاملة فوق شاشة القفل حتى والتليفون مقفول.',
    icon: <Layers className="h-5 w-5" />,
  },
  {
    key: 'battery',
    titleAr: 'إذن التشغيل في الخلفية',
    descAr: 'لإلغاء تحسين البطارية حتى لا يوقف النظام الأذان تلقائياً.',
    icon: <BatteryCharging className="h-5 w-5" />,
  },
];

const DENIAL_WARNING_TEXT = 'لو مديتش الإذن ده - الأذان مش هييجي والتليفون مقفول';
const STORAGE_PREFIX = 'alzahabi_core_perm_';

function saveCorePermState(key: CoreAdhanPermKey, granted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, granted ? 'granted' : 'denied');
  } catch {
    // ignore storage quota errors
  }
}

function isCoreEntryGranted(
  snap: RealPermissionSnapshot,
  key: CoreAdhanPermKey,
): boolean {
  const entry = snap[key];
  if (!entry) return false;
  return Boolean(entry.granted) || entry.status === 'unsupported';
}

export function areCore4AdhanPermissionsGranted(
  snap: RealPermissionSnapshot,
): boolean {
  if (!isNativeCapacitorAndroid()) {
    return isCoreEntryGranted(snap, 'notifications');
  }
  return CORE_PERMISSION_ITEMS.every((item) =>
    isCoreEntryGranted(snap, item.key),
  );
}

export const AdhanPermissionGate: React.FC<AdhanPermissionGateProps> = ({
  onCompleted,
  onCancel,
}) => {
  const [snap, setSnap] = useState<RealPermissionSnapshot>(
    INITIAL_REAL_PERMISSION_SNAPSHOT,
  );
  const [busyKey, setBusyKey] = useState<CoreAdhanPermKey | null>(null);
  const [deniedKeys, setDeniedKeys] = useState<Record<CoreAdhanPermKey, boolean>>({
    notifications: false,
    exactAlarm: false,
    fullScreenIntent: false,
    battery: false,
  });

  const refreshLiveStatus = useCallback(async () => {
    const fresh = await readRealPermissionsSnapshot();
    setSnap(fresh);

    const nextDenied: Record<CoreAdhanPermKey, boolean> = {
      notifications: false,
      exactAlarm: false,
      fullScreenIntent: false,
      battery: false,
    };
    for (const item of CORE_PERMISSION_ITEMS) {
      const granted = isCoreEntryGranted(fresh, item.key);
      saveCorePermState(item.key, granted);
      if (granted) {
        nextDenied[item.key] = false;
      } else if (fresh[item.key]?.status === 'denied') {
        nextDenied[item.key] = true;
      }
    }
    setDeniedKeys((prev) => ({
      notifications: nextDenied.notifications || (prev.notifications && !isCoreEntryGranted(fresh, 'notifications')),
      exactAlarm: nextDenied.exactAlarm || (prev.exactAlarm && !isCoreEntryGranted(fresh, 'exactAlarm')),
      fullScreenIntent: nextDenied.fullScreenIntent || (prev.fullScreenIntent && !isCoreEntryGranted(fresh, 'fullScreenIntent')),
      battery: nextDenied.battery || (prev.battery && !isCoreEntryGranted(fresh, 'battery')),
    }));

    if (areCore4AdhanPermissionsGranted(fresh)) {
      void ensureNativePrayerService().catch(() => {});
    }
  }, []);

  useEffect(() => {
    void refreshLiveStatus();
    const unsub = subscribePermissionChanges(() => {
      void refreshLiveStatus();
    });
    return () => {
      unsub();
    };
  }, [refreshLiveStatus]);

  const handleRequestSingle = async (key: CoreAdhanPermKey) => {
    setBusyKey(key);
    try {
      if (key === 'notifications') {
        const current = await readRealPermissionsSnapshot();
        if (current.notifications.status === 'denied' && isNativeCapacitorAndroid()) {
          await openNativeNotificationSettings();
        } else {
          await requestRealNotificationPermission();
        }
      } else if (key === 'exactAlarm') {
        await openNativeExactAlarmSettings();
      } else if (key === 'fullScreenIntent') {
        await openNativeFullScreenIntentSettings();
      } else if (key === 'battery') {
        await openNativeBatterySettings();
      }
    } catch {
      // handled below via live status check
    } finally {
      const after = await readRealPermissionsSnapshot();
      setSnap(after);
      const grantedNow = isCoreEntryGranted(after, key);
      saveCorePermState(key, grantedNow);
      setDeniedKeys((prev) => ({
        ...prev,
        [key]: !grantedNow,
      }));
      setBusyKey(null);
      if (areCore4AdhanPermissionsGranted(after)) {
        void ensureNativePrayerService().catch(() => {});
      }
    }
  };

  const grantedCount = CORE_PERMISSION_ITEMS.filter((item) =>
    isCoreEntryGranted(snap, item.key),
  ).length;
  const allGranted = areCore4AdhanPermissionsGranted(snap);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="أذونات الأذان"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-[#0A2219] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#C9A227]/30 bg-[#061811] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#C9A227]/20 text-[#F6D365]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base font-extrabold text-[#F6D365]">
                أذونات الأذان
              </h3>
              <p className="text-[11px] font-semibold text-[#D6CEB8]/85">
                فعّل كل إذن لوحده ({grantedCount} من 4) لضمان الأذان والتليفون مقفول
              </p>
            </div>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="إغلاق"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/40 bg-black/40 text-[#FCE38A] active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* 4 Separate Permission Cards */}
        <div className="space-y-3 overflow-y-auto p-4">
          {CORE_PERMISSION_ITEMS.map((item) => {
            const granted = isCoreEntryGranted(snap, item.key);
            const showDenied = !granted && deniedKeys[item.key];
            const isBusy = busyKey === item.key;

            return (
              <div
                key={item.key}
                className={`rounded-2xl border p-3.5 transition ${
                  granted
                    ? 'border-emerald-500/60 bg-emerald-950/35'
                    : showDenied
                      ? 'border-rose-500/60 bg-rose-950/25'
                      : 'border-[#C9A227]/35 bg-[#0E3326]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        granted
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-[#C9A227]/20 text-[#FCE38A]'
                      }`}
                    >
                      {granted ? <CheckCircle2 className="h-5 w-5" /> : item.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white">
                        {item.titleAr}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#D6CEB8]/85">
                        {item.descAr}
                      </p>
                    </div>
                  </div>
                  {granted && (
                    <span className="shrink-0 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-extrabold text-emerald-300">
                      مسموح ✅
                    </span>
                  )}
                </div>

                {!granted && showDenied && (
                  <div className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-rose-500/40 bg-black/35 px-2.5 py-2 text-[11px] font-bold text-rose-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span>{DENIAL_WARNING_TEXT}</span>
                  </div>
                )}

                {!granted && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleRequestSingle(item.key)}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C9A227] to-[#DFB93F] px-3 py-2.5 text-xs font-extrabold text-[#051811] shadow transition active:scale-[0.98] disabled:opacity-60"
                  >
                    {isBusy ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>جاري التحقق...</span>
                      </>
                    ) : showDenied ? (
                      <span>حاول تاني</span>
                    ) : (
                      <span>{item.titleAr}</span>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="space-y-2 border-t border-[#C9A227]/25 bg-[#061811] p-4">
          {allGranted ? (
            <button
              type="button"
              onClick={onCompleted}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-sm font-extrabold text-[#04150E] shadow-lg active:scale-[0.98]"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>تم تفعيل جميع الأذونات — متابعة</span>
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void refreshLiveStatus()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#C9A227]/45 bg-[#0E3326] py-2.5 text-xs font-extrabold text-[#FCE38A] active:scale-[0.98]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>تحديث الحالة</span>
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded-xl border border-white/15 bg-black/35 px-4 py-2.5 text-xs font-bold text-zinc-300 active:scale-[0.98]"
                >
                  لاحقاً
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
