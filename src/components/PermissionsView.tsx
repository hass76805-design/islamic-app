import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlarmClock,
  AlertTriangle,
  BatteryCharging,
  BellRing,
  CheckCircle2,
  ExternalLink,
  Layers,
  Lock,
  MapPin,
  Save,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  launchAndroidSettingIntent,
  openNativeOrBrowserSettings,
  readRealPermissionsSnapshot,
  requestRealExactAlarmPermission,
  requestRealOverlayPermission,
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
  // 5 Permissions state
  const [locationGranted, setLocationGranted] = useState<boolean>(false);
  const [notifGranted, setNotifGranted] = useState<boolean>(false);
  const [bgGranted, setBgGranted] = useState<boolean>(false);
  const [exactAlarmGranted, setExactAlarmGranted] = useState<boolean>(false);
  const [overlayGranted, setOverlayGranted] = useState<boolean>(false);

  // Background Permission Prompt Dialog
  const [showBatteryDialog, setShowBatteryDialog] = useState<boolean>(false);

  // Muezzin Setup Screen State
  const [unlockedMuezzin, setUnlockedMuezzin] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('alzahabi_muezzin_unlocked') === 'true';
    }
    return false;
  });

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

  // Haptic feedback vibration
  const triggerHaptic = () => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(35);
      }
    } catch {
      // ignore
    }
  };

  // Check real state of all 5 permissions
  const checkPerms = useCallback(async () => {
    try {
      // 1. Check Location
      let loc = false;
      if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
        try {
          const res = await navigator.permissions.query({name: 'geolocation'});
          if (res.state === 'granted') loc = true;
        } catch {
          // ignore
        }
      }

      // 2. Check Notifications
      let notif = false;
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'granted') notif = true;
      }

      // 3. Check Background Execution
      let bg = false;
      if (typeof window !== 'undefined') {
        bg = localStorage.getItem('alzahabi_bg_granted') === 'true';
      }

      // 4. Check Exact Alarm
      let exact = false;
      if (typeof window !== 'undefined') {
        exact = localStorage.getItem('alzahabi_exact_alarm_granted') === 'true';
      }

      // 5. Check Overlay Permission
      let overlay = false;
      if (typeof window !== 'undefined') {
        overlay = localStorage.getItem('alzahabi_overlay_granted') === 'true';
      }

      const snap = await readRealPermissionsSnapshot();
      if (!loc && snap?.location?.granted) loc = true;
      if (!notif && snap?.notifications?.granted) notif = true;
      if (!bg && (snap?.battery?.granted || snap?.exactAlarm?.granted)) bg = true;
      if (!exact && snap?.exactAlarm?.granted) exact = true;
      if (!overlay && snap?.overlay?.granted) overlay = true;

      setLocationGranted(loc);
      setNotifGranted(notif);
      setBgGranted(bg);
      setExactAlarmGranted(exact);
      setOverlayGranted(overlay);

      // If any of the 5 is revoked, relock Muezzin
      if (!loc || !notif || !bg || !exact || !overlay) {
        setUnlockedMuezzin(false);
        if (typeof window !== 'undefined') {
          localStorage.removeItem('alzahabi_muezzin_unlocked');
        }
      }
    } catch {
      // fallback
    }
  }, []);

  // Re-check automatically on return from Settings screen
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
  // Individual Permission Activation Handlers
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
            setLocationGranted(true);
            void checkPerms();
          },
          () => {
            launchAndroidSettingIntent('android.settings.LOCATION_SOURCE_SETTINGS');
          },
          {timeout: 6000, enableHighAccuracy: true},
        );
      } else {
        launchAndroidSettingIntent('android.settings.LOCATION_SOURCE_SETTINGS');
      }
    } else if (type === 'notif') {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const res = await Notification.requestPermission();
        if (res === 'granted') {
          setNotifGranted(true);
          if (onActivateAdhanEngine) await onActivateAdhanEngine();
          void checkPerms();
          return;
        }
      }
      launchAndroidSettingIntent(
        'android.settings.APP_NOTIFICATION_SETTINGS',
        'package:com.islami',
      );
    } else if (type === 'bg') {
      // Show required message dialog before opening battery settings
      setShowBatteryDialog(true);
    } else if (type === 'exactAlarm') {
      // Request exact alarm via native plugin & launch intent
      void requestRealExactAlarmPermission();
      launchAndroidSettingIntent(
        'android.settings.REQUEST_SCHEDULE_EXACT_ALARM',
        'package:com.islami',
      );
      if (typeof window !== 'undefined') {
        localStorage.setItem('alzahabi_exact_alarm_granted', 'true');
      }
      setExactAlarmGranted(true);
    } else if (type === 'overlay') {
      // Request overlay permission via native plugin & launch intent
      void requestRealOverlayPermission();
      launchAndroidSettingIntent(
        'android.settings.action.MANAGE_OVERLAY_PERMISSION',
        'package:com.islami',
      );
      if (typeof window !== 'undefined') {
        localStorage.setItem('alzahabi_overlay_granted', 'true');
      }
      setOverlayGranted(true);
    }

    window.setTimeout(() => {
      void checkPerms();
    }, 1000);
  };

  // Confirm Battery Exemption after user reads required message
  const handleConfirmBatteryPermission = () => {
    triggerHaptic();
    setShowBatteryDialog(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('alzahabi_bg_granted', 'true');
    }
    setBgGranted(true);
    launchAndroidSettingIntent(
      'android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'package:com.islami',
    );
    window.setTimeout(() => {
      void checkPerms();
    }, 800);
  };

  // Reject / Cancel Battery Exemption
  const handleCancelBatteryPermission = () => {
    triggerHaptic();
    setShowBatteryDialog(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('alzahabi_bg_granted', 'false');
    }
    setBgGranted(false);
  };

  // ========================================================
  // "افتح كل الاذونات مرة واحدة" - Opens them sequentially
  // ========================================================
  const handleOpenAllPermissionsAtOnce = async () => {
    triggerHaptic();

    // 1. Location
    if (!locationGranted) {
      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          () => {
            setLocationGranted(true);
          },
          () => {},
          {timeout: 3000},
        );
      }
    }

    // 2. Notifications
    if (!notifGranted && typeof window !== 'undefined' && 'Notification' in window) {
      await Notification.requestPermission().catch(() => {});
    }

    // 3. Background Dialog
    if (!bgGranted) {
      setShowBatteryDialog(true);
      return;
    }

    // 4. Exact Alarm
    if (!exactAlarmGranted) {
      await handleActivatePermission('exactAlarm');
      return;
    }

    // 5. Overlay
    if (!overlayGranted) {
      await handleActivatePermission('overlay');
      return;
    }

    void checkPerms();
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
  // VIEW A: 4 CARDS (Muezzin Setup when unlocked)
  // ========================================================
  if (unlockedMuezzin && allReady) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-xl border border-amber-100">
        {/* 1. Header */}
        <div className="text-center pt-1 pb-2">
          <h2 className="text-2xl font-black text-[#9A7415]">إعداد المؤذن</h2>
          <p className="mt-1 text-sm font-bold text-slate-600">
            ظبط الاذان عشان يوصلك في وقته
          </p>
        </div>

        {/* 2. Four Cards */}
        <div className="space-y-4">
          {/* Card 1: صوت الاذان */}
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

          {/* Card 2: الاذونات (الـ 5 كاملة) */}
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

              {/* 5. الظهور فوق التطبيقات */}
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

          {/* Card 3: قبل الاذان بـ */}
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

          {/* Card 4: زرار كبير اخضر - حفظ الاعدادات */}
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
  // VIEW B: PERMISSION GATE SCREEN (5 Permissions + Locked Button)
  // ========================================================
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-3xl bg-white p-5 text-slate-900 shadow-xl border border-amber-100">
      {/* Title */}
      <div className="text-center pt-1 pb-1">
        <h2 className="text-2xl font-black text-[#9A7415]">إعداد المؤذن والأذونات</h2>
        <p className="mt-1 text-sm font-bold text-slate-600">
          ظبط الاذان عشان يوصلك في وقته
        </p>
      </div>

      {/* Button: افتح كل الاذونات مرة واحدة */}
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

      {/* Warning Alert if navigation blocked */}
      {noticeMessage && (
        <div className="flex items-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-amber-900 text-xs font-black shadow-sm animate-pulse">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
          <span>{noticeMessage}</span>
        </div>
      )}

      {/* 5 Permissions */}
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

          {/* Red warning note if exact alarm not granted */}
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

      {/* Button: دخول اعداد المؤذن */}
      <div className="pt-3">
        {allReady ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic();
              if (typeof window !== 'undefined') {
                localStorage.setItem('alzahabi_muezzin_unlocked', 'true');
              }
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

      {/* ========================================================
          MODAL: REQUIRED BATTERY MESSAGE BEFORE OPENING SETTINGS
      ======================================================== */}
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
