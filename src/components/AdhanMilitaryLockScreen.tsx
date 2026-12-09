import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlarmClock,
  BatteryCharging,
  BellRing,
  Check,
  Layers,
  Lock,
  MapPin,
  ShieldAlert,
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
  openNativeOverlaySettings,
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
}

type MilitaryStepId =
  | 'notifications'
  | 'exactAlarm'
  | 'overlay'
  | 'battery'
  | 'location';

export const AdhanMilitaryLockScreen: React.FC<AdhanMilitaryLockScreenProps> = ({
  snapshot,
  isRevoked,
  onSaveLocation,
  onSnapshotUpdated,
  onAllGranted,
}) => {
  const [enforcing, setEnforcing] = useState(false);
  const [activeStep, setActiveStep] = useState<MilitaryStepId | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const flowActiveRef = useRef(false);
  const stepLockRef = useRef(false);

  const isAndroidApk = isNativeCapacitorAndroid();

  const advanceStrictSequence = useCallback(
    async (triggerActionForMissing: boolean) => {
      if (stepLockRef.current) return;
      stepLockRef.current = true;
      try {
        const snap = await readRealPermissionsSnapshot();
        onSnapshotUpdated(snap);

        if (areMilitaryAdhanPermissionsGranted(snap)) {
          flowActiveRef.current = false;
          setEnforcing(false);
          setActiveStep(null);
          setStatusMessage(null);
          onAllGranted(snap);
          return;
        }

        // 1. POST_NOTIFICATIONS + Notification.requestPermission()
        if (!snap.notifications.granted) {
          setActiveStep('notifications');
          setStatusMessage(
            'الخطوة ١/٥: السماح بالإشعارات (إلزامي — لن يكمل إلا بعد التفعيل)',
          );
          if (triggerActionForMissing) {
            const res = await requestRealNotificationPermission();
            const afterNotif = await readRealPermissionsSnapshot();
            onSnapshotUpdated(afterNotif);
            if (!afterNotif.notifications.granted) {
              if (res === 'denied' || isAndroidApk) {
                setStatusMessage(
                  'تم فتح إعدادات إشعارات النظام — فعّل الإشعارات ثم ارجع للتطبيق',
                );
                await openNativeNotificationSettings();
              } else {
                setStatusMessage(
                  'يجب السماح بالإشعارات للمتابعة — افتح إعدادات الإشعارات واسمح بها',
                );
              }
              return;
            }
            // Notifications just became granted -> continue to step 2
            await advanceStepAfterNotifications(afterNotif, true);
          }
          return;
        }

        await advanceStepAfterNotifications(snap, triggerActionForMissing);
      } finally {
        stepLockRef.current = false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAndroidApk, onAllGranted, onSaveLocation, onSnapshotUpdated],
  );

  const advanceStepAfterNotifications = async (
    currentSnap: RealPermissionSnapshot,
    triggerActionForMissing: boolean,
  ) => {
    let snap = currentSnap;

    // 2. SCHEDULE_EXACT_ALARM (canScheduleExactAlarms() === true)
    if (isAndroidApk && !snap.exactAlarm.granted) {
      setActiveStep('exactAlarm');
      setStatusMessage(
        'الخطوة ٢/٥: فعّل إذن المنبه الدقيق (Alarms & reminders) ثم ارجع للتطبيق',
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

    // 3. SYSTEM_ALERT_WINDOW (Settings.canDrawOverlays() === true)
    if (isAndroidApk && !snap.overlay.granted) {
      setActiveStep('overlay');
      setStatusMessage(
        'الخطوة ٣/٥: فعّل إذن الظهور فوق التطبيقات الأخرى ثم ارجع للتطبيق',
      );
      if (triggerActionForMissing) {
        await openNativeOverlaySettings();
        const after = await readRealPermissionsSnapshot();
        onSnapshotUpdated(after);
        snap = after;
        if (!snap.overlay.granted) {
          return;
        }
      } else {
        return;
      }
    }

    // 4. REQUEST_IGNORE_BATTERY_OPTIMIZATIONS (isIgnoringBatteryOptimizations() === true)
    if (isAndroidApk && !snap.battery.granted) {
      setActiveStep('battery');
      setStatusMessage(
        'الخطوة ٤/٥: اختر السماح بتجاهل تحسين البطارية (Unrestricted) ثم ارجع للتطبيق',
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

    // 5. ACCESS_FINE_LOCATION for Beni Suef + save location
    if (!snap.location.granted) {
      setActiveStep('location');
      setStatusMessage(
        'الخطوة ٥/٥: السماح بالموقع الدقيق (ACCESS_FINE_LOCATION) لبني سويف وحفظه',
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
          if (areMilitaryAdhanPermissionsGranted(afterLoc)) {
            flowActiveRef.current = false;
            setEnforcing(false);
            setActiveStep(null);
            setStatusMessage(null);
            onAllGranted(afterLoc);
          }
        } else {
          setStatusMessage(
            'مطلوب السماح بالموقع الدقيق (ACCESS_FINE_LOCATION) لحفظ موقع بني سويف والمتابعة',
          );
          if (locStatus === 'denied') {
            await openNativeOrBrowserSettings();
          }
        }
      }
      return;
    }

    if (areMilitaryAdhanPermissionsGranted(snap)) {
      flowActiveRef.current = false;
      setEnforcing(false);
      setActiveStep(null);
      setStatusMessage(null);
      onAllGranted(snap);
    }
  };

  // Automatic re-verification loop when user returns from system settings
  useEffect(() => {
    const onResumeCheck = () => {
      if (flowActiveRef.current) {
        void advanceStrictSequence(true);
      } else {
        void readRealPermissionsSnapshot().then((snap) => {
          onSnapshotUpdated(snap);
          if (areMilitaryAdhanPermissionsGranted(snap)) {
            onAllGranted(snap);
          }
        });
      }
    };

    const unsub = subscribePermissionChanges(onResumeCheck);
    const interval = window.setInterval(() => {
      if (flowActiveRef.current) {
        void advanceStrictSequence(false);
      }
    }, 1000);

    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, [advanceStrictSequence, onAllGranted, onSnapshotUpdated]);

  const handleMandatoryActivateClick = () => {
    setSessionAudioUnlocked(true);
    flowActiveRef.current = true;
    setEnforcing(true);
    void advanceStrictSequence(true);
  };

  const steps: Array<{
    id: MilitaryStepId;
    label: string;
    granted: boolean;
    icon: React.ReactNode;
  }> = [
    {
      id: 'notifications',
      label: '١. إشعارات الأذان (POST_NOTIFICATIONS)',
      granted: snapshot.notifications.granted,
      icon: <BellRing className="h-4 w-4" />,
    },
    ...(isAndroidApk
      ? [
          {
            id: 'exactAlarm' as MilitaryStepId,
            label: '٢. المنبه الدقيق (SCHEDULE_EXACT_ALARM)',
            granted: snapshot.exactAlarm.granted,
            icon: <AlarmClock className="h-4 w-4" />,
          },
          {
            id: 'overlay' as MilitaryStepId,
            label: '٣. الظهور فوق التطبيقات (SYSTEM_ALERT_WINDOW)',
            granted: snapshot.overlay.granted,
            icon: <Layers className="h-4 w-4" />,
          },
          {
            id: 'battery' as MilitaryStepId,
            label: '٤. تجاهل البطارية (IGNORE_BATTERY_OPTIMIZATIONS)',
            granted: snapshot.battery.granted,
            icon: <BatteryCharging className="h-4 w-4" />,
          },
        ]
      : []),
    {
      id: 'location',
      label: isAndroidApk
        ? '٥. الموقع الدقيق — بني سويف (ACCESS_FINE_LOCATION)'
        : '٢. الموقع الدقيق — بني سويف (ACCESS_FINE_LOCATION)',
      granted: snapshot.location.granted,
      icon: <MapPin className="h-4 w-4" />,
    },
  ];

  return (
    <div
      dir="rtl"
      role="region"
      aria-labelledby="military-adhan-lock-title"
      className="flex min-h-full w-full flex-col items-center justify-center bg-black px-4 py-6 text-white select-none"
    >
      <div className="w-full max-w-md space-y-5 rounded-3xl border-2 border-[#C9A227]/75 bg-[#050505] p-6 text-center shadow-[0_0_55px_rgba(201,162,39,0.24)]">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 ${
            isRevoked
              ? 'border-red-500/80 bg-red-950/50 text-red-400'
              : 'border-[#C9A227] bg-[#C9A227]/15 text-[#F6D365]'
          }`}
        >
          {isRevoked ? (
            <ShieldAlert className="h-8 w-8" />
          ) : (
            <Lock className="h-8 w-8" />
          )}
        </div>

        <div className="space-y-2">
          <h1
            id="military-adhan-lock-title"
            className={`text-xl font-black leading-snug ${
              isRevoked ? 'text-red-400' : 'text-[#F6D365]'
            }`}
          >
            {isRevoked
              ? 'تم ايقاف الاذان - فعله تاني'
              : 'تطبيق الاذان لن يعمل بدون تفعيل'}
          </h1>
          <p className="text-xs font-bold leading-relaxed text-zinc-300">
            يجب تفعيل جميع الأذونات الإلزامية بالترتيب ليصدح الأذان بدقة في وقته بملء الشاشة حتى عند إغلاق الهاتف أو وضع توفير الطاقة.
          </p>
        </div>

        {/* Read-only verification progress */}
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
                      : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0">{st.icon}</span>
                  <span className="truncate">{st.label}</span>
                </div>
                <span className="shrink-0 text-[11px] font-black">
                  {st.granted ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      مفعل
                    </span>
                  ) : isActive ? (
                    <span className="text-[#F6D365]">قيد التفعيل...</span>
                  ) : (
                    <span className="text-red-400">مطلوب</span>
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

        {/* ONLY ONE BUTTON — NO SKIP, NO BACK, NO X */}
        <button
          type="button"
          onClick={handleMandatoryActivateClick}
          className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-4 py-3 text-base font-black text-black shadow-[0_10px_28px_rgba(201,162,39,0.35)] transition active:scale-[0.98]"
        >
          <BellRing className="h-5 w-5 shrink-0" />
          <span>
            {enforcing
              ? 'متابعة التفعيل الإلزامي الآن'
              : 'تفعيل الاذان الان - الزامي'}
          </span>
        </button>
      </div>
    </div>
  );
};
