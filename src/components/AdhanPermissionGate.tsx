import React, {useCallback, useEffect, useState} from 'react';
import {
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {Geolocation} from '@capacitor/geolocation';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {ensureNativePrayerService} from '../utils/nativeBridge';
import {
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  isNativeCapacitorAndroid,
  openNativeBackgroundSettings,
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeFullScreenIntentSettings,
  openNativeLocationSettings,
  openNativeNotificationSettings,
  openNativePhoneSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestRealLocationPermission,
  requestRealNotificationPermission,
  requestRealPhoneStatePermission,
  subscribePermissionChanges,
} from '../utils/permissions';

interface AdhanPermissionGateProps {
  onSaveLocation: (loc: UserLocation) => void;
  onCompleted: () => void;
  onCancel?: () => void;
}

type GateStepKey =
  | 'location'
  | 'notifications'
  | 'exactAlarm'
  | 'fullScreenIntent'
  | 'battery'
  | 'backgroundActivity'
  | 'phoneState';

interface GateStepMeta {
  key: GateStepKey;
  titleAr: string;
  descAr: string;
  icon: React.ReactNode;
}

const GATE_STEPS: GateStepMeta[] = [
  {
    key: 'location',
    titleAr: 'تحديد الموقع الجغرافي (GPS)',
    descAr:
      'نحتاج تحديد موقعك الفعلي بالـ GPS لحساب مواقيت الصلاة واتجاه القبلة في مدينتك بدقة.',
    icon: <MapPin className="h-5 w-5" />,
  },
  {
    key: 'notifications',
    titleAr: 'إذن الإشعارات',
    descAr: 'السماح بإظهار تنبيهات الأذان والإقامة والتنبيه قبل الصلاة.',
    icon: <BellRing className="h-5 w-5" />,
  },
  {
    key: 'exactAlarm',
    titleAr: 'المنبه الدقيق (Exact Alarm)',
    descAr: 'تشغيل الأذان في اللحظة المحددة تماماً دون تأخير من نظام أندرويد.',
    icon: <Clock className="h-5 w-5" />,
  },
  {
    key: 'fullScreenIntent',
    titleAr: 'شاشة الأذان على شاشة القفل',
    descAr:
      'السماح بفتح شاشة الأذان فوق قفل الشاشة تلقائياً عند دخول وقت الصلاة.',
    icon: <Layers className="h-5 w-5" />,
  },
  {
    key: 'battery',
    titleAr: 'تجاهل تحسين البطارية',
    descAr:
      'عشان الأذان ييجي والتليفون مقفول - دوس سماح (واختر "غير مقيد" لضمان عمله دون إيقاف).',
    icon: <BatteryCharging className="h-5 w-5" />,
  },
  {
    key: 'backgroundActivity',
    titleAr: 'التشغيل في الخلفية والتلقائي',
    descAr:
      'تشغيل خدمة الأذان في الخلفية وإعادة الجدولة بعد إعادة تشغيل الجهاز.',
    icon: <ShieldCheck className="h-5 w-5" />,
  },
  {
    key: 'phoneState',
    titleAr: 'حالة المكالمات (عدم المقاطعة)',
    descAr:
      'قراءة حالة المكالمة حتى لا يقطع صوت الأذان مكالماتك الهاتفية الجارية.',
    icon: <PhoneCall className="h-5 w-5" />,
  },
];

function isGpsSavedInStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem('alzahabi_gps_location');
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<UserLocation>;
    return (
      Boolean(parsed?.isGps) &&
      typeof parsed?.latitude === 'number' &&
      typeof parsed?.longitude === 'number' &&
      Number.isFinite(parsed.latitude) &&
      Number.isFinite(parsed.longitude) &&
      !(Math.abs(parsed.latitude) < 0.001 && Math.abs(parsed.longitude) < 0.001)
    );
  } catch {
    return false;
  }
}

