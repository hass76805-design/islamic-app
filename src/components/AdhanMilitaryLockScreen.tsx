import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlarmClock,
  BatteryCharging,
  BellRing,
  Check,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {
  areMilitaryAdhanPermissionsGranted,
  BENI_SUEF_COORDS,
  isNativeCapacitorAndroid,
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeNotificationSettings,
  openNativeOrBrowserSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestRealLocationPermission,
  requestRealNotificationPermission,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from '../utils/permissions';

interface AdhanMilitaryLockScreenProps {
  snapshot: RealPermissionSnapshot;
  isRevoked: boolean;
  onSaveLocation: (loc: UserLocation) => void;
  onSnapshotUpdated: (snap: RealPermissionSnapshot) => void;
  onAllGranted: (snap: RealPermissionSnapshot) => void;
  onSkip?: () => void;
}

type OnboardingStepId =
  | 'notifications'
  | 'exactAlarm'
  | 'battery'
  | 'location';

export const AdhanMilitaryLockScreen: React.FC<AdhanMilitaryLockScreenProps> = ({
  snapshot,
  isRevoked,
  onSaveLocation,
  onSnapshotUpdated,
  onAllGranted,
  onSkip,
}) => {
  const [enforcing, setEnforcing] = useState(false);
  const [activeStep, setActiveStep] = useState<OnboardingStepId | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const flowActiveRef = useRef(false);
  const stepLockRef = useRef(false);

  const isAndroidApk = isNativeCapacitorAndroid();

  const finishIfAllGranted = useCallback(
    (snap: RealPermissionSnapshot): boolean => {
      if (!areMilitaryAdhanPermissionsGranted(snap)) return false;
      flowActiveRef.current = false;
      setEnforcing(false);
      setActiveStep(null);
      setStatusMessage(null);
      onAllGranted(snap);
      return true;
    },
    [onAllGranted],
  );

  const advanceRemainingSteps = useCallback(
    async (
      initialSnap: RealPermissionSnapshot,
      triggerActionForMissing: boolean,
    ) => {
      let snap = initialSnap;

      // 2. Android Exact Alarm (canScheduleExactAlarms() === true)
      if (isAndroidApk && !snap.exactAlarm.granted) {
        setActiveStep('exactAlarm');
        setStatusMessage(
          'الخطوة ٢: فعّل إذن المنبه الدقيق (Alarms & reminders) ليعمل الأذان في الثانية المحددة',
        );
        if (triggerActionForMissing) {
          await openNativeExactAlarmSettings();
          const after = await readRealPermissionsSnapshot();
          onSnapshotUpdated(after);
          snap = after;
          if (!snap.exactAlarm.granted) {
            return;
          }
        } else {
          return;
        }
      }

      // 3. Android Ignore Battery Optimizations (isIgnoringBatteryOptimizations() === true)
      if (isAndroidApk && !snap.battery.granted) {
        setActiveStep('battery');
        setStatusMessage(
          'الخطوة ٣: فعّل استثناء البطارية (Unrestricted) لاستمرار الأذان والهاتف مقفول',
        );
        if (triggerActionForMissing) {
          await openNativeBatterySettings();
          const after = await readRealPermissionsSnapshot();
          onSnapshotUpdated(after);
          snap = after;
          if (!snap.battery.granted) {
            return;
          }
        } else {
          return;
        }
      }

      // 4. Location (ACCESS_FINE_LOCATION + ACCESS_COARSE_LOCATION / iOS Always+WhenInUse) -> Beni Suef default fallback
      if (!snap.location.granted) {
        setActiveStep('location');
        setStatusMessage(
          'الخطوة الأخيرة: السماح بالموقع الجغرافي لحساب مواقيت الصلاة في بني سويف بدقة',
        );
        if (triggerActionForMissing) {
          let gpsCoordsSaved = false;
          const locStatus = await requestRealLocationPermission(
            ({latitude, longitude}) => {
              gpsCoordsSaved = true;
              const nearest = findNearestCity(latitude, longitude);
              onSaveLocation({
                latitude,
                longitude,
                city: nearest.city,
                country: nearest.country,
                isGps: true,
              });
            },
          );
          const afterLoc = await readRealPermissionsSnapshot();
          onSnapshotUpdated(afterLoc);
          if (afterLoc.location.granted || locStatus === 'granted') {
            if (!gpsCoordsSaved) {
              onSaveLocation({
                ...BENI_SUEF_COORDS,
                isGps: true,
              });
            }
            if (finishIfAllGranted(afterLoc)) return;
          } else if (locStatus === 'denied') {
            setStatusMessage(
              'تم رفض الموقع — تم فتح إعدادات التطبيق، فعّل إذن الموقع ثم ارجع وسنتحقق تلقائياً',
            );
            await openNativeOrBrowserSettings();
          }
        }
        return;
      }

      finishIfAllGranted(snap);
    },
    [finishIfAllGranted, isAndroidApk, onSaveLocation, onSnapshotUpdated],
  );

  const runSequentialActivation = useCallback(
    async (triggerActionForMissing: boolean) => {
      if (stepLockRef.current) return;
      stepLockRef.current = true;
      try {
        const snap = await readRealPermissionsSnapshot();
        onSnapshotUpdated(snap);
        if (finishIfAllGranted(snap)) return;

        // 1. Notifications (PushNotifications.requestPermissions / UNUserNotificationCenter)
        if (!snap.notifications.granted) {
          setActiveStep('notifications');
          setStatusMessage(
            'الخطوة ١: السماح بالإشعارات لتصلك تنبيهات الأذان في وقتها',
          );
          if (triggerActionForMissing) {
            const res = await requestRealNotificationPermission();
            const afterNotif = await readRealPermissionsSnapshot();
            onSnapshotUpdated(afterNotif);
            if (!afterNotif.notifications.granted) {
              if (res === 'denied' || isAndroidApk) {
                setStatusMessage(
                  'الإشعارات غير مفعلة — تم فتح إعدادات التطبيق، فعّل الإشعارات ثم ارجع',
                );
                if (res === 'denied') {
                  await openNativeOrBrowserSettings();
                } else {
                  await openNativeNotificationSettings();
                }
              } else {
                setStatusMessage(
                  'يرجى السماح بالإشعارات من المتصفح أو إعدادات التطبيق ثم المحاولة مجدداً',
                );
              }
              return;
            }
            await advanceRemainingSteps(afterNotif, true);
          }
          return;
        }

        await advanceRemainingSteps(snap, triggerActionForMissing);
      } finally {
        stepLockRef.current = false;
      }
    },
    [
      advanceRemainingSteps,
      finishIfAllGranted,
      isAndroidApk,
      onSnapshotUpdated,
    ],
  );

  // Re-verify real permissions automatically whenever returning from OS Settings
  useEffect(() => {
    const onResumeCheck = () => {
      if (flowActiveRef.current) {
        void runSequentialActivation(true);
      } else {
        void readRealPermissionsSnapshot().then((snap) => {
          onSnapshotUpdated(snap);
          finishIfAllGranted(snap);
        });
      }
    };

    const unsub = subscribePermissionChanges(onResumeCheck);
    const interval = window.setInterval(() => {
      if (flowActiveRef.current) {
        void runSequentialActivation(false);
      }
    }, 1200);

    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, [finishIfAllGranted, onSnapshotUpdated, runSequentialActivation]);

  const handleActivateClick = () => {
    setSessionAudioUnlocked(true);
    flowActiveRef.current = true;
    setEnforcing(true);
    void runSequentialActivation(true);
  };

  const steps: Array<{
    id: OnboardingStepId;
    label: string;
    granted: boolean;
    icon: React.ReactNode;
  }> = [
    {
      id: 'notifications',
      label: isAndroidApk
        ? '١. إشعارات الأذان (POST_NOTIFICATIONS)'
        : '١. إشعارات الأذان والأصوات (UNUserNotificationCenter)',
      granted: snapshot.notifications.granted,
      icon: <BellRing className="h-4 w-4" />,
    },
    ...(isAndroidApk
      ? [
          {
            id: 'exactAlarm' as OnboardingStepId,
            label: '٢. المنبه الدقيق (SCHEDULE_EXACT_ALARM)',
            granted: snapshot.exactAlarm.granted,
            icon: <AlarmClock className="h-4 w-4" />,
          },
          {
            id: 'battery' as OnboardingStepId,
            label: '٣. استثناء البطارية في الخلفية (IGNORE_BATTERY_OPTIMIZATIONS)',
            granted: snapshot.battery.granted,
            icon: <BatteryCharging className="h-4 w-4" />,
          },
        ]
      : []),
    {
      id: 'location',
      label: isAndroidApk
        ? '٤. الموقع الجغرافي — بني سويف (GPS)'
        : '٢. الموقع الجغرافي الدائم — بني سويف (Location)',
      granted: snapshot.location.granted,
      icon: <MapPin className="h-4 w-4" />,
    },
  ];

  return (
    <div
      dir="rtl"
      role="region"
      aria-labelledby="adhan-onboarding-title"
      className="flex min-h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#071A13] via-[#050C09] to-black px-4 py-6 text-white"
    >
      <div className="w-full max-w-md space-y-5 rounded-3xl border-2 border-[#C9A227]/75 bg-[#081510]/95 p-6 text-center shadow-[0_0_55px_rgba(201,162,39,0.22)]">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#C9A227] bg-gradient-to-br from-[#C9A227]/25 to-[#0D2B20] text-[#F6D365] shadow-lg">
          {isRevoked ? (
            <BellRing className="h-8 w-8" />
          ) : (
            <ShieldCheck className="h-8 w-8" />
          )}
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A227]/45 bg-[#122D22] px-3 py-1 text-[11px] font-extrabold text-[#FCE38A]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>المؤذن الإلكتروني الفوري — بني سويف</span>
          </div>

          <h1
            id="adhan-onboarding-title"
            className="text-xl font-black leading-snug text-[#F6D365]"
          >
            {isRevoked
              ? 'إعادة تفعيل أذونات الأذان'
              : 'مرحباً بك في المؤذن الإلكتروني'}
          </h1>

          <p className="text-sm font-bold leading-relaxed text-[#E6DFC8]">
            عشان الاذان يوصلك في وقته حتى لو الموبايل مقفول
          </p>
        </div>

        {/* Real OS Permission Checklist (Strictly Verified) */}
        <div className="space-y-2 text-right">
          {steps.map((st) => {
            const isActive = activeStep === st.id;
            return (
              <div
                key={st.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
                  st.granted
                    ? 'border-emerald-500/60 bg-emerald-950/35 text-emerald-300'
                    : isActive
                      ? 'border-[#F6D365] bg-[#1C1606] text-[#FCE38A]'
                      : 'border-[#C9A227]/30 bg-black/50 text-zinc-200'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-[#F6D365]">{st.icon}</span>
                  <span className="truncate">{st.label}</span>
                </div>
                <span className="shrink-0 text-[11px] font-black">
                  {st.granted ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      مفعل ✓
                    </span>
                  ) : isActive ? (
                    <span className="text-[#F6D365]">جاري الفحص...</span>
                  ) : (
                    <span className="text-amber-300">غير مفعل</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {statusMessage && (
          <p className="rounded-2xl border border-[#C9A227]/50 bg-[#141004] px-3.5 py-2.5 text-xs font-extrabold leading-relaxed text-[#FCE38A]">
            {statusMessage}
          </p>
        )}

        {/* Store-Compliant Dual Actions: Activate OR Skip */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleActivateClick}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-4 py-3 text-base font-black text-black shadow-[0_10px_28px_rgba(201,162,39,0.35)] transition active:scale-[0.98]"
          >
            <BellRing className="h-5 w-5 shrink-0" />
            <span>
              {enforcing ? 'متابعة تفعيل الأذونات' : 'تفعيل الاذان الان'}
            </span>
          </button>

          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="flex min-h-[46px] w-full items-center justify-center rounded-2xl border border-[#C9A227]/45 bg-black/55 px-4 py-2.5 text-sm font-extrabold text-[#E6DFC8] transition hover:border-[#F6D365] active:scale-[0.98]"
            >
              تخطي - ادخل عادي
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
