import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlarmClock,
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  BellOff,
  BellRing,
  CheckCircle2,
  Layers,
  MapPin,
  Save,
  Settings,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  isNativeCapacitorAndroid,
  launchAndroidSettingIntent,
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeOrBrowserSettings,
  openNativeOverlaySettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  RealPermissionStatus,
  requestRealDoNotDisturbPermission,
  requestRealLocationPermission,
  requestRealNotificationPermission,
  subscribePermissionChanges,
} from '../utils/permissions';

export interface PermissionsViewProps {
  onBack?: () => void;
  onRequestGps?: () => void;
  onActivateAdhanEngine?: () => Promise<void> | void;
  noticeMessage?: string | null;
}

function getStatusBadgeInfo(
  status: RealPermissionStatus,
  isAndroidOnly: boolean,
): {text: string; cls: string; btnLabel: string} {
  if (status === 'granted') {
    return {
      text: 'مفعل ✓',
      cls: 'text-emerald-700',
      btnLabel: 'مفعل ✓',
    };
  }
  if (status === 'denied') {
    return {
      text: 'مرفوض - من الإعدادات',
      cls: 'text-amber-700',
      btnLabel: 'الإعدادات',
    };
  }
  if (status === 'unsupported' && isAndroidOnly) {
    return {
      text: 'تلقائي هنا (لـ APK)',
      cls: 'text-sky-700',
      btnLabel: 'تفاصيل',
    };
  }
  return {
    text: 'اختياري - اضغط للتفعيل',
    cls: 'text-amber-700',
    btnLabel: 'فعّل',
  };
}

