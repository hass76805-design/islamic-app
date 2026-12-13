import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlarmClock,
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Layers,
  MapPin,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {
  AdhanSixPermissionKey,
  areFirstFourAdhanPermissionsGranted,
  isNativeCapacitorAndroid,
  isNativeCapacitorIos,
  openAdhanPermissionSystemPage,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from '../utils/permissions';

interface AdhanMilitaryLockScreenProps {
  snapshot: RealPermissionSnapshot;
  isRevoked?: boolean;
  onSaveLocation?: (loc: UserLocation) => void;
  onSnapshotUpdated: (snap: RealPermissionSnapshot) => void;
  onAllGranted: (snap: RealPermissionSnapshot) => void;
  onBack?: () => void;
}

interface PermissionCardSpec {
  key: AdhanSixPermissionKey;
  order: number;
  titleAr: string;
  descAr: string;
  intentHintAr: string;
  requiredForDoneButton: boolean;
  icon: React.ReactNode;
}

const SIX_PERMISSION_CARDS: PermissionCardSpec[] = [
  {
    key: 'notifications',
    order: 1,
    titleAr: '١. الإشعارات',
    descAr:
      'عشان يوصلك تنبيه الأذان وإقامة الصلاة وقيام الليل على شاشة القفل حتى لو التطبيق مقفول.',
    intentHintAr: 'صفحة إعدادات إشعارات التطبيق',
    requiredForDoneButton: true,
    icon: <BellRing className="h-5 w-5" />,
  },
  {
    key: 'exactAlarm',
    order: 2,
    titleAr: '٢. المنبه الدقيق (Exact Alarm)',
    descAr:
      'ده أهم إذن — من غيره الأذان وقيام الليل مش هيشتغلوا في ميعادهم بالثانية.',
    intentHintAr: 'المنبهات والتذكيرات الخاصة بالتطبيق',
    requiredForDoneButton: true,
    icon: <AlarmClock className="h-5 w-5" />,
  },
  {
    key: 'overlay',
    order: 3,
    titleAr: '٣. الظهور فوق التطبيقات (Display Over Other Apps)',
    descAr:
      'عشان الأذان يظهر فوق قفل الشاشة وفوق أي تطبيق بتستخدمه وقت الصلاة.',
    intentHintAr: 'الظهور فوق التطبيقات لهذا التطبيق',
    requiredForDoneButton: true,
    icon: <Layers className="h-5 w-5" />,
  },
  {
    key: 'battery',
    order: 4,
    titleAr: '٤. تجاهل تحسين البطارية (Battery Optimization)',
    descAr:
      'عشان الموبايل ميقتلش الأذان في الخلفية ويفضل شغال حتى لو البطارية في وضع التوفير.',
    intentHintAr: 'استثناء التطبيق من تحسين البطارية',
    requiredForDoneButton: true,
    icon: <BatteryCharging className="h-5 w-5" />,
  },
  {
    key: 'backgroundActivity',
    order: 5,
    titleAr: '٥. التشغيل في الخلفية والتشغيل التلقائي',
    descAr:
      'للسماح للتطبيق بالعمل في الخلفية وإعادة جدولة الأذان تلقائيًا — افتح البطارية/التشغيل التلقائي من صفحة التطبيق.',
    intentHintAr: 'صفحة معلومات التطبيق في الإعدادات',
    requiredForDoneButton: false,
    icon: <Cpu className="h-5 w-5" />,
  },
  {
    key: 'location',
    order: 6,
    titleAr: '٦. الموقع',
    descAr:
      'لتحديد مدينتك بدقة وحساب مواقيت الصلاة واتجاه القبلة محليًا بدون إنترنت.',
    intentHintAr: 'إذن الموقع داخل التطبيق أو صفحة التطبيق',
    requiredForDoneButton: false,
    icon: <MapPin className="h-5 w-5" />,
  },
];

export const AdhanMilitaryLockScreen: React.FC<AdhanMilitaryLockScreenProps> = ({
  snapshot,
  isRevoked = false,
  onSaveLocation,
  onSnapshotUpdated,
  onAllGranted,
  onBack,
}) => {
  const isAndroid = isNativeCapacitorAndroid();
  const isIos = isNativeCapacitorIos();

  const [attemptedKeys, setAttemptedKeys] = useState<
    Partial<Record<AdhanSixPermissionKey, boolean>>
  >({});
  const [busyKey, setBusyKey] = useState<AdhanSixPermissionKey | null>(null);
  const [checkingNow, setCheckingNow] = useState(false);
  const actionLockRef = useRef(false);

  const firstFourGranted = useMemo(
    () => areFirstFourAdhanPermissionsGranted(snapshot),
    [snapshot],
  );

  const grantedCount = useMemo(
    () => SIX_PERMISSION_CARDS.filter((c) => Boolean(snapshot[c.key]?.granted)).length,
    [snapshot],
  );

  const firstFourCount = useMemo(() => {
    const first4Keys: AdhanSixPermissionKey[] = isAndroid
      ? ['notifications', 'exactAlarm', 'overlay', 'battery']
      : isIos
        ? ['notifications', 'backgroundActivity']
        : ['notifications'];
    return first4Keys.filter((k) => Boolean(snapshot[k]?.granted)).length;
  }, [isAndroid, isIos, snapshot]);

  const firstFourTotal = isAndroid ? 4 : isIos ? 2 : 1;

  const handleSaveGpsCoords = useCallback(
    ({latitude, longitude}: {latitude: number; longitude: number}) => {
      if (!onSaveLocation) return;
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

  const refreshFromSystem = useCallback(async () => {
    setCheckingNow(true);
    try {
      const fresh = await readRealPermissionsSnapshot();
      onSnapshotUpdated(fresh);
    } finally {
      setCheckingNow(false);
    }
  }, [onSnapshotUpdated]);

  // Live OS re-verification on resume, appStateChange, window focus, visibilitychange
  useEffect(() => {
    const onSystemChange = () => {
      void refreshFromSystem();
    };
    const unsub = subscribePermissionChanges(onSystemChange);
    return () => {
      unsub();
    };
  }, [refreshFromSystem]);

  const handleActivateSingle = async (key: AdhanSixPermissionKey) => {
    if (actionLockRef.current) return;
    setSessionAudioUnlocked(true);
    setAttemptedKeys((prev) => ({...prev, [key]: true}));
    setBusyKey(key);
    actionLockRef.current = true;
    try {
      const after = await openAdhanPermissionSystemPage(
        key,
        handleSaveGpsCoords,
      );
      onSnapshotUpdated(after);
    } finally {
      actionLockRef.current = false;
      setBusyKey(null);
    }
  };

  return (
    <div
      dir="rtl"
      role="region"
      aria-labelledby="enable-adhan-right-title"
      className="mx-auto w-full max-w-3xl space-y-4 pb-8"
    >
      {/* Header Banner */}
      <section className="rounded-3xl border-2 border-[#C9A227]/65 bg-[#081510] p-4 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="mb-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#C9A227]/45 bg-black/50 px-3 text-xs font-extrabold text-[#FCE38A] active:scale-95"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>العودة للتطبيق</span>
              </button>
            )}
            <h1
              id="enable-adhan-right-title"
              className="text-2xl font-black text-[#F6D365]"
            >
              فعّل الأذان صح
            </h1>
            <p className="text-xs font-semibold leading-relaxed text-[#E6DFC8]">
              {isRevoked
                ? 'أحد أذونات الأذان توقف من إعدادات النظام — فعّل الأذونات المطلوبة هنا عشان الأذان وقيام الليل يشتغلوا بثبات.'
                : 'فعّل كل إذن من صفحته الرسمية في النظام. التطبيق يظل شغالاً دون توقف، وعند اكتمال أول 4 أذونات سيظهر زر «تم - ادخل التطبيق».'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void refreshFromSystem()}
            disabled={checkingNow}
            className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-[#C9A227]/50 bg-black/55 px-3 text-xs font-extrabold text-[#F6D365] active:scale-95"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 shrink-0 ${checkingNow ? 'animate-spin' : ''}`}
            />
            <span>فحص الآن</span>
          </button>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#FCE38A]">
            <span>
              الأساسية المفعلة: {firstFourCount} / {firstFourTotal}
            </span>
            <span>
              إجمالي الأذونات: {grantedCount} / {SIX_PERMISSION_CARDS.length}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/75">
            <div
              className="h-full rounded-full bg-gradient-to-l from-emerald-400 via-[#F6D365] to-[#C9A227] transition-all duration-300"
              style={{
                width: `${Math.round((grantedCount / SIX_PERMISSION_CARDS.length) * 100)}%`,
              }}
            />
          </div>
        </div>

        {!isAndroid && !isIos && (
          <p className="mt-3 rounded-2xl border border-amber-500/45 bg-amber-950/35 px-3 py-2 text-[11px] font-semibold leading-relaxed text-amber-200">
            أنت الآن في معاينة المتصفح: أذونات المنبه الدقيق والظهور فوق التطبيقات والبطارية والخلفية الخاصة بأندرويد تعمل داخل ملف الـ APK الحقيقي على الموبايل.
          </p>
        )}
      </section>

      {/* 6 Separate Permission Cards */}
      <div className="space-y-3">
        {SIX_PERMISSION_CARDS.map((card) => {
          const entry = snapshot[card.key];
          const isGranted = Boolean(entry?.granted);
          const isUnsupportedExactAlarm =
            card.key === 'exactAlarm' && Boolean(entry?.unsupportedOnDevice);
          const androidOnlyCard =
            card.key === 'exactAlarm' ||
            card.key === 'overlay' ||
            card.key === 'battery' ||
            card.key === 'backgroundActivity';
          const isUnavailableInBrowser = !isAndroid && !isIos && androidOnlyCard;
          const wasAttemptedAndStillOff =
            Boolean(attemptedKeys[card.key]) && !isGranted && !isUnavailableInBrowser;
          const isBusy = busyKey === card.key;

          return (
            <article
              key={card.key}
              className={`rounded-2xl border-2 p-4 text-white transition-colors ${
                isGranted
                  ? 'border-emerald-500/65 bg-[#071B13]'
                  : wasAttemptedAndStillOff
                    ? 'border-red-500/75 bg-[#1B0909]'
                    : 'border-[#C9A227]/45 bg-[#091510]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      isGranted
                        ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
                        : wasAttemptedAndStillOff
                          ? 'border-red-500/50 bg-red-950/60 text-red-300'
                          : 'border-[#C9A227]/50 bg-[#11251D] text-[#F6D365]'
                    }`}
                  >
                    {card.icon}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-black text-white">
                      {card.titleAr}
                    </h2>
                    <p className="text-[11px] font-semibold text-zinc-400">
                      {card.intentHintAr}
                    </p>
                  </div>
                </div>

                {/* Live OS Status */}
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-black ${
                    isGranted
                      ? 'bg-emerald-950/80 text-emerald-300'
                      : isUnavailableInBrowser
                        ? 'bg-zinc-900 text-zinc-400'
                        : 'bg-red-950/80 text-red-300'
                  }`}
                >
                  {isGranted ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>متفعل ✅</span>
                    </>
                  ) : isUnavailableInBrowser ? (
                    <span>Android APK</span>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>مش متفعل ❌</span>
                    </>
                  )}
                </span>
              </div>

              <p className="mt-2.5 text-xs font-medium leading-relaxed text-zinc-200">
                {card.descAr}
              </p>

              {isUnsupportedExactAlarm && !isGranted && (
                <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-500/60 bg-amber-950/45 px-3 py-2 text-xs font-bold leading-relaxed text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    هذا الجهاز لا يدعم شاشة المنبه الدقيق المباشرة — عند الضغط على «فعّل الآن» سيتم فتح صفحة التطبيق في الإعدادات لتفعيل المنبهات والتذكيرات من هناك.
                  </span>
                </div>
              )}

              {wasAttemptedAndStillOff && (
                <div
                  role="alert"
                  className="mt-2.5 flex items-center gap-2 rounded-xl border border-red-500/65 bg-red-950/60 px-3 py-2 text-xs font-black text-red-200"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                  <span>لسه مقفول - دوس تاني</span>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                <span className="text-[11px] font-bold text-zinc-400">
                  {card.requiredForDoneButton ? 'إذن أساسي للأذان' : 'إذن إضافي موصى به'}
                </span>

                <button
                  type="button"
                  onClick={() => void handleActivateSingle(card.key)}
                  disabled={isBusy || isUnavailableInBrowser}
                  className={`inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-black transition active:scale-[0.97] disabled:opacity-50 ${
                    isGranted
                      ? 'border border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                      : wasAttemptedAndStillOff
                        ? 'bg-red-500 text-white'
                        : 'bg-[#C9A227] text-black'
                  }`}
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isBusy
                      ? 'جاري الفتح...'
                      : wasAttemptedAndStillOff
                        ? 'لسه مقفول - دوس تاني'
                        : 'فعّل الآن'}
                  </span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Bottom "تم - ادخل التطبيق" button: ONLY shown when first 4 permissions are all granted */}
      {firstFourGranted && (
        <div className="sticky bottom-3 z-20 pt-2">
          <button
            type="button"
            onClick={() => onAllGranted(snapshot)}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 via-[#F6D365] to-[#C9A227] px-6 text-base font-black text-black shadow-[0_0_28px_rgba(201,162,39,0.4)] transition active:scale-[0.98]"
          >
            <CheckCircle2 className="h-5 w-5 text-black" />
            <span>تم - ادخل التطبيق</span>
          </button>
        </div>
      )}
    </div>
  );
};
