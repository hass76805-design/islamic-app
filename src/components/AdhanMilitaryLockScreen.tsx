import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlarmClock,
  AlertTriangle,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Lock,
  MapPin,
  Power,
  RefreshCw,
} from 'lucide-react';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {
  AdhanSixPermissionKey,
  areMilitaryAdhanPermissionsGranted,
  getMilitaryRequiredKeys,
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
  isRevoked: boolean;
  onSaveLocation: (loc: UserLocation) => void;
  onSnapshotUpdated: (snap: RealPermissionSnapshot) => void;
  onAllGranted: (snap: RealPermissionSnapshot) => void;
}

interface PermissionCardSpec {
  key: AdhanSixPermissionKey;
  order: number;
  titleAr: string;
  techCode: string;
  whatIsItAr: string;
  whyNeededAr: string;
  whatItDoesAr: string;
  settingsDestinationAr: string;
  icon: React.ReactNode;
}

const SIX_PERMISSION_CARDS: PermissionCardSpec[] = [
  {
    key: 'notifications',
    order: 1,
    titleAr: '١. إذن الإشعارات',
    techCode: 'POST_NOTIFICATIONS',
    whatIsItAr: 'تصريح من نظام الهاتف بعرض إشعارات الأذان وتنبيهات الصلاة في الشاشة الرئيسية وشاشة القفل.',
    whyNeededAr: 'بدونه يمنع النظام ظهور تنبيه الأذان أو تشغيل صوته عند إغلاق التطبيق.',
    whatItDoesAr: 'يفتح لك صفحة إشعارات التطبيق في النظام لتفعيل التنبيهات والأصوات فوراً.',
    settingsDestinationAr: 'Settings > Apps > Notifications',
    icon: <BellRing className="h-5 w-5" />,
  },
  {
    key: 'location',
    order: 2,
    titleAr: '٢. الموقع الدقيق',
    techCode: 'ACCESS_FINE_LOCATION',
    whatIsItAr: 'تصريح الوصول لإحداثيات GPS الدقيقة لموقعك (مثل بني سويف) بدقة عالية.',
    whyNeededAr: 'لحساب مواقيت الفجر والظهر والعصر والمغرب والعشاء وقيام الليل بدقة تامة بدون إنترنت.',
    whatItDoesAr: 'يحفظ إحداثياتك محلياً ويفتح إعدادات الموقع الدقيقة إذا احتاج التعديل.',
    settingsDestinationAr: 'Settings > Location > Precise',
    icon: <MapPin className="h-5 w-5" />,
  },
  {
    key: 'exactAlarm',
    order: 3,
    titleAr: '٣. المنبه الدقيق',
    techCode: 'SCHEDULE_EXACT_ALARM',
    whatIsItAr: 'تصريح نظامي بجدولة منبهات دقيقة بالثانية عبر AlarmManager دون تأجيل من النظام.',
    whyNeededAr: 'حتى ينطلق الأذان في نفس ثانية دخول الوقت بالضبط ولا يتأخر بسبب توفير الطاقة.',
    whatItDoesAr: 'يفتح صفحة التنبيهات والتذكيرات (Alarms & reminders) لتفعيل المنبه الدقيق.',
    settingsDestinationAr: 'Settings > Alarms & reminders',
    icon: <AlarmClock className="h-5 w-5" />,
  },
  {
    key: 'backgroundActivity',
    order: 4,
    titleAr: '٤. التشغيل في الخلفية',
    techCode: 'FOREGROUND_SERVICE',
    whatIsItAr: 'السماح للتطبيق بتشغيل خدمة المؤذن في الخلفية دون تقييد من مدير المهام.',
    whyNeededAr: 'ليستمر تشغيل صوت الأذان كاملاً وإدارة المنبهات حتى لو أغلقت الشاشة أو التطبيق.',
    whatItDoesAr: 'يتأكد من عدم تقييد نشاط الخلفية ويفتح إعدادات السماح بالعمل في الخلفية.',
    settingsDestinationAr: 'Settings > App battery usage > Background',
    icon: <Cpu className="h-5 w-5" />,
  },
  {
    key: 'bootCompleted',
    order: 5,
    titleAr: '٥. التشغيل بعد إعادة التشغيل',
    techCode: 'RECEIVE_BOOT_COMPLETED',
    whatIsItAr: 'تصريح إعادة تشغيل مستقبِل المواعيد (Boot Receiver) فور إقلاع الهاتف بعد إغلاقه.',
    whyNeededAr: 'لأن أنظمة الهواتف تمسح المنبهات عند إعادة التشغيل، فيعيد المؤذن جدولتها فوراً.',
    whatItDoesAr: 'يفعل التشغيل التلقائي ويفتح إعدادات التشغيل التلقائي / تفاصيل التطبيق.',
    settingsDestinationAr: 'Settings > Autostart / App info',
    icon: <Power className="h-5 w-5" />,
  },
  {
    key: 'battery',
    order: 6,
    titleAr: '٦. تجاهل تحسين البطارية',
    techCode: 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    whatIsItAr: 'استثناء التطبيق من وضع توفير البطارية ووضع Doze الذي يجمد التطبيقات.',
    whyNeededAr: 'عشان الأذان يرن في وقته حتى لو البطارية هتخلص أو الموبايل مقفول لساعات طويلة.',
    whatItDoesAr: 'يفتح قائمة تحسين البطارية لتختار «غير مقيد / لا تقم بالتحسين».',
    settingsDestinationAr: 'Settings > Battery optimization > Unrestricted',
    icon: <BatteryCharging className="h-5 w-5" />,
  },
];