export const PermissionsView: React.FC<PermissionsViewProps> = ({
  onBack,
  onRequestGps,
  onActivateAdhanEngine,
  noticeMessage,
}) => {
  const [snap, setSnap] = useState<RealPermissionSnapshot>(
    INITIAL_REAL_PERMISSION_SNAPSHOT,
  );
  const [showBatteryDialog, setShowBatteryDialog] = useState<boolean>(false);
  const [unlockedMuezzin, setUnlockedMuezzin] = useState<boolean>(false);
  const [hintToast, setHintToast] = useState<string | null>(null);

  const [selectedVoice, setSelectedVoice] = useState<'makkah' | 'madinah' | 'egyptian'>(() => {
    if (typeof window !== 'undefined') {
      const v = localStorage.getItem('alzahabi_muezzin_voice');
      if (v === 'madinah' || v === 'egyptian') return v;
    }
    return 'makkah';
  });

  const [preMinutes, setPreMinutes] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const m = Number(localStorage.getItem('alzahabi_muezzin_pre_mins'));
      if (m === 5 || m === 10 || m === 15) return m;
    }
    return 10;
  });

  const [playingPreview, setPlayingPreview] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimerRef = useRef<number | null>(null);

  const triggerHaptic = () => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(35);
      }
    } catch {
      // ignore
    }
  };

  const checkPerms = useCallback(async () => {
    try {
      const next = await readRealPermissionsSnapshot();
      setSnap(next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void checkPerms();
    const unsub = subscribePermissionChanges(() => {
      void checkPerms();
    });

    return () => {
      unsub();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      if (previewTimerRef.current) {
        window.clearTimeout(previewTimerRef.current);
      }
    };
  }, [checkPerms]);

  useEffect(() => {
    if (!hintToast) return;
    const t = window.setTimeout(() => setHintToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [hintToast]);

  const handleActivatePermission = async (
    type: 'location' | 'notif' | 'bg' | 'exactAlarm' | 'overlay' | 'dnd',
  ) => {
    triggerHaptic();

    if (type === 'location') {
      onRequestGps?.();
      const locRes = await requestRealLocationPermission();
      if (locRes === 'denied') {
        setHintToast('يمكنك السماح بالموقع من إعدادات الجهاز أو المتابعة لاختيار مدينتك يدوياً');
        if (isNativeCapacitorAndroid()) {
          void launchAndroidSettingIntent('android.settings.LOCATION_SOURCE_SETTINGS');
        } else {
          void openNativeOrBrowserSettings();
        }
      }
    } else if (type === 'notif') {
      const notifRes = await requestRealNotificationPermission();
      if (notifRes === 'granted') {
        if (onActivateAdhanEngine) await onActivateAdhanEngine();
      } else if (notifRes === 'denied') {
        setHintToast('افتح إعدادات الجهاز لتفعيل الإشعارات، ويمكنك المتابعة الآن بدون انتظار');
        if (isNativeCapacitorAndroid()) {
          void launchAndroidSettingIntent(
            'android.settings.APP_NOTIFICATION_SETTINGS',
            'package:com.alzahabi.adhan.app',
          );
        } else {
          void openNativeOrBrowserSettings();
        }
      }
    } else if (type === 'bg') {
      if (!isNativeCapacitorAndroid()) {
        setHintToast('إذن البطارية يعمل تلقائياً في تطبيق APK لأندرويد، وعلى آيفون يعمل عبر إشعارات النظام');
        return;
      }
      setShowBatteryDialog(true);
      return;
    } else if (type === 'exactAlarm') {
      if (!isNativeCapacitorAndroid()) {
        setHintToast('إذن المنبه الدقيق مخصص لهواتف أندرويد APK، وعلى آيفون تُجدول التنبيهات تلقائياً');
        return;
      }
      await openNativeExactAlarmSettings();
    } else if (type === 'overlay') {
      if (!isNativeCapacitorAndroid()) {
        setHintToast('الظهور فوق التطبيقات مخصص لهواتف أندرويد APK');
        return;
      }
      await openNativeOverlaySettings();
    } else if (type === 'dnd') {
      if (!isNativeCapacitorAndroid()) {
        setHintToast('تجاوز وضع عدم الإزعاج مخصص لهواتف أندرويد APK');
        return;
      }
      await requestRealDoNotDisturbPermission();
    }

    window.setTimeout(() => {
      void checkPerms();
    }, 600);
  };

  const handleConfirmBatteryPermission = async () => {
    triggerHaptic();
    setShowBatteryDialog(false);
    await openNativeBatterySettings();
    window.setTimeout(() => {
      void checkPerms();
    }, 800);
  };

  const handleOpenAllPermissionsAtOnce = async () => {
    triggerHaptic();
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    try {
      await requestRealLocationPermission();
      onRequestGps?.();
    } catch {
      // non-blocking
    }
    await delay(400);

    try {
      await requestRealNotificationPermission();
      if (onActivateAdhanEngine) {
        await onActivateAdhanEngine();
      }
    } catch {
      // non-blocking
    }

    if (isNativeCapacitorAndroid()) {
      await delay(500);
      try {
        await openNativeBatterySettings();
      } catch {
        // ignore
      }
      await delay(500);
      try {
        await openNativeExactAlarmSettings();
      } catch {
        // ignore
      }
      await delay(500);
      try {
        await openNativeOverlaySettings();
      } catch {
        // ignore
      }
      await delay(500);
      try {
        await requestRealDoNotDisturbPermission();
      } catch {
        // ignore
      }
    }

    window.setTimeout(() => {
      void checkPerms();
    }, 700);
  };

  const locationGranted = snap.location.granted;
  const notifGranted = snap.notifications.granted;
  const bgGranted = snap.battery.granted;
  const exactAlarmGranted = snap.exactAlarm.granted;
  const overlayGranted = snap.overlay.granted;
  const dndGranted = snap.doNotDisturb.granted;

  const allReady = isNativeCapacitorAndroid()
    ? locationGranted &&
      notifGranted &&
      bgGranted &&
      exactAlarmGranted &&
      overlayGranted &&
      dndGranted
    : locationGranted && notifGranted;

  const playPreviewAudio = (voiceKey: 'makkah' | 'madinah' | 'egyptian') => {
    triggerHaptic();
    setSelectedVoice(voiceKey);
    setPlayingPreview(voiceKey);

    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }

    const audioUrls: Record<string, string> = {
      makkah: '/audio/adhan-makkah.mp3',
      madinah: '/audio/adhan-madinah.mp3',
      egyptian: '/adhan-sounds/egyptian.mp3',
    };

    const targetUrl = audioUrls[voiceKey] || '/audio/adhan-makkah.mp3';
    const audio = new Audio(targetUrl);
    previewAudioRef.current = audio;
    audio.play().catch(() => {});

    previewTimerRef.current = window.setTimeout(() => {
      audio.pause();
      setPlayingPreview(null);
    }, 5000);
  };

  const handleSaveMuezzinSettings = async () => {
    triggerHaptic();
    if (typeof window !== 'undefined') {
      localStorage.setItem('alzahabi_muezzin_voice', selectedVoice);
      localStorage.setItem('alzahabi_muezzin_pre_mins', String(preMinutes));
      localStorage.setItem('alzahabi_muezzin_saved', 'true');
    }
    try {
      await onActivateAdhanEngine?.();
    } catch {
      // non-blocking
    }
    setSavedMsg('تم الحفظ وتحديث مواعيد المؤذن بنجاح ✓');
    window.setTimeout(() => setSavedMsg(null), 3000);
  };

  const permissionItems: Array<{
    key: 'location' | 'notif' | 'bg' | 'exactAlarm' | 'overlay' | 'dnd';
    title: string;
    desc: string;
    status: RealPermissionStatus;
    granted: boolean;
    isAndroidOnly: boolean;
    icon: React.ReactNode;
    warning?: string;
  }> = [
    {
      key: 'notif',
      title: 'الإشعارات والتنبيهات',
      desc: 'لتنبيهك بموعد الأذان والإقامة والأذكار على أندرويد وآيفون',
      status: snap.notifications.status,
      granted: notifGranted,
      isAndroidOnly: false,
      icon: <BellRing className="h-5 w-5" />,
    },
    {
      key: 'location',
      title: 'الموقع الجغرافي (GPS)',
      desc: 'حساب مواقيت الصلاة واتجاه القبلة بدقة حسب مدينتك',
      status: snap.location.status,
      granted: locationGranted,
      isAndroidOnly: false,
      icon: <MapPin className="h-5 w-5" />,
    },
    {
      key: 'exactAlarm',
      title: 'المنبه الدقيق (Alarm)',
      desc: 'لتشغيل الأذان في الثانية المحددة دون تأخير من النظام',
      status: snap.exactAlarm.status,
      granted: exactAlarmGranted,
      isAndroidOnly: true,
      icon: <AlarmClock className="h-5 w-5" />,
      warning:
        isNativeCapacitorAndroid() && !exactAlarmGranted
          ? 'يُنصح بتفعيله في أندرويد حتى لا يتأخر الأذان دقائق معدودة'
          : undefined,
    },
    {
      key: 'bg',
      title: 'التشغيل في الخلفية والبطارية',
      desc: 'عشان الأذان يشتغل حتى لو قافل التطبيق والشاشة مطفية',
      status: snap.battery.status,
      granted: bgGranted,
      isAndroidOnly: true,
      icon: <BatteryCharging className="h-5 w-5" />,
    },
    {
      key: 'overlay',
      title: 'الظهور فوق التطبيقات وقفل الشاشة',
      desc: 'إظهار شاشة الأذان على شاشة القفل وفوق التطبيقات الأخرى',
      status: snap.overlay.status,
      granted: overlayGranted,
      isAndroidOnly: true,
      icon: <Layers className="h-5 w-5" />,
    },
    {
      key: 'dnd',
      title: 'تجاوز عدم الإزعاج والصامت',
      desc: 'السماح بإسماع صوت الأذان وقت الصلاة حتى في وضع الصامت',
      status: snap.doNotDisturb.status,
      granted: dndGranted,
      isAndroidOnly: true,
      icon: <BellOff className="h-5 w-5" />,
    },
  ];

  // ========================================================
  // الخطوة الثانية: شاشة إعداد المؤذن (متاحة دائماً بدون قفل)
  // ========================================================
  if (unlockedMuezzin) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-xl border border-amber-100">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setUnlockedMuezzin(false)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-black text-[#8A6710]"
          >
            <ArrowRight className="h-4 w-4" />
            <span>الأذونات</span>
          </button>
          <h2 className="text-xl font-black text-[#9A7415]">إعداد المؤذن</h2>
          <div className="w-16" aria-hidden="true" />
        </div>

        <p className="text-center text-sm font-bold text-slate-600">
          ظبط صوت الأذان والتنبيه المسبق — ويمكنك الحفظ والمتابعة في أي وقت
        </p>

        {hintToast && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
            {hintToast}
          </div>
        )}

        <div className="space-y-4">
          {/* الكارت الأول: صوت الاذان */}
          <div className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-4 shadow-sm">
            <h3 className="mb-3 text-base font-extrabold text-[#8A6710]">
              صوت الأذان
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {key: 'makkah', label: 'مكة'},
                  {key: 'madinah', label: 'المدينة'},
                  {key: 'egyptian', label: 'الأذان المصري'},
                ] as const
              ).map((v) => {
                const isSelected = selectedVoice === v.key;
                const isPlaying = playingPreview === v.key;
                return (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => playPreviewAudio(v.key)}
                    className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 text-xs font-black transition-all active:scale-95 ${
                      isSelected
                        ? 'border-[#C9A227] bg-[#C9A227] text-black shadow-md ring-2 ring-[#C9A227]/40'
                        : 'border-[#E7D698] bg-white text-slate-800 hover:bg-amber-50/50'
                    }`}
                  >
                    <Volume2
                      className={`h-4 w-4 ${
                        isPlaying ? 'animate-bounce text-emerald-800' : 'text-current'
                      }`}
                    />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
            {playingPreview && (
              <p className="mt-2 text-center text-xs font-bold text-emerald-700 animate-pulse">
                جارٍ تشغيل صوت تجريبي لمدة 5 ثوانٍ...
              </p>
            )}
          </div>

          {/* الكارت الثاني: كل الأذونات الستة */}
          <div className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-4 shadow-sm">
            <h3 className="mb-3 text-base font-extrabold text-[#8A6710]">
              الأذونات (اختيارية للتخصيص)
            </h3>
            <div className="space-y-2">
              {permissionItems.map((item) => {
                const badge = getStatusBadgeInfo(item.status, item.isAndroidOnly);
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-white px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 text-[#9A7415]">{item.icon}</span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {item.title}
                        </p>
                        <p className={`text-[11px] font-black ${badge.cls}`}>
                          [{badge.text}]
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleActivatePermission(item.key)}
                      className={`min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-black transition-all ${
                        item.granted
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#C9A227] text-black shadow active:scale-95'
                      }`}
                    >
                      {badge.btnLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* الكارت الثالث: قبل الاذان بـ */}
          <div className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-4 shadow-sm text-center">
            <h3 className="mb-3 text-base font-extrabold text-[#8A6710]">
              التنبيه قبل الأذان بـ
            </h3>
            <div className="flex items-center justify-center gap-4">
              {[5, 10, 15].map((m) => {
                const isSelected = preMinutes === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      triggerHaptic();
                      setPreMinutes(m);
                    }}
                    className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 text-xs font-black transition-all active:scale-95 ${
                      isSelected
                        ? 'border-[#C9A227] bg-[#C9A227] text-black shadow-md ring-4 ring-[#C9A227]/30 scale-105'
                        : 'border-amber-300 bg-white text-slate-800 hover:bg-amber-50'
                    }`}
                  >
                    <span className="text-sm">{m}</span>
                    <span className="text-[10px]">دقائق</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* الكارت الرابع: حفظ الإعدادات والمتابعة */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => void handleSaveMuezzinSettings()}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-600 to-[#1FA47A] text-lg font-black text-white shadow-lg shadow-emerald-600/30 active:scale-95 transition-all"
            >
              <Save className="h-6 w-6" />
              <span>حفظ الإعدادات</span>
            </button>
            {savedMsg && (
              <p className="text-center text-sm font-black text-emerald-700">
                {savedMsg}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ========================================================
  // الخطوة الأولى: شاشة الأذونات الـ 6 (مع إتاحة الانتقال دائماً بدون إجبار)
  // ========================================================
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-xl border border-amber-100">
      <div className="text-center pt-1 pb-1">
        <h2 className="text-2xl font-black text-[#9A7415]">أذونات المؤذن والجهاز</h2>
        <p className="mt-1 text-xs font-bold text-slate-600">
          فعّل الأذونات المطلوبة لجهازك — ويمكنك الانتقال للخطوة التالية في أي وقت
        </p>
      </div>

      {/* زر: اطلب كل الأذونات المتاحة + إعدادات الجهاز */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => void handleOpenAllPermissionsAtOnce()}
          className="sm:col-span-2 flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-amber-500 via-[#C9A227] to-amber-500 px-3 text-black font-black text-sm shadow-md hover:brightness-105 active:scale-95 transition-all"
        >
          <Zap className="h-5 w-5 fill-current" />
          <span>طلب كل الأذونات مرة واحدة</span>
        </button>
        <button
          type="button"
          onClick={() => void openNativeOrBrowserSettings()}
          className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] px-3 text-xs font-black text-[#8A6710] active:scale-95"
        >
          <Settings className="h-4 w-4" />
          <span>إعدادات النظام</span>
        </button>
      </div>

      {noticeMessage && (
        <div className="flex items-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-amber-900 text-xs font-black shadow-sm">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
          <span>{noticeMessage}</span>
        </div>
      )}

      {hintToast && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-900">
          {hintToast}
        </div>
      )}

      {/* قائمة الأذونات الستة */}
      <div className="space-y-3">
        {permissionItems.map((item) => {
          const badge = getStatusBadgeInfo(item.status, item.isAndroidOnly);
          return (
            <div
              key={item.key}
              className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-3.5 shadow-sm space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#9A7415]">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-black text-slate-900">
                        {item.title}
                      </p>
                      <span className={`text-[11px] font-black ${badge.cls}`}>
                        [{badge.text}]
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-500">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleActivatePermission(item.key)}
                  className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-black transition-all ${
                    item.granted
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-[#C9A227] text-black shadow-md hover:bg-[#B8921F] active:scale-95'
                  }`}
                >
                  {badge.btnLabel}
                </button>
              </div>

              {item.warning && (
                <div className="flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{item.warning}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* زر الانتقال للخطوة التالية: مفتوح دائماً ولا يتطلب فتح أي إذن */}
      <div className="space-y-2 pt-2">
        <button
          type="button"
          onClick={() => {
            triggerHaptic();
            setUnlockedMuezzin(true);
          }}
          className={`flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl font-black text-base shadow-lg active:scale-95 transition-all ${
            allReady
              ? 'bg-gradient-to-l from-emerald-600 to-[#1FA47A] text-white shadow-emerald-600/30'
              : 'bg-gradient-to-l from-[#C9A227] via-[#DFB837] to-[#C9A227] text-black shadow-[#C9A227]/35'
          }`}
        >
          <Sparkles className="h-5 w-5" />
          <span>
            {allReady
              ? 'كله جاهز — دخول إعداد المؤذن'
              : 'الانتقال لإعداد المؤذن الآن (بدون انتظار)'}
          </span>
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 active:scale-95"
          >
            العودة
          </button>
        )}
      </div>

      {/* نافذة تأكيد إذن البطارية */}
      {showBatteryDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 shadow-2xl border-2 border-[#C9A227] text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-[#9A7415]">
              <BatteryCharging className="h-8 w-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-black text-slate-900">
                إذن التشغيل في الخلفية
              </h3>
              <p className="text-sm font-extrabold text-amber-950 bg-amber-50 p-3 rounded-2xl border border-amber-200 leading-relaxed">
                عشان الأذان يشتغل وأنت قافل التطبيق — اضغط سماح أو اختر غير مقيد، وبعدها ارجع للتطبيق
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => void handleConfirmBatteryPermission()}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-emerald-600 to-[#1FA47A] px-3 text-xs font-black text-white shadow-md active:scale-95"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>فتح الإعداد</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBatteryDialog(false)}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-50 active:scale-95"
              >
                <span>تخطي الآن</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
