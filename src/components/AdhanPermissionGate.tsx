import React, {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Clock,
  Layers,
  PhoneCall,
  Power,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {UserLocation} from '../types';
import {ensureNativePrayerService} from '../utils/nativeBridge';
import {
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  isNativeCapacitorAndroid,
  openNativeBatterySettings,
  openNativeBootAutostartSettings,
  openNativeExactAlarmSettings,
  openNativeFullScreenIntentSettings,
  openNativeNotificationSettings,
  openNativeOverlaySettings,
  openNativePhoneSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestRealNotificationPermission,
  requestRealPhoneStatePermission,
  subscribePermissionChanges,
} from '../utils/permissions';

interface AdhanPermissionGateProps {
  onSaveLocation?: (loc: UserLocation) => void;
  onCompleted: () => void;
  onCancel?: () => void;
}

export type AdhanGatePermKey =
  | 'exactAlarm'
  | 'overlay'
  | 'fullScreenIntent'
  | 'battery'
  | 'phoneState'
  | 'bootCompleted'
  | 'notifications';

interface GatePermItem {
  key: AdhanGatePermKey;
  titleAr: string;
  descAr: string;
  required: boolean;
  icon: React.ReactNode;
}

const ADHAN_GATE_ITEMS: GatePermItem[] = [
  {
    key: 'exactAlarm',
    titleAr: 'المنبه الدقيق (Exact Alarm)',
    descAr: 'لتشغيل الأذان والتنبيه والإقامة في موعدهم بالثانية بدون تأخير من أندرويد.',
    required: true,
    icon: <Clock className="h-5 w-5" />,
  },
  {
    key: 'overlay',
    titleAr: 'الظهور فوق التطبيقات (Overlay)',
    descAr: 'لإظهار شاشة الأذان والتنبيه فوق التطبيقات الأخرى عند دخول وقت الصلاة.',
    required: true,
    icon: <Smartphone className="h-5 w-5" />,
  },
  {
    key: 'fullScreenIntent',
    titleAr: 'الشاشة الكاملة فوق القفل (Full Screen Intent)',
    descAr: 'لفتح شاشة الأذان والتنبيه كاملة فوق قفل الشاشة والموبايل مقفول.',
    required: true,
    icon: <Layers className="h-5 w-5" />,
  },
  {
    key: 'battery',
    titleAr: 'تجاهل توفير البطارية (Battery Optimization)',
    descAr: 'لمنع النظام من إيقاف الأذان أو تأخيره عندما يكون الموبايل مقفولاً.',
    required: true,
    icon: <BatteryCharging className="h-5 w-5" />,
  },
  {
    key: 'phoneState',
    titleAr: 'حالة المكالمات (Phone State)',
    descAr: 'لإيقاف الأذان تلقائياً أثناء المكالمات وعدم تكراره بعدها.',
    required: true,
    icon: <PhoneCall className="h-5 w-5" />,
  },
  {
    key: 'bootCompleted',
    titleAr: 'التشغيل مع فتح الموبايل (Boot Completed)',
    descAr: 'لإعادة جدولة جميع مواقيت الصلاة تلقائياً بعد إعادة تشغيل الموبايل.',
    required: true,
    icon: <Power className="h-5 w-5" />,
  },
  {
    key: 'notifications',
    titleAr: 'إذن الإشعارات (اختياري)',
    descAr: 'لعرض إشعارات الدعاء بعد الأذان والتنبيهات. لو رفضته، باقي التطبيق يفضل شغال عادي.',
    required: false,
    icon: <BellRing className="h-5 w-5" />,
  },
];

const DENIAL_WARNING_TEXT = 'لو مديتش الإذن ده - الأذان مش هييجي والتليفون مقفول';

function isEntryGranted(
  snap: RealPermissionSnapshot,
  key: AdhanGatePermKey,
): boolean {
  const entry = snap[key];
  if (!entry) return false;
  return Boolean(entry.granted) || entry.status === 'unsupported';
}

/**
 * Checks whether all mandatory Android Adhan permissions are REALLY granted by the OS.
 * Notifications is intentionally excluded so denying it never blocks the app.
 */
export function areCore4AdhanPermissionsGranted(
  snap: RealPermissionSnapshot,
): boolean {
  if (!isNativeCapacitorAndroid()) {
    return true;
  }
  return ADHAN_GATE_ITEMS.filter((item) => item.required).every((item) =>
    isEntryGranted(snap, item.key),
  );
}

export const AdhanPermissionGate: React.FC<AdhanPermissionGateProps> = ({
  onCompleted,
  onCancel,
}) => {
  const [snap, setSnap] = useState<RealPermissionSnapshot>(
    INITIAL_REAL_PERMISSION_SNAPSHOT,
  );
  const [busyKey, setBusyKey] = useState<AdhanGatePermKey | null>(null);
  const [deniedKeys, setDeniedKeys] = useState<Partial<Record<AdhanGatePermKey, boolean>>>({});

  const refreshLiveStatus = useCallback(async () => {
    const fresh = await readRealPermissionsSnapshot();
    setSnap(fresh);

    const nextDenied: Partial<Record<AdhanGatePermKey, boolean>> = {};
    for (const item of ADHAN_GATE_ITEMS) {
      const granted = isEntryGranted(fresh, item.key);
      if (granted) {
        nextDenied[item.key] = false;
      } else if (fresh[item.key]?.status === 'denied') {
        nextDenied[item.key] = true;
      }
    }
    setDeniedKeys((prev) => ({...prev, ...nextDenied}));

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

  const handleRequestSingle = async (key: AdhanGatePermKey) => {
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
      } else if (key === 'overlay') {
        await openNativeOverlaySettings();
      } else if (key === 'fullScreenIntent') {
        await openNativeFullScreenIntentSettings();
      } else if (key === 'battery') {
        await openNativeBatterySettings();
      } else if (key === 'phoneState') {
        const current = await readRealPermissionsSnapshot();
        if (current.phoneState.status === 'denied' && isNativeCapacitorAndroid()) {
          await openNativePhoneSettings();
        } else {
          const res = await requestRealPhoneStatePermission();
          if (res === 'denied') {
            await openNativePhoneSettings();
          }
        }
      } else if (key === 'bootCompleted') {
        await openNativeBootAutostartSettings();
      }
    } catch {
      // live snapshot below reflects real OS status
    } finally {
      const after = await readRealPermissionsSnapshot();
      setSnap(after);
      const grantedNow = isEntryGranted(after, key);
      setDeniedKeys((prev) => ({
        ...prev,
        [key]: !grantedNow,
      }));
      setBusyKey(null);
      if (areCore4AdhanPermissionsGranted(after)) {
        void ensureNativePrayerService().catch(() => {});
        onCompleted();
      }
    }
  };

  const requiredItems = ADHAN_GATE_ITEMS.filter((i) => i.required);
  const grantedRequiredCount = requiredItems.filter((item) =>
    isEntryGranted(snap, item.key),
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
                فعّل الأذونات الأساسية ({grantedRequiredCount} من {requiredItems.length}) للدخول لقسم الأذان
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

        {/* Real OS Status Cards */}
        <div className="space-y-2.5 overflow-y-auto p-4">
          {ADHAN_GATE_ITEMS.map((item) => {
            const granted = isEntryGranted(snap, item.key);
            const showDenied = item.required && !granted && Boolean(deniedKeys[item.key]);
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
                  <span
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-extrabold ${
                      granted
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-black/35 text-amber-300'
                    }`}
                  >
                    {granted ? 'مفعل ✓' : 'غير مفعل'}
                  </span>
                </div>

                {showDenied && (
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
                      <span>تفعيل من إعدادات النظام</span>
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
              <span>دخول قسم الأذان الآن</span>
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void refreshLiveStatus()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#C9A227]/45 bg-[#0E3326] py-2.5 text-xs font-extrabold text-[#FCE38A] active:scale-[0.98]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>تحديث الحالة من النظام</span>
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded-xl border border-white/15 bg-black/35 px-4 py-2.5 text-xs font-bold text-zinc-300 active:scale-[0.98]"
                >
                  رجوع
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