export const AdhanMilitaryLockScreen: React.FC<AdhanMilitaryLockScreenProps> = ({
  snapshot,
  isRevoked,
  onSaveLocation,
  onSnapshotUpdated,
  onAllGranted,
}) => {
  const isAndroid = isNativeCapacitorAndroid();
  const isIos = isNativeCapacitorIos();

  const [attemptedKeys, setAttemptedKeys] = useState<
    Partial<Record<AdhanSixPermissionKey, boolean>>
  >({});
  const [busyKey, setBusyKey] = useState<AdhanSixPermissionKey | null>(null);
  const [sequentialActive, setSequentialActive] = useState(false);
  const [sequentialMessage, setSequentialMessage] = useState<string | null>(null);
  const [checkingNow, setCheckingNow] = useState(false);

  const sequentialActiveRef = useRef(false);
  const sequentialCurrentKeyRef = useRef<AdhanSixPermissionKey | null>(null);
  const actionLockRef = useRef(false);

  const requiredKeys = useMemo(() => getMilitaryRequiredKeys(), []);

  const requiredGrantedCount = useMemo(
    () => requiredKeys.filter((k) => Boolean(snapshot[k]?.granted)).length,
    [requiredKeys, snapshot],
  );
  const requiredTotalCount = requiredKeys.length;
  const progressPct =
    requiredTotalCount > 0
      ? Math.round((requiredGrantedCount / requiredTotalCount) * 100)
      : 0;

  const handleSaveGpsCoords = useCallback(
    ({latitude, longitude}: {latitude: number; longitude: number}) => {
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

  const finishIfUnlocked = useCallback(
    (snap: RealPermissionSnapshot): boolean => {
      if (!areMilitaryAdhanPermissionsGranted(snap)) return false;
      sequentialActiveRef.current = false;
      sequentialCurrentKeyRef.current = null;
      setSequentialActive(false);
      setSequentialMessage(null);
      setBusyKey(null);
      onAllGranted(snap);
      return true;
    },
    [onAllGranted],
  );

  const refreshAndEvaluate = useCallback(
    async (triggerNextIfSequential: boolean) => {
      setCheckingNow(true);
      try {
        const fresh = await readRealPermissionsSnapshot();
        onSnapshotUpdated(fresh);

        if (finishIfUnlocked(fresh)) return;

        if (sequentialActiveRef.current) {
          const prevKey = sequentialCurrentKeyRef.current;
          if (prevKey && !fresh[prevKey]?.granted) {
            // User returned without granting this permission — stop auto-opening and show red warning
            sequentialActiveRef.current = false;
            sequentialCurrentKeyRef.current = null;
            setSequentialActive(false);
            setBusyKey(null);
            setSequentialMessage(
              'لسه الإذن مقفول من إعدادات النظام — اضغط «فعل الآن» على البطاقة الحمراء وأكمل التفعيل.',
            );
            return;
          }

          if (triggerNextIfSequential && !actionLockRef.current) {
            const nextKey = requiredKeys.find((k) => !fresh[k]?.granted) || null;
            if (nextKey) {
              sequentialCurrentKeyRef.current = nextKey;
              setBusyKey(nextKey);
              setAttemptedKeys((prev) => ({...prev, [nextKey]: true}));
              setSequentialMessage(
                `جاري فتح الخطوة التالية من أذونات النظام...`,
              );
              actionLockRef.current = true;
              try {
                const after = await openAdhanPermissionSystemPage(
                  nextKey,
                  handleSaveGpsCoords,
                );
                onSnapshotUpdated(after);
                if (finishIfUnlocked(after)) return;
                if (!after[nextKey]?.granted) {
                  sequentialActiveRef.current = false;
                  sequentialCurrentKeyRef.current = null;
                  setSequentialActive(false);
                  setBusyKey(null);
                  setSequentialMessage(
                    'لسه مقفول - فعلته ولا لأ؟ افتح الإذن من إعدادات النظام ثم ارجع للتطبيق.',
                  );
                }
              } finally {
                actionLockRef.current = false;
              }
            }
          }
        }
      } finally {
        setCheckingNow(false);
      }
    },
    [
      finishIfUnlocked,
      handleSaveGpsCoords,
      onSaveLocation,
      onSnapshotUpdated,
      requiredKeys,
    ],
  );

  // Live OS re-verification on resume, appStateChange, window focus, visibilitychange
  useEffect(() => {
    const onSystemChange = () => {
      void refreshAndEvaluate(true);
    };
    const unsub = subscribePermissionChanges(onSystemChange);
    return () => {
      unsub();
    };
  }, [refreshAndEvaluate]);

  const handleActivateSingle = async (key: AdhanSixPermissionKey) => {
    if (actionLockRef.current) return;
    setSessionAudioUnlocked(true);
    sequentialActiveRef.current = false;
    sequentialCurrentKeyRef.current = null;
    setSequentialActive(false);
    setSequentialMessage(null);

    setAttemptedKeys((prev) => ({...prev, [key]: true}));
    setBusyKey(key);
    actionLockRef.current = true;
    try {
      const after = await openAdhanPermissionSystemPage(
        key,
        handleSaveGpsCoords,
      );
      onSnapshotUpdated(after);
      finishIfUnlocked(after);
    } finally {
      actionLockRef.current = false;
      setBusyKey(null);
    }
  };

  const handleActivateAllSequential = async () => {
    if (actionLockRef.current) return;
    setSessionAudioUnlocked(true);

    const currentSnap = await readRealPermissionsSnapshot();
    onSnapshotUpdated(currentSnap);
    if (finishIfUnlocked(currentSnap)) return;

    const firstMissing = requiredKeys.find((k) => !currentSnap[k]?.granted);
    if (!firstMissing) return;

    sequentialActiveRef.current = true;
    sequentialCurrentKeyRef.current = firstMissing;
    setSequentialActive(true);
    setBusyKey(firstMissing);
    setAttemptedKeys((prev) => ({...prev, [firstMissing]: true}));
    setSequentialMessage(
      'جاري المرور على الأذونات المطلوبة بالترتيب — فعّل كل إذن من النظام ثم ارجع هنا.',
    );

    actionLockRef.current = true;
    try {
      const after = await openAdhanPermissionSystemPage(
        firstMissing,
        handleSaveGpsCoords,
      );
      onSnapshotUpdated(after);
      if (finishIfUnlocked(after)) return;

      if (!after[firstMissing]?.granted) {
        sequentialActiveRef.current = false;
        sequentialCurrentKeyRef.current = null;
        setSequentialActive(false);
        setSequentialMessage(
          'لسه مقفول - فعلته ولا لأ؟ تأكد من تفعيل الإذن داخل إعدادات النظام.',
        );
      } else {
        // Proceed immediately to the next missing permission
        const nextMissing = requiredKeys.find((k) => !after[k]?.granted);
        if (nextMissing) {
          sequentialCurrentKeyRef.current = nextMissing;
          setBusyKey(nextMissing);
          setAttemptedKeys((prev) => ({...prev, [nextMissing]: true}));
          const afterNext = await openAdhanPermissionSystemPage(
            nextMissing,
            handleSaveGpsCoords,
          );
          onSnapshotUpdated(afterNext);
          if (finishIfUnlocked(afterNext)) return;
          if (!afterNext[nextMissing]?.granted) {
            sequentialActiveRef.current = false;
            sequentialCurrentKeyRef.current = null;
            setSequentialActive(false);
            setSequentialMessage(
              'لسه مقفول - فعلته ولا لأ؟ فعّل هذا الإذن ثم اضغط متابعة.',
            );
          }
        }
      }
    } finally {
      actionLockRef.current = false;
      setBusyKey(null);
    }
  };

  const isAndroidOnlyCardOnNonAndroid = (key: AdhanSixPermissionKey): boolean => {
    if (isAndroid) return false;
    if (isIos) {
      return (
        key === 'exactAlarm' || key === 'battery' || key === 'bootCompleted'
      );
    }
    return (
      key === 'exactAlarm' ||
      key === 'backgroundActivity' ||
      key === 'battery' ||
      key === 'bootCompleted'
    );
  };

  return (
    <div
      dir="rtl"
      role="region"
      aria-labelledby="adhan-permissions-gate-title"
      className="mx-auto w-full max-w-5xl space-y-4 pb-6"
    >
      {/* Mandatory Gate Notice Banner */}
      <section className="rounded-3xl border border-[#C9A227]/55 bg-[#081510] p-5 text-white shadow-lg">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#F6D365]">
              <Lock className="h-4 w-4 shrink-0" />
              <span>بوابة الأذونات النظامية الحقيقية</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {requiredGrantedCount} / {requiredTotalCount} مفعل
              </span>
            </div>

            <h1
              id="adhan-permissions-gate-title"
              className="text-xl font-black leading-snug text-[#F6D365] sm:text-2xl"
              style={{textWrap: 'balance'}}
            >
              لازم تفعل كل الاذونات الاول - عشان الاذان يشتغل
            </h1>

            <p className="max-w-2xl text-sm font-semibold leading-relaxed text-[#E6DFC8]">
              {isRevoked
                ? 'تم إيقاف أحد الأذونات من إعدادات الهاتف، لذا تم قفل مواعيد الصلاة والأصوات لحين إعادة تفعيله فعلياً من النظام.'
                : 'مواعيد الصلاة والأصوات محجوبة مؤقتاً حتى تمنح التطبيق جميع الأذونات الحقيقية من إعدادات النظام ليعمل الأذان في وقته حتى والموبايل مقفول.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col">
            <button
              type="button"
              onClick={() => void handleActivateAllSequential()}
              disabled={sequentialActive || busyKey !== null}
              className="flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-5 py-3 text-sm font-black text-black shadow-md transition active:scale-[0.98] disabled:opacity-65"
            >
              <BellRing className="h-4 w-4 shrink-0" />
              <span>
                {sequentialActive
                  ? 'جاري تفعيل الأذونات...'
                  : requiredGrantedCount > 0
                    ? 'متابعة تفعيل كل الاذونات'
                    : 'فعل كل الاذونات'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void refreshAndEvaluate(false)}
              disabled={checkingNow}
              className="flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-[#C9A227]/45 bg-black/55 px-4 py-2 text-xs font-extrabold text-[#F6D365] transition hover:border-[#F6D365] active:scale-[0.98]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${checkingNow ? 'animate-spin' : ''}`}
              />
              <span>إعادة الفحص من النظام الآن</span>
            </button>
          </div>
        </div>

        {/* Clean Progress Bar */}
        <div className="mt-4 space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/70">
            <div
              className="h-full rounded-full bg-gradient-to-l from-emerald-400 via-[#F6D365] to-[#C9A227] transition-all duration-300"
              style={{width: `${progressPct}%`}}
            />
          </div>
          {sequentialMessage && (
            <p className="text-xs font-bold text-[#FCE38A]">{sequentialMessage}</p>
          )}
          {!isAndroid && !isIos && (
            <p className="rounded-xl border border-amber-500/45 bg-amber-950/35 px-3 py-2 text-xs font-semibold leading-relaxed text-amber-200">
              معاينة الويب (المتصفح): المتصفح يتحقق من الإشعارات والموقع فقط، أما أذونات نظام أندرويد الحقيقية (المنبه الدقيق، الخلفية، التشغيل التلقائي، وتجاهل البطارية) فلا تتفعل إلا داخل ملف الـ APK على الهاتف.
            </p>
          )}
        </div>
      </section>

      {/* 6 Individual Real OS Permission Cards */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {SIX_PERMISSION_CARDS.map((card) => {
          const entry = snapshot[card.key];
          const isGranted = Boolean(entry?.granted);
          const isNonAndroidOnly = isAndroidOnlyCardOnNonAndroid(card.key);
          const wasAttemptedAndStillLocked =
            Boolean(attemptedKeys[card.key]) && !isGranted && !isNonAndroidOnly;
          const isDeniedByOs = entry?.status === 'denied' && !isGranted;
          const isBusy = busyKey === card.key;

          return (
            <article
              key={card.key}
              className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors ${
                isGranted
                  ? 'border-emerald-500/55 bg-[#071B13] text-white'
                  : wasAttemptedAndStillLocked || isDeniedByOs
                    ? 'border-red-500/70 bg-[#1B0909] text-white'
                    : isNonAndroidOnly
                      ? 'border-zinc-700/70 bg-[#0D1110] text-zinc-200'
                      : 'border-[#C9A227]/40 bg-[#08120E] text-white'
              }`}
            >
              <div className="space-y-3">
                {/* Header Row: Name + Real OS Status */}
                <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        isGranted
                          ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-400'
                          : wasAttemptedAndStillLocked || isDeniedByOs
                            ? 'border-red-500/50 bg-red-950/60 text-red-400'
                            : 'border-[#C9A227]/45 bg-[#11221B] text-[#F6D365]'
                      }`}
                    >
                      {card.icon}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-black text-white">
                        {card.titleAr}
                      </h2>
                      <p className="truncate font-mono text-[11px] text-zinc-400">
                        {card.techCode}
                      </p>
                    </div>
                  </div>

                  {/* Explicit Text + Icon Status (Never Hue-Only, Never Static Pill Capsule) */}
                  <div className="shrink-0 text-left">
                    {isGranted ? (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-400">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>مفعل ✓</span>
                      </span>
                    ) : isNonAndroidOnly ? (
                      <span className="text-xs font-bold text-zinc-400">
                        {isIos ? 'مُدار عبر iOS' : 'نظام Android فقط'}
                      </span>
                    ) : wasAttemptedAndStillLocked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-black text-red-400">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>لسه مقفول</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>غير مفعل</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Clear 3-part explanation: What is it / Why needed / What it will do */}
                <dl className="space-y-2 text-xs leading-relaxed text-zinc-200">
                  <div>
                    <dt className="inline font-black text-[#F6D365]">هو إيه؟ </dt>
                    <dd className="inline">{card.whatIsItAr}</dd>
                  </div>
                  <div>
                    <dt className="inline font-black text-[#F6D365]">ليه محتاجه؟ </dt>
                    <dd className="inline">{card.whyNeededAr}</dd>
                  </div>
                  <div>
                    <dt className="inline font-black text-[#F6D365]">هيعمل إيه؟ </dt>
                    <dd className="inline">{card.whatItDoesAr}</dd>
                  </div>
                </dl>

                {/* Red return-check failure message when user came back without enabling */}
                {wasAttemptedAndStillLocked && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-red-500/60 bg-red-950/60 px-3 py-2 text-xs font-black text-red-200"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                    <span>لسه مقفول - فعلته ولا لأ؟ افتح صفحة النظام وفعّله ثم ارجع هنا.</span>
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="truncate font-mono text-[11px] text-zinc-400">
                  {card.settingsDestinationAr}
                </span>

                {!isNonAndroidOnly && (
                  <button
                    type="button"
                    onClick={() => void handleActivateSingle(card.key)}
                    disabled={isBusy}
                    className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition active:scale-[0.98] disabled:opacity-60 ${
                      isGranted
                        ? 'border border-emerald-500/45 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
                        : wasAttemptedAndStillLocked
                          ? 'bg-red-500 text-white hover:bg-red-400'
                          : 'bg-[#C9A227] text-black hover:bg-[#F6D365]'
                    }`}
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isBusy
                        ? 'جاري الفتح...'
                        : isGranted
                          ? 'فحص / إعدادات'
                          : 'فعل الآن'}
                    </span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Bottom Proceed to Home Button (Locked/Disabled until ALL required permissions are granted) */}
      <div className="sticky bottom-3 z-20 pt-3">
        <button
          type="button"
          disabled={!areMilitaryAdhanPermissionsGranted(snapshot)}
          onClick={() => onAllGranted(snapshot)}
          className={`flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-sm font-black shadow-2xl transition active:scale-[0.98] ${
            areMilitaryAdhanPermissionsGranted(snapshot)
              ? 'bg-gradient-to-l from-emerald-400 via-[#F6D365] to-[#C9A227] text-black shadow-[0_0_30px_rgba(201,162,39,0.4)]'
              : 'border border-zinc-700 bg-zinc-900/90 text-zinc-400 cursor-not-allowed opacity-80'
          }`}
        >
          {areMilitaryAdhanPermissionsGranted(snapshot) ? (
            <>
              <CheckCircle2 className="h-5 w-5 text-black" />
              <span>متابعة للرئيسية — تم تفعيل جميع الأذونات ✓</span>
            </>
          ) : (
            <>
              <Lock className="h-5 w-5 text-amber-400" />
              <span>متابعة للرئيسية (مقفول حتى تفعيل جميع الأذونات أعلاه)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
