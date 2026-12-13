import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {ensureNativePrayerService} from '../utils/nativeBridge';
import {
  AdhanSixPermissionKey,
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  isNativeCapacitorAndroid,
  markLocationSavedOnce,
  openNativeBackgroundSettings,
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeLocationSettings,
  openNativeNotificationSettings,
  openNativeOverlaySettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestFullScreenIntentIfNeeded,
  requestRealLocationPermission,
  requestRealNotificationPermission,
  setFirstRunWizardCompleted,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from '../utils/permissions';

interface WizardStepConfig {
  key: AdhanSixPermissionKey;
  order: number;
  titleAr: string;
  subtitleAr: string;
  buttonLabelAr: string;
  icon: typeof BellRing;
}

const WIZARD_STEPS: WizardStepConfig[] = [
  {
    key: 'notifications',
    order: 1,
    titleAr: 'إذن الإشعارات',
    subtitleAr:
      'لازم لتشغيل تنبيهات الأذان والإقامة وقيام الليل والشاشة الكاملة على الهاتف.',
    buttonLabelAr: 'تفعيل الإشعارات الآن',
    icon: BellRing,
  },
  {
    key: 'location',
    order: 2,
    titleAr: 'إذن الموقع (GPS)',
    subtitleAr:
      'لحساب مواقيت الصلاة في مدينتك بدقة من أول تشغيل بدون بحث يدوي.',
    buttonLabelAr: 'تحديد الموقع الآن',
    icon: MapPin,
  },
  {
    key: 'exactAlarm',
    order: 3,
    titleAr: 'إذن المنبه الدقيق (Exact Alarm)',
    subtitleAr:
      'يفتح إعدادات النظام لتفعيل المنبه الدقيق حتى يرفع الأذان في نفس الثانية بدون تأخير.',
    buttonLabelAr: 'فتح إعدادات المنبه الدقيق',
    icon: Clock,
  },
  {
    key: 'battery',
    order: 4,
    titleAr: 'تجاهل تحسين البطارية',
    subtitleAr:
      'اختر «عدم التحسين / سماح» حتى لا يغلق النظام خدمة الأذان عند قفل الشاشة.',
    buttonLabelAr: 'فتح إعدادات البطارية (عدم التحسين)',
    icon: BatteryCharging,
  },
  {
    key: 'overlay',
    order: 5,
    titleAr: 'الظهور فوق التطبيقات',
    subtitleAr:
      'مطلوب لإظهار شاشة المؤذن الإلكتروني كاملة عند الأذان فوق القفل وأي تطبيق.',
    buttonLabelAr: 'تفعيل الظهور فوق التطبيقات',
    icon: Layers,
  },
  {
    key: 'backgroundActivity',
    order: 6,
    titleAr: 'التشغيل في الخلفية 24 ساعة',
    subtitleAr:
      'تفعيل الخدمة الدائمة والتشغيل التلقائي ليعمل الأذان حتى لو أغلقت التطبيق تمامًا.',
    buttonLabelAr: 'تفعيل التشغيل في الخلفية',
    icon: ShieldCheck,
  },
];

interface FirstRunPermissionsWizardProps {
  onSaveLocation: (loc: UserLocation) => void;
  onCompleted: (finalSnapshot: RealPermissionSnapshot) => void;
}

export const FirstRunPermissionsWizard: React.FC<
  FirstRunPermissionsWizardProps
> = ({onSaveLocation, onCompleted}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [snapshot, setSnapshot] = useState<RealPermissionSnapshot>(
    INITIAL_REAL_PERMISSION_SNAPSHOT,
  );
  const [busy, setBusy] = useState(false);
  const [rejectedStepKey, setRejectedStepKey] =
    useState<AdhanSixPermissionKey | null>(null);
  const [retryCounts, setRetryCounts] = useState<Record<string, number>>({});
  const [step6Requested, setStep6Requested] = useState(false);

  const actionLockRef = useRef(false);
  const awaitingReturnForKeyRef = useRef<AdhanSixPermissionKey | null>(null);
  const completedOnceRef = useRef(false);

  const currentStep = WIZARD_STEPS[stepIndex] || WIZARD_STEPS[0];
  const currentEntry = snapshot[currentStep.key];

  const isCurrentStepGranted = useMemo(() => {
    if (currentStep.key === 'backgroundActivity') {
      // Step 6 must always be explicitly confirmed on Android so user starts PrayerService & OEM background settings
      if (isNativeCapacitorAndroid()) {
        return step6Requested && Boolean(snapshot.backgroundActivity.granted);
      }
      return step6Requested || Boolean(snapshot.backgroundActivity.granted);
    }
    return Boolean(currentEntry?.granted);
  }, [currentStep.key, currentEntry?.granted, snapshot.backgroundActivity.granted, step6Requested]);

  const finishWizard = useCallback(
    async (finalSnap: RealPermissionSnapshot) => {
      if (completedOnceRef.current) return;
      completedOnceRef.current = true;
      try {
        await requestFullScreenIntentIfNeeded();
      } catch {
        // non-blocking
      }
      try {
        await ensureNativePrayerService();
      } catch {
        // non-blocking
      }
      try {
        await setFirstRunWizardCompleted(true);
      } catch {
        // non-blocking
      }
      onCompleted(finalSnap);
    },
    [onCompleted],
  );

  const advanceOrFinish = useCallback(
    (freshSnap: RealPermissionSnapshot, fromIndex: number) => {
      setRejectedStepKey(null);
      if (fromIndex >= WIZARD_STEPS.length - 1) {
        void finishWizard(freshSnap);
        return;
      }
      setStepIndex(fromIndex + 1);
    },
    [finishWizard],
  );

  const refreshSnapshot = useCallback(async (): Promise<RealPermissionSnapshot> => {
    const fresh = await readRealPermissionsSnapshot();
    setSnapshot(fresh);
    return fresh;
  }, []);

  useEffect(() => {
    void refreshSnapshot();
    const unsub = subscribePermissionChanges(() => {
      void (async () => {
        const fresh = await readRealPermissionsSnapshot();
        setSnapshot(fresh);
        const awaitedKey = awaitingReturnForKeyRef.current;
        if (!awaitedKey) return;
        const idx = WIZARD_STEPS.findIndex((s) => s.key === awaitedKey);
        if (idx < 0) return;

        const stepGranted =
          awaitedKey === 'backgroundActivity'
            ? Boolean(fresh.backgroundActivity.granted)
            : Boolean(fresh[awaitedKey]?.granted);

        if (stepGranted) {
          awaitingReturnForKeyRef.current = null;
          setRejectedStepKey(null);
          if (awaitedKey === 'backgroundActivity') {
            setStep6Requested(true);
            void finishWizard(fresh);
          } else if (idx === stepIndex) {
            advanceOrFinish(fresh, idx);
          }
        } else if (idx === stepIndex) {
          setRejectedStepKey(awaitedKey);
        }
      })();
    });
    return () => unsub();
  }, [advanceOrFinish, finishWizard, refreshSnapshot, stepIndex]);

  const handleSaveGps = useCallback(
    ({latitude, longitude}: {latitude: number; longitude: number}) => {
      markLocationSavedOnce();
      const nearest = findNearestCity(latitude, longitude);
      onSaveLocation({
        latitude,
        longitude,
        city: nearest.city,
        country: nearest.country,
        isGps: true,
      });
    },
    [onSaveLocation],
  );

  const runCurrentStepRequest = async (isRetry: boolean) => {
    if (actionLockRef.current || busy) return;
    setSessionAudioUnlocked(true);
    actionLockRef.current = true;
    setBusy(true);
    const step = currentStep;
    const key = step.key;
    awaitingReturnForKeyRef.current = key;

    try {
      if (key === 'notifications') {
        const before = await readRealPermissionsSnapshot();
        if (!before.notifications.granted) {
          if (before.notifications.status === 'denied' && isRetry) {
            await openNativeNotificationSettings();
          } else {
            const st = await requestRealNotificationPermission();
            if (st !== 'granted' && isNativeCapacitorAndroid()) {
              await openNativeNotificationSettings();
            }
          }
        }
      } else if (key === 'location') {
        const before = await readRealPermissionsSnapshot();
        if (before.location.status === 'denied' && isRetry && isNativeCapacitorAndroid()) {
          await openNativeLocationSettings();
        } else {
          const st = await requestRealLocationPermission(handleSaveGps);
          if (st === 'denied' && isRetry && isNativeCapacitorAndroid()) {
            await openNativeLocationSettings();
          }
        }
      } else if (key === 'exactAlarm') {
        await openNativeExactAlarmSettings();
      } else if (key === 'battery') {
        await openNativeBatterySettings();
      } else if (key === 'overlay') {
        await openNativeOverlaySettings();
      } else if (key === 'backgroundActivity') {
        await ensureNativePrayerService();
        await requestFullScreenIntentIfNeeded();
        if (isNativeCapacitorAndroid()) {
          await openNativeBackgroundSettings();
        }
        setStep6Requested(true);
      }

      const fresh = await readRealPermissionsSnapshot();
      setSnapshot(fresh);

      const grantedAfter =
        key === 'backgroundActivity'
          ? Boolean(fresh.backgroundActivity.granted)
          : Boolean(fresh[key]?.granted);

      if (grantedAfter) {
        awaitingReturnForKeyRef.current = null;
        setRejectedStepKey(null);
        advanceOrFinish(fresh, stepIndex);
      } else {
        setRejectedStepKey(key);
        setRetryCounts((prev) => ({
          ...prev,
          [key]: (prev[key] || 0) + 1,
        }));
      }
    } catch {
      // Never crash if OS Settings intent is missing/blocked
      setRejectedStepKey(key);
      setRetryCounts((prev) => ({
        ...prev,
        [key]: (prev[key] || 0) + 1,
      }));
    } finally {
      actionLockRef.current = false;
      setBusy(false);
    }
  };

  const StepIcon = currentStep.icon;
  const currentRetries = retryCounts[currentStep.key] || 0;
  const isRejected = rejectedStepKey === currentStep.key && !isCurrentStepGranted;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="إعداد أذونات الأذان الإجبارية"
      className="fixed inset-0 z-[9200] flex flex-col justify-between overflow-y-auto bg-[#000000] px-4 py-6 text-white"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-5">
        {/* Header & 6-Step Progress Bar */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A227]/60 bg-[#141006] px-3 py-1 text-[11px] font-extrabold text-[#FCE38A]">
              الخطوة {currentStep.order} من {WIZARD_STEPS.length}
            </span>
            <span className="text-[11px] font-bold text-zinc-400">
              إعداد الأذان لأول مرة
            </span>
          </div>

          <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
            {WIZARD_STEPS.map((st, idx) => {
              const stepDone =
                idx < stepIndex ||
                (st.key === 'backgroundActivity'
                  ? step6Requested && snapshot.backgroundActivity.granted
                  : snapshot[st.key]?.granted && idx <= stepIndex);
              const isCurrent = idx === stepIndex;
              return (
                <div
                  key={st.key}
                  className={`h-2 rounded-full transition-all ${
                    stepDone
                      ? 'bg-emerald-400'
                      : isCurrent
                        ? 'bg-[#C9A227]'
                        : 'bg-zinc-800'
                  }`}
                />
              );
            })}
          </div>

          <div className="space-y-1 pt-1 text-center">
            <h1 className="text-lg font-extrabold text-[#FCE38A]">
              تفعيل المؤذن الإلكتروني
            </h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              لتشغيل الأذان بالشاشة الكاملة وفي الخلفية بدقة، فعّل الأذونات
              الستة بالترتيب:
            </p>
          </div>
        </div>

        {/* Focused Single-Step Card */}
        <div className="space-y-4 rounded-3xl border-2 border-[#C9A227]/75 bg-[#0B0803] p-5 shadow-[0_0_40px_rgba(201,162,39,0.16)]">
          <div className="flex flex-col items-center gap-3 text-center">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl border-2 ${
                isCurrentStepGranted
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                  : isRejected
                    ? 'border-red-500 bg-red-500/15 text-red-300'
                    : 'border-[#C9A227] bg-[#C9A227]/15 text-[#FCE38A]'
              }`}
            >
              {isCurrentStepGranted ? (
                <CheckCircle2 className="h-8 w-8" />
              ) : (
                <StepIcon className="h-8 w-8" />
              )}
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold text-white">
                {currentStep.titleAr}
              </h2>
              <p className="text-xs leading-relaxed text-zinc-300">
                {currentStep.subtitleAr}
              </p>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold ${
                isCurrentStepGranted
                  ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
                  : isRejected
                    ? 'border-red-500/60 bg-red-950/60 text-red-200'
                    : 'border-[#C9A227]/50 bg-black text-[#FCE38A]'
              }`}
            >
              {isCurrentStepGranted
                ? 'تم التفعيل بنجاح ✓'
                : isRejected
                  ? 'الإذن مرفوض أو غير مفعل ❌'
                  : 'مطلوب التفعيل للمتابعة'}
            </div>
          </div>

          {isRejected && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-500/60 bg-red-950/50 p-3 text-xs leading-relaxed text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div>
                <p className="font-extrabold">لم يتم تفعيل «{currentStep.titleAr}»</p>
                <p className="mt-0.5 text-[11px] text-red-200/90">
                  {currentStep.key === 'location'
                    ? 'اضغط «اطلب تاني» للسماح بالـ GPS، أو تابع بموقع القاهرة الافتراضي دون توقف.'
                    : 'اضغط «اطلب تاني» واسمح بالإذن من نافذة النظام ليشتغل الأذان كاملًا.'}
                </p>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            {isCurrentStepGranted ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => advanceOrFinish(snapshot, stepIndex)}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-sm font-extrabold text-black shadow-lg active:scale-[0.98]"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>
                  {stepIndex >= WIZARD_STEPS.length - 1
                    ? 'إنهاء والدخول للتطبيق'
                    : 'مفعل ✓ — المتابعة للخطوة التالية'}
                </span>
              </button>
            ) : isRejected ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runCurrentStepRequest(true)}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-red-500 px-4 text-sm font-extrabold text-white shadow-lg active:scale-[0.98] disabled:opacity-60"
              >
                <RefreshCw className={`h-5 w-5 ${busy ? 'animate-spin' : ''}`} />
                <span>{busy ? 'جاري فتح الإذن...' : 'اطلب تاني'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runCurrentStepRequest(false)}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C9A227] px-4 text-sm font-extrabold text-black shadow-lg active:scale-[0.98] disabled:opacity-60"
              >
                <StepIcon className="h-5 w-5" />
                <span>{busy ? 'جاري الفتح...' : currentStep.buttonLabelAr}</span>
              </button>
            )}

            {/* Safe non-crashing GPS fallback or ROM-deadlock recovery ONLY after a retry */}
            {!isCurrentStepGranted &&
              ((currentStep.key === 'location' && isRejected) ||
                (isRejected && currentRetries >= 2)) && (
                <button
                  type="button"
                  onClick={() => {
                    awaitingReturnForKeyRef.current = null;
                    advanceOrFinish(snapshot, stepIndex);
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center rounded-2xl border border-zinc-700 bg-black/70 px-3 text-xs font-bold text-zinc-300 active:scale-[0.98]"
                >
                  {currentStep.key === 'location'
                    ? 'استخدام القاهرة افتراضيًا والمتابعة'
                    : 'متابعة للخطوة التالية وتفعيله لاحقًا'}
                </button>
              )}
          </div>
        </div>

        {/* Mini checklist showing all 6 permissions state at a glance */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-800 bg-[#080704] p-2.5">
          {WIZARD_STEPS.map((st, idx) => {
            const done =
              st.key === 'backgroundActivity'
                ? step6Requested && snapshot.backgroundActivity.granted
                : Boolean(snapshot[st.key]?.granted);
            const active = idx === stepIndex;
            return (
              <div
                key={st.key}
                className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                  active
                    ? 'border border-[#C9A227]/70 bg-[#1B1406] text-[#FCE38A]'
                    : done
                      ? 'bg-emerald-950/35 text-emerald-300'
                      : 'bg-black/40 text-zinc-400'
                }`}
              >
                <span className="truncate">{st.titleAr}</span>
                <span className="shrink-0">{done ? '✅' : active ? '⏳' : '•'}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
