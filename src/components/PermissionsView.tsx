import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlarmClock,
  AlertTriangle,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Layers,
  Lock,
  MapPin,
  Save,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  launchAndroidSettingIntent,
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeOverlaySettings,
  readRealPermissionsSnapshot,
} from '../utils/permissions';

export interface PermissionsViewProps {
  onBack?: () => void;
  onRequestGps?: () => void;
  onActivateAdhanEngine?: () => Promise<void> | void;
  noticeMessage?: string | null;
}

export const PermissionsView: React.FC<PermissionsViewProps> = ({
  onRequestGps,
  onActivateAdhanEngine,
  noticeMessage,
}) => {
  // حالة الأذونات الخمسة الحقيقية (بدون أي أذونات وهمية أو localStorage متسرع)
  const [locationGranted, setLocationGranted] = useState<boolean>(false);
  const [notifGranted, setNotifGranted] = useState<boolean>(false);
  const [bgGranted, setBgGranted] = useState<boolean>(false);
  const [exactAlarmGranted, setExactAlarmGranted] = useState<boolean>(false);
  const [overlayGranted, setOverlayGranted] = useState<boolean>(false);

  // نافذة تأكيد إذن تشغيل في الخلفية
  const [showBatteryDialog, setShowBatteryDialog] = useState<boolean>(false);

  // فتح صفحة إعداد المؤذن عند اكتمال الأذونات
  const [unlockedMuezzin, setUnlockedMuezzin] = useState<boolean>(false);

  // خيارات المؤذن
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

  // اهتزاز لمسي خفيف
  const triggerHaptic = () => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(35);
      }
    } catch {
      // ignore
    }
  };

  // فحص الحالة الحقيقية من أندرويد والمتصفح
  const checkPerms = useCallback(async () => {
    try {
      // 1. فحص الموقع
      let loc = false;
      if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
        try {
          const res = await navigator.permissions.query({name: 'geolocation'});
          if (res.state === 'granted') loc = true;
        } catch {
          // ignore
        }
      }

      // 2. فحص الإشعارات
      let notif = false;
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'granted') notif = true;
      }

      // 3، 4، 5. الاستعلام الحقيقي من أندرويد عبر البلاجن الأصلي
      const snap = await readRealPermissionsSnapshot();
      if (!loc && snap?.location?.granted) loc = true;
      if (!notif && snap?.notifications?.granted) notif = true;

      const bg = Boolean(snap?.battery?.granted);
      const exact = Boolean(snap?.exactAlarm?.granted);
      const overlay = Boolean(snap?.overlay?.granted);

      setLocationGranted(loc);
      setNotifGranted(notif);
      setBgGranted(bg);
      setExactAlarmGranted(exact);
      setOverlayGranted(overlay);

      // إذا فُقد أي إذن يُعاد إغلاق صفحة المؤذن تلقائياً
      if (!loc || !notif || !bg || !exact || !overlay) {
        setUnlockedMuezzin(false);
      }
    } catch {
      // fallback
    }
  }, []);

  // فحص تلقائي فور العودة للتطبيق من إعدادات أندرويد
  useEffect(() => {
    void checkPerms();

    const handleFocus = () => {
      void checkPerms();
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      if (previewTimerRef.current) {
        window.clearTimeout(previewTimerRef.current);
      }
    };
  }, [checkPerms]);

  // ========================================================
  // معالجات تفعيل الأذونات باستخدام Native Intent حقيقي
  // ========================================================
  const handleActivatePermission = async (
    type: 'location' | 'notif' | 'bg' | 'exactAlarm' | 'overlay',
  ) => {
    triggerHaptic();

    if (type === 'location') {
      onRequestGps?.();
      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          () => {
            void checkPerms();
          },
          () => {
            void launchAndroidSettingIntent('android.settings.LOCATION_SOURCE_SETTINGS');
          },
          {timeout: 6000, enableHighAccuracy: true},
        );
      } else {
        void launchAndroidSettingIntent('android.settings.LOCATION_SOURCE_SETTINGS');
      }
    } else if (type === 'notif') {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const res = await Notification.requestPermission();
        if (res === 'granted') {
          if (onActivateAdhanEngine) await onActivateAdhanEngine();
          void checkPerms();
          return;
        }
      }
      void launchAndroidSettingIntent(
        'android.settings.APP_NOTIFICATION_SETTINGS',
        'package:com.islami',
      );
    } else if (type === 'bg') {
      // إظهار الرسالة المطلوبة قبل فتح إعدادات البطارية
      setShowBatteryDialog(true);
    } else if (type === 'exactAlarm') {
      // استدعاء دالة Native Java الحقيقية عبر Intent المنبه الدقيق
      await openNativeExactAlarmSettings();
    } else if (type === 'overlay') {
      // استدعاء دالة Native Java الحقيقية عبر Intent الظهور فوق التطبيقات
      await openNativeOverlaySettings();
    }

    window.setTimeout(() => {
      void checkPerms();
    }, 1000);
  };

  // تأكيد إذن البطارية: فتح صفحة تجاهل تحسين البطارية عبر Intent حقيقي
  const handleConfirmBatteryPermission = async () => {
    triggerHaptic();
    setShowBatteryDialog(false);
    await openNativeBatterySettings();
    window.setTimeout(() => {
      void checkPerms();
    }, 800);
  };

  const handleCancelBatteryPermission = () => {
    triggerHaptic();
    setShowBatteryDialog(false);
  };

  // ========================================================
  // زرار "افتح كل الاذونات مرة واحدة" - تتابع الـ 5 بالترتيب مع 800ms
  // ========================================================
  const handleOpenAllPermissionsAtOnce = async () => {
    triggerHaptic();
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    // 1. الموقع
    try {
      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          () => {},
          () => {},
          {timeout: 3000},
        );
      }
    } catch {
      // ignore
    }
    await delay(800);

    // 2. الإشعارات
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        await Notification.requestPermission().catch(() => {});
      }
      if (onActivateAdhanEngine) {
        await onActivateAdhanEngine();
      }
    } catch {
      // ignore
    }
    await delay(800);

    // 3. البطارية عبر Native Intent
    try {
      await openNativeBatterySettings();
    } catch {
      // ignore
    }
    await delay(800);

    // 4. المنبه الدقيق عبر Native Intent
    try {
      await openNativeExactAlarmSettings();
    } catch {
      // ignore
    }
    await delay(800);

    // 5. الظهور فوق التطبيقات عبر Native Intent
    try {
      await openNativeOverlaySettings();
    } catch {
      // ignore
    }

    window.setTimeout(() => {
      void checkPerms();
    }, 1000);
  };

  const allReady =
    locationGranted &&
    notifGranted &&
    bgGranted &&
    exactAlarmGranted &&
    overlayGranted;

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

  const handleSaveMuezzinSettings = () => {
    triggerHaptic();
    if (typeof window !== 'undefined') {
      localStorage.setItem('alzahabi_muezzin_voice', selectedVoice);
      localStorage.setItem('alzahabi_muezzin_pre_mins', String(preMinutes));
      localStorage.setItem('alzahabi_muezzin_saved', 'true');
    }
    setSavedMsg('تم الحفظ بنجاح');
    window.setTimeout(() => setSavedMsg(null), 3000);
  };

  // ========================================================
  // الواجهة (أ): الـ 4 كروت عند اكتمال الأذونات ودخول إعداد المؤذن
  // ========================================================
  if (unlockedMuezzin && allReady) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-xl border border-amber-100">
        {/* عنوان رئيسي */}
        <div className="text-center pt-1 pb-2">
          <h2 className="text-2xl font-black text-[#9A7415]">إعداد المؤذن</h2>
          <p className="mt-1 text-sm font-bold text-slate-600">
            ظبط الاذان عشان يوصلك في وقته
          </p>
        </div>

        {/* الكروت الأربعة */}
        <div className="space-y-4">
          {/* الكارت الأول: صوت الاذان */}
          <div className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-4 shadow-sm">
            <h3 className="mb-3 text-base font-extrabold text-[#8A6710]">
              صوت الاذان
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {key: 'makkah', label: 'مكة'},
                  {key: 'madinah', label: 'المدينة'},
                  {key: 'egyptian', label: 'الاذان المصري'},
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

          {/* الكارت الثاني: الاذونات (الـ 5 كاملة) */}
          <div className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-4 shadow-sm">
            <h3 className="mb-3 text-base font-extrabold text-[#8A6710]">
              الاذونات
            </h3>
            <div className="space-y-2.5">
              {/* 1. الموقع */}
              <div className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#9A7415]" />
                  <span className="text-xs font-bold text-slate-900">الموقع (بني سويف - مصر)</span>
                  <span
                    className={`text-[11px] font-black ${
                      locationGranted ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    [{locationGranted ? 'مفعل' : 'غير مفعل'}]
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleActivatePermission('location')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-black transition-all ${
                    locationGranted
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#C9A227] text-black shadow active:scale-95'
                  }`}
                >
                  {locationGranted ? 'مفعل ✓' : 'فعّل'}
                </button>
              </div>

              {/* 2. الاشعارات */}
              <div className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-[#9A7415]" />
                  <span className="text-xs font-bold text-slate-900">الاشعارات</span>
                  <span
                    className={`text-[11px] font-black ${
                      notifGranted ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    [{notifGranted ? 'مفعل' : 'غير مفعل'}]
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleActivatePermission('notif')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-black transition-all ${
                    notifGranted
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#C9A227] text-black shadow active:scale-95'
                  }`}
                >
                  {notifGranted ? 'مفعل ✓' : 'فعّل'}
                </button>
              </div>

              {/* 3. تشغيل في الخلفية */}
              <div className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                  <BatteryCharging className="h-4 w-4 text-[#9A7415]" />
                  <span className="text-xs font-bold text-slate-900">تشغيل في الخلفية</span>
                  <span
                    className={`text-[11px] font-black ${
                      bgGranted ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    [{bgGranted ? 'مفعل' : 'غير مفعل'}]
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleActivatePermission('bg')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-black transition-all ${
                    bgGranted
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#C9A227] text-black shadow active:scale-95'
                  }`}
                >
                  {bgGranted ? 'مفعل ✓' : 'فعّل'}
                </button>
              </div>

              {/* 4. المنبه الدقيق */}
              <div className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                  <AlarmClock className="h-4 w-4 text-[#9A7415]" />
                  <span className="text-xs font-bold text-slate-900">المنبه الدقيق</span>
                  <span
                    className={`text-[11px] font-black ${
                      exactAlarmGranted ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    [{exactAlarmGranted ? 'مفعل' : 'غير مفعل'}]
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleActivatePermission('exactAlarm')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-black transition-all ${
                    exactAlarmGranted
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#C9A227] text-black shadow active:scale-95'
                  }`}
                >
                  {exactAlarmGranted ? 'مفعل ✓' : 'فعّل'}
                </button>
              </div>

              {/* 5. الظهور فوق التطبيقات الاخرى */}
              <div className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#9A7415]" />
                  <span className="text-xs font-bold text-slate-900">الظهور فوق التطبيقات الاخرى</span>
                  <span
                    className={`text-[11px] font-black ${
                      overlayGranted ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    [{overlayGranted ? 'مفعل' : 'غير مفعل'}]
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleActivatePermission('overlay')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-black transition-all ${
                    overlayGranted
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#C9A227] text-black shadow active:scale-95'
                  }`}
                >
                  {overlayGranted ? 'مفعل ✓' : 'فعّل'}
                </button>
              </div>
            </div>
          </div>

          {/* الكارت الثالث: قبل الاذان بـ */}
          <div className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-4 shadow-sm text-center">
            <h3 className="mb-3 text-base font-extrabold text-[#8A6710]">
              قبل الاذان بـ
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

          {/* الكارت الرابع: زرار كبير اخضر - حفظ الاعدادات */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleSaveMuezzinSettings}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-600 to-[#1FA47A] text-lg font-black text-white shadow-lg shadow-emerald-600/30 active:scale-95 transition-all"
            >
              <Save className="h-6 w-6" />
              <span>حفظ الاعدادات</span>
            </button>
            {savedMsg && (
              <p className="mt-2 text-center text-sm font-black text-emerald-700 animate-fade-in">
                {savedMsg}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ========================================================
  // الواجهة (ب): شاشة قفل الأذونات الـ 5 حتى يتم تفعيلها
  // ========================================================
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-xl border border-amber-100">
      {/* عنوان رئيسي */}
      <div className="text-center pt-1 pb-1">
        <h2 className="text-2xl font-black text-[#9A7415]">إعداد المؤذن والأذونات</h2>
        <p className="mt-1 text-sm font-bold text-slate-600">
          ظبط الاذان عشان يوصلك في وقته
        </p>
      </div>

      {/* زرار: افتح كل الاذونات مرة واحدة */}
      <div>
        <button
          type="button"
          onClick={handleOpenAllPermissionsAtOnce}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-amber-500 via-[#C9A227] to-amber-500 text-black font-black text-sm shadow-md hover:brightness-105 active:scale-95 transition-all"
        >
          <Zap className="h-5 w-5 fill-current" />
          <span>افتح كل الاذونات مرة واحدة</span>
        </button>
      </div>

      {/* تنبيه تحذيري إذا حاول المستخدم التخطي */}
      {noticeMessage && (
        <div className="flex items-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-amber-900 text-xs font-black shadow-sm animate-pulse">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
          <span>{noticeMessage}</span>
        </div>
      )}

      {/* قائمة الأذونات الخمسة */}
      <div className="space-y-3">
        {/* 1. الموقع */}
        <div className="flex items-center justify-between rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-3.5 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#9A7415]">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-black text-slate-900">الموقع</p>
                <p
                  className={`text-xs font-black ${
                    locationGranted ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  [{locationGranted ? 'مفعل' : 'غير مفعل'}]
                </p>
              </div>
              <p className="text-[11px] font-bold text-slate-500 truncate">
                بني سويف - مصر · حساب مواقيت الصلاة بدقة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleActivatePermission('location')}
            className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-black transition-all ${
              locationGranted
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                : 'bg-[#C9A227] text-black shadow-md hover:bg-[#B8921F] active:scale-95'
            }`}
          >
            {locationGranted ? 'مفعل ✓' : 'فعّل'}
          </button>
        </div>

        {/* 2. الاشعارات */}
        <div className="flex items-center justify-between rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-3.5 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#9A7415]">
              <BellRing className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-black text-slate-900">الاشعارات</p>
                <p
                  className={`text-xs font-black ${
                    notifGranted ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  [{notifGranted ? 'مفعل' : 'غير مفعل'}]
                </p>
              </div>
              <p className="text-[11px] font-bold text-slate-500 truncate">
                لتنبيهك بموعد الأذان والأذكار
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleActivatePermission('notif')}
            className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-black transition-all ${
              notifGranted
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                : 'bg-[#C9A227] text-black shadow-md hover:bg-[#B8921F] active:scale-95'
            }`}
          >
            {notifGranted ? 'مفعل ✓' : 'فعّل'}
          </button>
        </div>

        {/* 3. التشغيل في الخلفية */}
        <div className="flex items-center justify-between rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-3.5 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#9A7415]">
              <BatteryCharging className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-black text-slate-900">تشغيل في الخلفية</p>
                <p
                  className={`text-xs font-black ${
                    bgGranted ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  [{bgGranted ? 'مفعل' : 'غير مفعل'}]
                </p>
              </div>
              <p className="text-[11px] font-bold text-slate-500 truncate">
                عشان الاذان يشتغل وانت قافل التطبيق
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleActivatePermission('bg')}
            className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-black transition-all ${
              bgGranted
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                : 'bg-[#C9A227] text-black shadow-md hover:bg-[#B8921F] active:scale-95'
            }`}
          >
            {bgGranted ? 'مفعل ✓' : 'فعّل'}
          </button>
        </div>

        {/* 4. المنبه الدقيق */}
        <div className="rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-3.5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#9A7415]">
                <AlarmClock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-black text-slate-900">المنبه الدقيق</p>
                  <p
                    className={`text-xs font-black ${
                      exactAlarmGranted ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    [{exactAlarmGranted ? 'مفعل' : 'غير مفعل'}]
                  </p>
                </div>
                <p className="text-[11px] font-bold text-slate-500 truncate">
                  عشان الاذان يرن في وقته بالظبط
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleActivatePermission('exactAlarm')}
              className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-black transition-all ${
                exactAlarmGranted
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-[#C9A227] text-black shadow-md hover:bg-[#B8921F] active:scale-95'
              }`}
            >
              {exactAlarmGranted ? 'مفعل ✓' : 'فعّل'}
            </button>
          </div>

          {/* تنبيه تحذيري أحمر عند عدم تفعيل المنبه الدقيق */}
          {!exactAlarmGranted && (
            <div className="flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 animate-pulse">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>الاذان ممكن يتأخر 5 دقايق - لازم تفعله</span>
            </div>
          )}
        </div>

        {/* 5. الظهور فوق التطبيقات الاخرى */}
        <div className="flex items-center justify-between rounded-2xl border-2 border-[#E7D698] bg-[#FFFDF5] p-3.5 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#9A7415]">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-black text-slate-900">الظهور فوق التطبيقات الاخرى</p>
                <p
                  className={`text-xs font-black ${
                    overlayGranted ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  [{overlayGranted ? 'مفعل' : 'غير مفعل'}]
                </p>
              </div>
              <p className="text-[11px] font-bold text-slate-500 truncate">
                عشان الاذان يظهر حتى لو فاتح فيس او واتس
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleActivatePermission('overlay')}
            className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-black transition-all ${
              overlayGranted
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                : 'bg-[#C9A227] text-black shadow-md hover:bg-[#B8921F] active:scale-95'
            }`}
          >
            {overlayGranted ? 'مفعل ✓' : 'فعّل'}
          </button>
        </div>
      </div>

      {/* زرار: دخول اعداد المؤذن */}
      <div className="pt-3">
        {allReady ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic();
              setUnlockedMuezzin(true);
            }}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#C9A227] via-[#DFB837] to-[#C9A227] text-black font-black text-base shadow-lg shadow-[#C9A227]/40 ring-4 ring-[#C9A227]/30 animate-pulse active:scale-95 transition-all"
          >
            <Sparkles className="h-5 w-5 text-black" />
            <span>كله تمام - الاذان هيشتغل في وقته</span>
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-200 text-slate-500 font-extrabold text-sm cursor-not-allowed opacity-80 shadow-inner"
          >
            <Lock className="h-5 w-5 text-slate-400" />
            <span>دخول اعداد المؤذن</span>
          </button>
        )}
      </div>

      {/* نافذة تأكيد إذن البطارية والتشغيل في الخلفية */}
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
                عشان الاذان يشتغل وانت قافل التطبيق - دوس سماح - وبعدين ارجع
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={handleConfirmBatteryPermission}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-emerald-600 to-[#1FA47A] px-3 text-xs font-black text-white shadow-md active:scale-95"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>دوس سماح</span>
              </button>
              <button
                type="button"
                onClick={handleCancelBatteryPermission}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-50 active:scale-95"
              >
                <span>إلغاء</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