export const AdhanPermissionGate: React.FC<AdhanPermissionGateProps> = ({
  onSaveLocation,
  onCompleted,
  onCancel,
}) => {
  const [snap, setSnap] = useState<RealPermissionSnapshot>(
    INITIAL_REAL_PERMISSION_SNAPSHOT,
  );
  const [gpsCaptured, setGpsCaptured] = useState<boolean>(() =>
    isGpsSavedInStorage(),
  );
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [allCompletedBanner, setAllCompletedBanner] = useState<boolean>(false);

  const visibleSteps = isNativeCapacitorAndroid()
    ? GATE_STEPS
    : GATE_STEPS.filter(
        (s) => s.key === 'location' || s.key === 'notifications',
      );

  const isStepGranted = useCallback(
    (key: GateStepKey, nextSnap: RealPermissionSnapshot, hasGps: boolean) => {
      if (key === 'location') {
        return Boolean(nextSnap.location?.granted) && hasGps;
      }
      const entry = nextSnap[key];
      if (!entry) return true;
      return entry.granted || entry.status === 'unsupported';
    },
    [],
  );

  const refreshLiveStatus = useCallback(async () => {
    const fresh = await readRealPermissionsSnapshot();
    const hasGps = isGpsSavedInStorage();
    setSnap(fresh);
    setGpsCaptured(hasGps);

    const firstPending = visibleSteps.findIndex(
      (step) => !isStepGranted(step.key, fresh, hasGps),
    );
    if (firstPending === -1) {
      setAllCompletedBanner(true);
      await ensureNativePrayerService().catch(() => {});
      window.setTimeout(() => {
        onCompleted();
      }, 900);
    } else {
      setCurrentStepIdx(firstPending);
    }
  }, [isStepGranted, onCompleted, visibleSteps]);

  useEffect(() => {
    void refreshLiveStatus();
    const unsub = subscribePermissionChanges(() => {
      void refreshLiveStatus();
    });
    return () => {
      unsub();
    };
  }, [refreshLiveStatus]);

  const activeStep = visibleSteps[currentStepIdx] || visibleSteps[0];
  const activeStepGranted = isStepGranted(activeStep.key, snap, gpsCaptured);

  const handleCaptureLocation = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const permStatus = await requestRealLocationPermission();
      if (permStatus === 'denied') {
        setErrorMsg(
          'تم رفض إذن الموقع من النظام. افتح إعدادات الموقع واسمح بالوصول ثم ارجع للتطبيق.',
        );
        return;
      }

      let lat = 0;
      let lng = 0;
      try {
        const coordinates = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
        lat = coordinates.coords.latitude;
        lng = coordinates.coords.longitude;
      } catch {
        await new Promise<void>((resolve, reject) => {
          if (!navigator.geolocation) {
            reject(new Error('Geolocation not supported'));
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              lat = pos.coords.latitude;
              lng = pos.coords.longitude;
              resolve();
            },
            (err) => reject(err),
            {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
          );
        });
      }

      if (lat && lng) {
        const nearest = findNearestCity(lat, lng);
        const loc: UserLocation = {
          latitude: lat,
          longitude: lng,
          city: nearest.city,
          country: nearest.country,
          isGps: true,
        };
        window.localStorage.setItem('alzahabi_gps_location', JSON.stringify(loc));
        window.localStorage.setItem('alzahabi_perm_location', 'granted');
        setGpsCaptured(true);
        onSaveLocation(loc);
        await refreshLiveStatus();
      } else {
        setErrorMsg('تعذر تحديد الإحداثيات تلقائياً. تأكد من تفعيل GPS في الجهاز.');
      }
    } catch {
      setErrorMsg(
        'شغل الـ GPS عشان نحدد مواقيت الصلاة لمكانك بدقة، ثم أعد المحاولة.',
      );
    } finally {
      setBusy(false);
    }
  }, [onSaveLocation, refreshLiveStatus]);

  const handleActivateStep = async () => {
    if (activeStep.key === 'location') {
      await handleCaptureLocation();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      if (activeStep.key === 'notifications') {
        const current = await readRealPermissionsSnapshot();
        if (current.notifications.status === 'denied') {
          await openNativeNotificationSettings();
        } else {
          const res = await requestRealNotificationPermission();
          if (res !== 'granted') {
            await openNativeNotificationSettings();
          }
        }
      } else if (activeStep.key === 'exactAlarm') {
        await openNativeExactAlarmSettings();
      } else if (activeStep.key === 'fullScreenIntent') {
        await openNativeFullScreenIntentSettings();
      } else if (activeStep.key === 'battery') {
        await openNativeBatterySettings();
      } else if (activeStep.key === 'backgroundActivity') {
        await ensureNativePrayerService().catch(() => {});
        await openNativeBackgroundSettings();
      } else if (activeStep.key === 'phoneState') {
        const current = await readRealPermissionsSnapshot();
        if (current.phoneState?.status === 'denied') {
          await openNativePhoneSettings();
        } else {
          const res = await requestRealPhoneStatePermission();
          if (res === 'denied') {
            await openNativePhoneSettings();
          }
        }
      }
    } catch {
      setErrorMsg('حدث خطأ أثناء فتح إعدادات الإذن. حاول مرة أخرى.');
    } finally {
      setBusy(false);
      await refreshLiveStatus();
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="بوابة أذونات المؤذن الإلكتروني"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-[#0A2219] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#C9A227]/30 bg-[#061811] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#C9A227]/20 text-[#F6D365]">
              {activeStep.icon}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-extrabold text-[#F6D365]">
                {activeStep.titleAr}
              </h3>
              <p className="text-[11px] text-[#D6CEB8]/80">
                الخطوة {currentStepIdx + 1} من {visibleSteps.length} لتشغيل المؤذن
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

        {/* Status Checklist Strip */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#C9A227]/15 bg-[#05140E] px-4 py-2.5">
          {visibleSteps.map((step, idx) => {
            const granted = isStepGranted(step.key, snap, gpsCaptured);
            const active = idx === currentStepIdx;
            return (
              <button
                key={step.key}
                type="button"
                onClick={() => setCurrentStepIdx(idx)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-extrabold transition ${
                  granted
                    ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
                    : active
                      ? 'border-[#C9A227] bg-[#C9A227]/20 text-[#FCE38A]'
                      : 'border-white/15 bg-black/40 text-zinc-400'
                }`}
              >
                <span>{granted ? 'تم السماح ✅' : `${idx + 1}. ${step.titleAr.split('(')[0].trim()}`}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="space-y-4 p-5 text-center">
          {allCompletedBanner ? (
            <div className="space-y-3 py-6">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-400">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h4 className="text-lg font-extrabold text-[#F6D365]">
                تم السماح ✅ بجميع أذونات المؤذن
              </h4>
              <p className="text-xs text-emerald-200">
                جاري فتح قسم المؤذن الإلكتروني...
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2 rounded-2xl border border-[#C9A227]/30 bg-[#0E3326] p-4 text-sm leading-relaxed text-[#FCE38A]/90">
                <p>{activeStep.descAr}</p>
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-black/40 px-3 py-1 text-xs font-extrabold">
                  {activeStepGranted ? (
                    <span className="text-emerald-300">تم السماح ✅</span>
                  ) : snap[activeStep.key]?.status === 'denied' ? (
                    <span className="text-amber-300">مطلوب التفعيل من إعدادات الجهاز</span>
                  ) : (
                    <span className="text-[#FCE38A]">في انتظار التفعيل</span>
                  )}
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/50 bg-rose-950/50 p-3 text-xs font-bold text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2.5">
                {activeStepGranted ? (
                  <button
                    type="button"
                    onClick={() => void refreshLiveStatus()}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-extrabold text-black active:scale-95"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>تم السماح ✅ — متابعة</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleActivateStep()}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#C9A227] to-[#DFB93F] py-3.5 text-sm font-extrabold text-[#051811] shadow-lg transition active:scale-95 disabled:opacity-50"
                  >
                    {busy ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>جاري الفتح والتحقق...</span>
                      </>
                    ) : (
                      <span>
                        {activeStep.key === 'location'
                          ? 'تحديد الموقع بالـ GPS الآن'
                          : 'تفعيل الإذن من النظام'}
                      </span>
                    )}
                  </button>
                )}

                {activeStep.key === 'location' && (
                  <button
                    type="button"
                    onClick={() => void openNativeLocationSettings()}
                    className="w-full rounded-xl border border-[#C9A227]/40 bg-[#061811] py-2.5 text-xs font-bold text-[#F6D365]"
                  >
                    فتح إعدادات الموقع (GPS) في الجهاز
                  </button>
                )}

                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="w-full rounded-xl border border-white/15 bg-black/30 py-2.5 text-xs font-bold text-zinc-300"
                  >
                    العودة للصفحة الرئيسية
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
