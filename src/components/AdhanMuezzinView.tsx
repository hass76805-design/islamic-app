import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlarmClock,
  ArrowLeft,
  BatteryCharging,
  BellRing,
  Check,
  ChevronDown,
  Clock,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Volume2,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {findNearestCity, PRESET_CITIES} from '../data/cities';
import {
  IQAMAH_VOICES_10,
  LOCAL_ADHAN_VOICES,
  resolveAdhanVoiceById,
  resolveIqamahVoiceById,
  resolvePostAdhanDuaVoiceById,
} from '../data/reciters';
import {
  AdhanVoice,
  AppSettings,
  CalculationMethodId,
  PrayerKey,
  PrayerOffsets,
  TrackablePrayer,
  UserLocation,
} from '../types';
import {useHardwareBack} from '../utils/backNavigation';
import {getHijriParts} from '../utils/hijri';
import {
  isLocalBootPersistenceReady,
  scheduleTestAdhanIn30Seconds,
  triggerBrandedNativeNotification,
} from '../utils/nativeBridge';
import {
  cacheAudioUrl,
  resolveOfflinePlayableUrl,
} from '../utils/offlineAudioCache';
import {
  AppPermissionKey,
  captureLocationOnceIfNeeded,
  hasSavedLocationOnce,
  isNativeCapacitorAndroid,
  markLocationSavedOnce,
  OPEN_SETTINGS_STEPS_AR,
  openNativeOrBrowserSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  RealPermissionStatus,
  requestAdhanCorePermissions,
  requestPermissionByKey,
  requestRealLocationPermission,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from '../utils/permissions';
import {
  computeDailyPrayerData,
  DEFAULT_PRAYER_OFFSETS,
  formatClock12,
  formatClock24,
  formatCountdown,
  formatTime12,
  formatTime24,
  precomputeMonthlyPrayerCache,
} from '../utils/prayerTimes';
import {AdhanLiveModal} from './AdhanLiveModal';

interface AdhanMuezzinViewProps {
  now: Date;
  location: UserLocation;
  onSelectLocation: (loc: UserLocation) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  settings: AppSettings;
  onUpdateSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  onActivateAdhanEngine?: () => Promise<void> | void;
}

const FIVE_PRAYERS: Array<{key: TrackablePrayer; nameAr: string}> = [
  {key: 'fajr', nameAr: 'الفجر'},
  {key: 'dhuhr', nameAr: 'الظهر'},
  {key: 'asr', nameAr: 'العصر'},
  {key: 'maghrib', nameAr: 'المغرب'},
  {key: 'isha', nameAr: 'العشاء'},
];

const ARABIC_WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const ARABIC_GREG_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function getShortVoiceLabel(voice: AdhanVoice): string {
  if (voice.id === 'adhan-ayman-ramadan' || voice.locationAr.includes('المدينة')) {
    return 'المدينة المنورة';
  }
  if (voice.id === 'muezzin-makkah' || voice.id === 'adhan-makkah') {
    return 'مكة المكرمة';
  }
  if (voice.id.includes('alafasy')) return 'مشاري العفاسي';
  if (voice.id.includes('jalil') || voice.id.includes('aljalil')) return 'خالد الجليل';
  if (voice.id.includes('naina')) return 'أحمد نعينع';
  if (voice.id.includes('egyptian')) return 'الأذان المصري';
  return voice.muezzinAr.replace(/^الشيخ\s+/, '');
}

const CrescentStarSvg: React.FC<{className?: string}> = ({className = 'w-6 h-6'}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <path
      d="M19.5 4.2A11.8 11.8 0 1 0 28 21.8a9.4 9.4 0 0 1-11.2-9.2c0-3.3 1.7-6.3 4.3-8.1-.5-.2-1.1-.3-1.6-.3Z"
      fill="#F6D365"
    />
    <path
      d="M23 9.2l1.1 2.3 2.5.4-1.8 1.8.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.8 2.5-.4L23 9.2Z"
      fill="#F6D365"
    />
  </svg>
);

const MosqueBannerSvg: React.FC<{className?: string; color?: string}> = ({
  className = 'w-5 h-5',
  color = 'currentColor',
}) => (
  <svg viewBox="0 0 36 32" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 28V12l2-4 2 4v16H4Zm24 0V12l2-4 2 4v16h-4ZM10 28V18c0-4.2 3.5-7.4 8-10 4.5 2.6 8 5.8 8 10v10H10Zm6.5 0v-5.5a1.5 1.5 0 0 1 3 0V28h-3Z"
      fill={color}
      opacity="0.92"
    />
    <path d="M18 3v5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="18" cy="2.6" r="1.4" fill={color} />
  </svg>
);

const PrayerRowIcon: React.FC<{prayer: PrayerKey}> = ({prayer}) => {
  switch (prayer) {
    case 'fajr':
      return <MosqueBannerSvg className="h-6 w-6 shrink-0 text-[#F6D365]" />;
    case 'dhuhr':
      return (
        <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6 shrink-0" aria-hidden="true">
          <circle cx="14" cy="14" r="5" stroke="#F6D365" strokeWidth="2" />
          <path
            d="M14 3v3M14 22v3M3 14h3M22 14h3M6.2 6.2l2.1 2.1M19.7 19.7l2.1 2.1M21.8 6.2l-2.1 2.1M8.3 19.7l-2.1 2.1"
            stroke="#F6D365"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'asr':
      return (
        <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6 shrink-0" aria-hidden="true">
          <circle cx="11" cy="12" r="4" stroke="#F6D365" strokeWidth="1.8" />
          <path
            d="M11 4.5V6M4.5 12H6M6.4 7.4l1.1 1.1M15.6 7.4l-1.1 1.1"
            stroke="#F6D365"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M9 21h11a3.5 3.5 0 0 0 .5-6.95A4.8 4.8 0 0 0 11 14a3.5 3.5 0 0 0-2 7Z"
            fill="#0F2D22"
            stroke="#F6D365"
            strokeWidth="1.7"
          />
        </svg>
      );
    case 'maghrib':
      return (
        <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6 shrink-0" aria-hidden="true">
          <path
            d="M4 20h20M7 23.5h14"
            stroke="#F6D365"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M8.5 20a5.5 5.5 0 0 1 11 0"
            fill="#F6D365"
            fillOpacity="0.25"
            stroke="#F6D365"
            strokeWidth="1.8"
          />
          <path
            d="M14 7v3M7.5 10.5l2 2M20.5 10.5l-2 2M5 16h2M21 16h2"
            stroke="#F6D365"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'isha':
    default:
      return (
        <svg viewBox="0 0 28 28" fill="none" className="h-6 w-6 shrink-0" aria-hidden="true">
          <path
            d="M18.2 6.5A7.6 7.6 0 1 0 21.5 19a6.2 6.2 0 0 1-7.4-6c0-2.5 1.5-4.7 3.7-5.8.2-.2.3-.5.4-.7Z"
            stroke="#F6D365"
            strokeWidth="1.8"
            fill="#F6D365"
            fillOpacity="0.18"
          />
          <path
            d="M21.5 8l.6 1.3 1.4.2-1 .9.2 1.4-1.2-.6-1.2.6.2-1.4-1-.9 1.4-.2L21.5 8Z"
            fill="#F6D365"
          />
        </svg>
      );
  }
};

const GoldSwitch: React.FC<{
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}> = ({checked, onChange, ariaLabel}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onChange}
    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border p-1 transition-all duration-200 active:scale-95 ${
      checked
        ? 'border-[#F6D365]/90 bg-[#4A3B17]'
        : 'border-[#C9A227]/35 bg-[#1B3A2C]'
    }`}
  >
    <span
      className={`inline-block h-6 w-7 rounded-full shadow-md transition-transform duration-200 ${
        checked
          ? '-translate-x-5 bg-gradient-to-b from-[#FCE38A] to-[#D4A738]'
          : 'translate-x-0 bg-[#9EA79B]'
      }`}
    />
  </button>
);

const IslamicDividerSvg: React.FC = () => (
  <div className="my-2.5 flex items-center justify-center overflow-hidden border-y border-[#C9A227]/35 bg-[#0C261D]/70 py-1.5">
    <svg viewBox="0 0 360 28" className="h-6 w-full max-w-[360px]" aria-hidden="true">
      {Array.from({length: 11}).map((_, i) => {
        const cx = 18 + i * 32;
        return (
          <g key={cx} transform={`translate(${cx}, 14)`}>
            <rect
              x="-7"
              y="-7"
              width="14"
              height="14"
              fill="none"
              stroke="#C9A227"
              strokeOpacity="0.7"
              strokeWidth="0.9"
            />
            <rect
              x="-7"
              y="-7"
              width="14"
              height="14"
              transform="rotate(45)"
              fill="none"
              stroke="#F6D365"
              strokeOpacity="0.75"
              strokeWidth="0.9"
            />
            <circle cx="0" cy="0" r="1.7" fill="#F6D365" fillOpacity="0.85" />
          </g>
        );
      })}
    </svg>
  </div>
);

export const AdhanMuezzinView: React.FC<AdhanMuezzinViewProps> = ({
  now,
  location,
  onSelectLocation,
  onRequestGps,
  gpsLoading,
  settings,
  onUpdateSettings,
  onActivateAdhanEngine,
}) => {
  const [subScreen, setSubScreen] = useState<'main' | 'settings'>('main');
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [iqamahVoiceModalOpen, setIqamahVoiceModalOpen] = useState(false);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [voiceSearch, setVoiceSearch] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [showSettingsGuide, setShowSettingsGuide] = useState(false);
  const [permSnapshot, setPermSnapshot] =
    useState<RealPermissionSnapshot | null>(null);

  const [videoPreview, setVideoPreview] = useState<{
    prayerNameAr: string;
    voice: AdhanVoice;
    mode?: 'adhan' | 'iqamah' | 'dua';
  } | null>(null);
  const [test30Countdown, setTest30Countdown] = useState<number | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useHardwareBack(voiceModalOpen, () => setVoiceModalOpen(false));
  useHardwareBack(iqamahVoiceModalOpen, () => setIqamahVoiceModalOpen(false));
  useHardwareBack(cityPickerOpen, () => setCityPickerOpen(false));
  useHardwareBack(showSettingsGuide, () => setShowSettingsGuide(false));
  useHardwareBack(
    subScreen === 'settings' &&
      !voiceModalOpen &&
      !iqamahVoiceModalOpen &&
      !cityPickerOpen &&
      !showSettingsGuide,
    () => setSubScreen('main'),
  );

  useEffect(() => {
    let active = true;
    const sync = async () => {
      const snap = await readRealPermissionsSnapshot();
      if (active) setPermSnapshot(snap);
    };
    void sync();
    const unsub = subscribePermissionChanges(() => {
      void sync();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    return () => {
      previewAudioRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = window.setTimeout(() => setStatusToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [statusToast]);

  const timeFormat: '12' | '24' = settings.timeFormat || '12';
  const adhanVolume = settings.adhanVolume ?? 100;
  const iqamahVolume = settings.iqamahVolume ?? 100;
  const iqamahEnabled = settings.iqamahEnabled ?? true;
  const iqamahMinutes = Math.min(30, Math.max(5, settings.iqamahMinutes || 20));
  const qiyamEnabled = settings.qiyamEnabled ?? true;
  const qiyamTimeMode = settings.qiyamTimeMode || '2am';
  const autoLocationEnabled = settings.autoLocationEnabled ?? location.isGps;

  const selectedAdhanVoice = useMemo(
    () => resolveAdhanVoiceById(settings.preferredAdhan),
    [settings.preferredAdhan],
  );
  const selectedIqamahVoice = useMemo(
    () => resolveIqamahVoiceById(settings.preferredIqamah),
    [settings.preferredIqamah],
  );
  const selectedDuaVoice = useMemo(
    () => resolvePostAdhanDuaVoiceById(settings.preferredPostAdhanDua),
    [settings.preferredPostAdhanDua],
  );

  const offsets: PrayerOffsets = settings.prayerOffsets || DEFAULT_PRAYER_OFFSETS;

  const dailyData = useMemo(
    () =>
      computeDailyPrayerData(
        location.latitude,
        location.longitude,
        now,
        settings.calculationMethod,
        settings.madhab,
        offsets,
        Boolean(settings.dstEnabled),
        settings.customFajrAngle,
        settings.customIshaAngle,
      ),
    [
      location.latitude,
      location.longitude,
      now,
      settings.calculationMethod,
      settings.madhab,
      offsets,
      settings.dstEnabled,
      settings.customFajrAngle,
      settings.customIshaAngle,
    ],
  );

  const hijri = useMemo(() => getHijriParts(now), [now]);
  const clockParts = useMemo(() => {
    if (timeFormat === '24') {
      const c24 = formatClock24(now);
      return {digits: c24, period: now.getHours() >= 12 ? 'مساءً' : 'صباحاً'};
    }
    const c12 = formatClock12(now);
    return {
      digits: c12.time,
      period: c12.periodAr === 'م' ? 'مساءً' : 'صباحاً',
    };
  }, [now, timeFormat]);

  const hijriDateLine = useMemo(() => {
    const weekday = ARABIC_WEEKDAYS[now.getDay()] || '';
    return `${weekday}، ${hijri.day} ${hijri.monthNameAr} ${hijri.year} هـ`;
  }, [now, hijri]);

  const gregorianDateLine = useMemo(() => {
    const monthName = ARABIC_GREG_MONTHS[now.getMonth()] || '';
    return `${now.getDate()} ${monthName} ${now.getFullYear()} م`;
  }, [now]);

  const fivePrayerItems = useMemo(() => {
    return FIVE_PRAYERS.map((p) => {
      const found = dailyData.schedule.find((s) => s.key === p.key);
      const isEnabled =
        (settings.enabledPrayers?.[p.key] ?? true) &&
        (settings.perPrayerAlertMode?.[p.key] || 'audio') !== 'off';
      return {
        ...p,
        item: found,
        formatted: found
          ? timeFormat === '24'
            ? formatTime24(found.time)
            : formatTime12(found.time).replace(/\s*[صم]$/, '')
          : '--:--',
        isNext: Boolean(found?.isNext),
        isEnabled,
      };
    });
  }, [dailyData.schedule, settings.enabledPrayers, settings.perPrayerAlertMode, timeFormat]);

  const nextPrayerInfo = useMemo(() => {
    const nextItem =
      dailyData.schedule.find((s) => s.isNext && s.key !== 'sunrise') ||
      dailyData.schedule.find((s) => s.isNext) ||
      dailyData.schedule[0];
    const nextTimeStr = nextItem
      ? timeFormat === '24'
        ? formatTime24(nextItem.time)
        : formatTime12(nextItem.time).replace(/\s*[صم]$/, '')
      : '--:--';
    return {
      nameAr: nextItem?.nameAr || 'الفجر',
      timeStr: nextTimeStr,
      countdown: formatCountdown(dailyData.nextPrayer.remainingMs),
    };
  }, [dailyData, timeFormat]);

  useEffect(() => {
    if (test30Countdown === null) return;
    if (test30Countdown <= 0) {
      setTest30Countdown(null);
      setVideoPreview({
        prayerNameAr: `اختبار الأذان — ${nextPrayerInfo.nameAr}`,
        voice: selectedAdhanVoice,
        mode: 'adhan',
      });
      return;
    }
    const timer = window.setTimeout(() => {
      setTest30Countdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [test30Countdown, nextPrayerInfo.nameAr, selectedAdhanVoice]);

  // Strictly bundled local Adhan audio files inside the app (100% offline, zero external URLs)
  const allSelectableVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    if (!q) return LOCAL_ADHAN_VOICES;
    return LOCAL_ADHAN_VOICES.filter(
      (v) =>
        v.nameAr.toLowerCase().includes(q) ||
        v.muezzinAr.toLowerCase().includes(q) ||
        v.locationAr.toLowerCase().includes(q),
    );
  }, [voiceSearch]);

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return PRESET_CITIES;
    return PRESET_CITIES.filter(
      (c) =>
        c.city.toLowerCase().includes(q) || c.country.toLowerCase().includes(q),
    );
  }, [citySearch]);

  const stopPreviewAudio = () => {
    previewAudioRef.current?.pause();
    setPlayingId(null);
  };

  const toggleVoicePreview = async (
    voice: AdhanVoice,
    volPercent: number,
  ) => {
    if (playingId === voice.id) {
      stopPreviewAudio();
      return;
    }
    try {
      setSessionAudioUnlocked(true);
      if (!previewAudioRef.current) {
        previewAudioRef.current = new Audio();
      }
      const el = previewAudioRef.current;
      el.pause();
      el.volume = Math.max(0.05, Math.min(1, volPercent / 100));
      const playableUrl = await resolveOfflinePlayableUrl(voice.url);
      el.src = playableUrl;
      el.onended = () => setPlayingId(null);
      el.onerror = async () => {
        if (voice.fallbackUrl) {
          try {
            el.src = await resolveOfflinePlayableUrl(voice.fallbackUrl);
            await el.play();
            setPlayingId(voice.id);
            return;
          } catch {
            // ignore
          }
        }
        setPlayingId(null);
      };
      await el.play();
      setPlayingId(voice.id);
    } catch {
      setPlayingId(null);
    }
  };

  const handleToggleSinglePrayer = (key: TrackablePrayer) => {
    setSessionAudioUnlocked(true);
    onUpdateSettings((prev) => {
      const currentEnabled = prev.enabledPrayers?.[key] ?? true;
      const nextEnabled = !currentEnabled;
      return {
        ...prev,
        enabledPrayers: {
          ...prev.enabledPrayers,
          [key]: nextEnabled,
        },
        perPrayerAlertMode: {
          fajr: prev.perPrayerAlertMode?.fajr || 'audio',
          sunrise: prev.perPrayerAlertMode?.sunrise || 'silent',
          dhuhr: prev.perPrayerAlertMode?.dhuhr || 'audio',
          asr: prev.perPrayerAlertMode?.asr || 'audio',
          maghrib: prev.perPrayerAlertMode?.maghrib || 'audio',
          isha: prev.perPrayerAlertMode?.isha || 'audio',
          [key]: nextEnabled ? 'audio' : 'off',
        },
      };
    });
  };

  // Real Activation Button: requests the 5 Adhan permissions + saves GPS location once + arms exact offline Adhan alarms
  const handleActivateAdhanButton = async () => {
    setSessionAudioUnlocked(true);
    setActivating(true);
    try {
      onUpdateSettings((prev) => ({
        ...prev,
        adhanEnabled: true,
        calculationMethod: prev.calculationMethod || 'Egyptian',
        backgroundAlertsEnabled: true,
        lockScreenKeepAlive: true,
        enabledPrayers: {
          fajr: true,
          dhuhr: true,
          asr: true,
          maghrib: true,
          isha: true,
        },
        perPrayerAlertMode: {
          fajr: 'audio',
          sunrise: prev.perPrayerAlertMode?.sunrise || 'silent',
          dhuhr: 'audio',
          asr: 'audio',
          maghrib: 'audio',
          isha: 'audio',
        },
      }));

      void cacheAudioUrl(selectedAdhanVoice.url);
      if (selectedAdhanVoice.fallbackUrl) {
        void cacheAudioUrl(selectedAdhanVoice.fallbackUrl);
      }
      void cacheAudioUrl(selectedIqamahVoice.url);

      let snap: RealPermissionSnapshot;
      if (onActivateAdhanEngine) {
        await onActivateAdhanEngine();
        snap = await readRealPermissionsSnapshot();
      } else {
        const onGpsCoords = (coords: {latitude: number; longitude: number}) => {
          const nearest = findNearestCity(coords.latitude, coords.longitude);
          onSelectLocation({
            latitude: coords.latitude,
            longitude: coords.longitude,
            city: nearest.city,
            country: nearest.country,
            isGps: true,
          });
          onUpdateSettings((prev) => ({
            ...prev,
            calculationMethod: 'Egyptian',
            autoLocationEnabled: true,
          }));
        };
        snap = await requestAdhanCorePermissions({onGpsCoords});
        await captureLocationOnceIfNeeded(onGpsCoords);
      }
      setPermSnapshot(snap);

      precomputeMonthlyPrayerCache(
        location.latitude,
        location.longitude,
        settings.calculationMethod || 'Egyptian',
        settings.madhab,
        offsets,
        location.city,
        30,
        Boolean(settings.dstEnabled),
      );

      if (snap.notifications.status === 'denied') {
        setStatusToast(
          'تم تشغيل منبه الأذان — يرجى السماح بالإشعارات من إعدادات الجهاز ليظهر التنبيه كاملاً',
        );
      } else {
        setStatusToast('تم تفعيل الأذان الدقيق وصوت المؤذن الكامل بدون إنترنت ✓');
      }
    } finally {
      setActivating(false);
    }
  };

  const handleRequestSinglePermission = async (key: AppPermissionKey) => {
    setSessionAudioUnlocked(true);
    if (key === 'location') {
      onRequestGps();
    }
    const status = await requestPermissionByKey(key, (coords) => {
      markLocationSavedOnce();
      const nearest = findNearestCity(coords.latitude, coords.longitude);
      onSelectLocation({
        latitude: coords.latitude,
        longitude: coords.longitude,
        city: nearest.city,
        country: nearest.country,
        isGps: true,
      });
    });
    const snap = await readRealPermissionsSnapshot();
    setPermSnapshot(snap);
    if (status === 'granted') {
      setStatusToast('تم تفعيل الإذن بنجاح ✓');
    } else if (status === 'unsupported') {
      setStatusToast('هذا الإذن تلقائي ومفعّل على نظامك ✓');
    }
  };

  const handleRequestAllPermissionsFromSettings = async () => {
    setSessionAudioUnlocked(true);
    setActivating(true);
    try {
      const snap = await requestAdhanCorePermissions({
        onGpsCoords: (coords) => {
          const nearest = findNearestCity(coords.latitude, coords.longitude);
          onSelectLocation({
            latitude: coords.latitude,
            longitude: coords.longitude,
            city: nearest.city,
            country: nearest.country,
            isGps: true,
          });
        },
      });
      setPermSnapshot(snap);
      setStatusToast('تم تحديث أذونات الأذان الخمسة بنجاح ✓');
    } finally {
      setActivating(false);
    }
  };

  const handleTestLiveAdhanAndNotification = async () => {
    setSessionAudioUnlocked(true);
    const title = `🕌 حان الآن وقت ${nextPrayerInfo.nameAr}`;
    const body = `المؤذن: ${selectedAdhanVoice.muezzinAr} • ${location.city}`;
    const sentNative = await triggerBrandedNativeNotification(
      title,
      body,
      `test-adhan-${Date.now()}`,
      selectedAdhanVoice.url,
    );
    if (
      !sentNative &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
        });
      } catch {
        // ignore
      }
    }
    setVideoPreview({
      prayerNameAr: `صلاة ${nextPrayerInfo.nameAr}`,
      voice: selectedAdhanVoice,
      mode: 'adhan',
    });
    setStatusToast('تم إرسال إشعار تجريبي وتشغيل صوت الأذان ✓');
  };

  const handleScheduleTestAdhan30s = async () => {
    setSessionAudioUnlocked(true);
    const currentSnap = await readRealPermissionsSnapshot();
    if (!currentSnap.notifications.granted) {
      const updatedSnap = await requestAdhanCorePermissions();
      setPermSnapshot(updatedSnap);
    }
    void cacheAudioUrl(selectedAdhanVoice.url);
    if (selectedAdhanVoice.fallbackUrl) {
      void cacheAudioUrl(selectedAdhanVoice.fallbackUrl);
    }
    await scheduleTestAdhanIn30Seconds({
      prayerName: nextPrayerInfo.nameAr,
      voiceId: selectedAdhanVoice.id,
      audioUrl: selectedAdhanVoice.url,
      volume: (settings.adhanVolume ?? 100) / 100,
      delaySeconds: 30,
    });
    setTest30Countdown(30);
    setStatusToast(
      'تم جدولة منبه الأذان بعد 30 ثانية — أقفل التطبيق أو الشاشة وسيرن صوت الأذان الكامل ✓',
    );
  };

  const handleToggleIqamah20 = () => {
    setSessionAudioUnlocked(true);
    onUpdateSettings((prev) => {
      const next = !(prev.iqamahEnabled ?? true);
      return {
        ...prev,
        iqamahEnabled: next,
        iqamahMinutes: prev.iqamahMinutes || 20,
      };
    });
    setStatusToast(
      !iqamahEnabled
        ? `تم تفعيل الإقامة بعد ${iqamahMinutes} دقيقة ✓`
        : 'تم إيقاف تنبيه الإقامة',
    );
  };

  const handleToggleQiyam2Am = () => {
    setSessionAudioUnlocked(true);
    onUpdateSettings((prev) => {
      const next = !(prev.qiyamEnabled ?? true);
      return {
        ...prev,
        qiyamEnabled: next,
        qiyamTimeMode: '2am',
      };
    });
    setStatusToast(
      !qiyamEnabled
        ? 'تم تفعيل تنبيه قيام الليل الساعة 2:00 بالليل ✓'
        : 'تم إيقاف تنبيه قيام الليل',
    );
  };

  const handleToggleAutoLocation = async () => {
    const nextVal = !autoLocationEnabled;
    onUpdateSettings((prev) => ({
      ...prev,
      autoLocationEnabled: nextVal,
    }));
    if (nextVal) {
      const res = await requestRealLocationPermission();
      onRequestGps();
      const snap = await readRealPermissionsSnapshot();
      setPermSnapshot(snap);
      if (res === 'denied') {
        setStatusToast('يمكنك اختيار مدينتك يدوياً أو السماح بالموقع من إعدادات الجهاز');
      }
    }
  };

  const handleSaveSettings = () => {
    setSessionAudioUnlocked(true);
    precomputeMonthlyPrayerCache(
      location.latitude,
      location.longitude,
      settings.calculationMethod,
      settings.madhab,
      offsets,
      location.city,
      30,
      Boolean(settings.dstEnabled),
    );
    void cacheAudioUrl(selectedAdhanVoice.url);
    void cacheAudioUrl(selectedIqamahVoice.url);
    setStatusToast('تم حفظ إعدادات الأذان وتحديث المواعيد ✓');
    stopPreviewAudio();
    setSubScreen('main');
  };

  const locationSavedOnce = hasSavedLocationOnce() || location.isGps;
  const bootReady = isLocalBootPersistenceReady() || settings.adhanEnabled;
  const backgroundReady = Boolean(
    settings.backgroundAlertsEnabled && settings.lockScreenKeepAlive,
  );

  const adhanFivePermissionsList: Array<{
    id: 'notifications' | 'exactAlarm' | 'battery' | 'boot' | 'background';
    permKey?: AppPermissionKey;
    title: string;
    subtitle: string;
    androidOnly: boolean;
    granted: boolean;
    status?: RealPermissionStatus;
    icon: React.ReactNode;
  }> = [
    {
      id: 'notifications',
      permKey: 'notifications',
      title: '١. الإشعارات',
      subtitle: 'تنبيهات الأذان الفورية حتى مع إغلاق التطبيق',
      androidOnly: false,
      granted: Boolean(permSnapshot?.notifications.granted),
      status: permSnapshot?.notifications.status,
      icon: <BellRing className="h-4 w-4 text-[#F6D365]" />,
    },
    {
      id: 'exactAlarm',
      permKey: 'exactAlarm',
      title: '٢. المنبه الدقيق',
      subtitle: 'منبه نظام حقيقي للصلوات الخمس في الثانية المحددة',
      androidOnly: true,
      granted:
        Boolean(permSnapshot?.exactAlarm.granted) ||
        (!isNativeCapacitorAndroid() && permSnapshot?.exactAlarm.status === 'unsupported'),
      status: permSnapshot?.exactAlarm.status,
      icon: <AlarmClock className="h-4 w-4 text-[#F6D365]" />,
    },
    {
      id: 'battery',
      permKey: 'battery',
      title: '٣. تجاهل تحسين البطارية',
      subtitle: 'استمرار منبه الأذان وصوته عند قفل الشاشة وتوفير الطاقة',
      androidOnly: true,
      granted:
        Boolean(permSnapshot?.battery.granted) ||
        (!isNativeCapacitorAndroid() && permSnapshot?.battery.status === 'unsupported'),
      status: permSnapshot?.battery.status,
      icon: <BatteryCharging className="h-4 w-4 text-[#F6D365]" />,
    },
    {
      id: 'boot',
      title: '٤. التشغيل بعد إعادة التشغيل',
      subtitle: 'إعادة جدولة منبهات الأذان تلقائياً بعد غلق الموبايل وفتحه',
      androidOnly: false,
      granted: bootReady,
      status: bootReady ? 'granted' : 'prompt',
      icon: <RotateCcw className="h-4 w-4 text-[#F6D365]" />,
    },
    {
      id: 'background',
      title: '٥. العمل في الخلفية',
      subtitle: 'تشغيل صوت الأذان الكامل من داخل التطبيق حتى لو مقفول',
      androidOnly: false,
      granted: backgroundReady,
      status: backgroundReady ? 'granted' : 'prompt',
      icon: <ShieldCheck className="h-4 w-4 text-[#F6D365]" />,
    },
  ];

  const getPermBadgeText = (status: RealPermissionStatus | undefined, androidOnly: boolean) => {
    if (status === 'granted') return 'مفعل ✓';
    if (status === 'denied') return 'الإعدادات';
    if (status === 'unsupported' && androidOnly && !isNativeCapacitorAndroid()) {
      return 'مفعل ✓';
    }
    return 'فعّل';
  };

  return (
    <div
      dir="rtl"
      className="relative min-h-full w-full overflow-x-hidden bg-gradient-to-b from-[#0A2219] via-[#0D2B20] to-[#081A13] px-3.5 pb-6 pt-3 text-white"
    >
      {/* Subtle gold geometric star accents (no phone frame, no battery/network bar) */}
      <svg
        viewBox="0 0 400 180"
        className="pointer-events-none absolute inset-x-0 top-0 h-44 w-full opacity-25"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <g stroke="#C9A227" strokeWidth="0.6" fill="none">
          <polygon points="0,0 75,30 35,90" />
          <polygon points="400,0 325,30 365,90" />
          <line x1="0" y1="45" x2="110" y2="0" />
          <line x1="400" y1="45" x2="290" y2="0" />
          <circle cx="38" cy="36" r="24" strokeOpacity="0.4" />
          <circle cx="362" cy="36" r="24" strokeOpacity="0.4" />
        </g>
      </svg>

      {statusToast && (
        <div
          role="status"
          className="relative z-20 mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#F6D365]/75 bg-[#123528] px-3 py-2 text-xs font-bold text-[#FCE38A] shadow-lg"
        >
          <span>{statusToast}</span>
          <button
            type="button"
            onClick={() => setStatusToast(null)}
            aria-label="إغلاق الرسالة"
            className="text-[#FCE38A]/80"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {subScreen === 'main' ? (
        <div className="relative z-10 mx-auto max-w-md space-y-3.5">
          {/* ==================== HEADER ==================== */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSubScreen('settings')}
              aria-label="إعدادات الأذان"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#C9A227]/55 bg-[#123226]/90 px-2.5 text-xs font-bold text-[#F6D365] transition active:scale-95"
            >
              <Settings className="h-4 w-4" />
              <span>الإعدادات</span>
            </button>

            <div className="flex items-center justify-center gap-2">
              <h1 className="text-[22px] font-extrabold tracking-tight text-[#F6D365] sm:text-2xl">
                المؤذن الإلكتروني
              </h1>
              <CrescentStarSvg className="h-6 w-6 shrink-0" />
            </div>

            <button
              type="button"
              onClick={() =>
                setVideoPreview({
                  prayerNameAr: `صلاة ${nextPrayerInfo.nameAr}`,
                  voice: selectedAdhanVoice,
                  mode: 'adhan',
                })
              }
              aria-label="تجربة شاشة الأذان"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C9A227]/40 bg-[#123226]/80 px-2.5 text-[11px] font-bold text-[#E6DFC8] transition active:scale-95"
            >
              <Play className="h-3.5 w-3.5 text-[#F6D365]" />
              <span>معاينة</span>
            </button>
          </div>

          {/* ==================== HERO CLOCK + DATE + NEXT PRAYER ==================== */}
          <section className="relative overflow-hidden rounded-[22px] border-[1.5px] border-[#C9A227]/80 bg-gradient-to-b from-[#133529] to-[#0D281F] shadow-[0_14px_34px_rgba(0,0,0,0.42)]">
            {/* Gold Corner Filigree */}
            <svg
              viewBox="0 0 36 36"
              className="pointer-events-none absolute right-2 top-2 h-7 w-7 text-[#F6D365]/65"
              fill="none"
              aria-hidden="true"
            >
              <path d="M34 2H2v32" stroke="currentColor" strokeWidth="1.2" />
              <path d="M28 7H7v21" stroke="currentColor" strokeWidth="0.7" />
            </svg>
            <svg
              viewBox="0 0 36 36"
              className="pointer-events-none absolute left-2 top-2 h-7 w-7 text-[#F6D365]/65"
              fill="none"
              aria-hidden="true"
            >
              <path d="M2 2h32v32" stroke="currentColor" strokeWidth="1.2" />
              <path d="M8 7h21v21" stroke="currentColor" strokeWidth="0.7" />
            </svg>

            <div className="px-4 pb-4 pt-4 text-center">
              <div
                dir="ltr"
                className="font-mono-num text-[56px] font-extrabold leading-none tracking-tight text-[#F6D365] drop-shadow-[0_2px_10px_rgba(246,211,101,0.22)]"
              >
                {clockParts.digits}
              </div>
              <p className="mt-1 text-xl font-bold text-[#F3DB8E]">
                {clockParts.period}
              </p>

              <p className="mt-2.5 text-[15px] font-bold text-[#EAE2CC]">
                {hijriDateLine}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#D6CEB8]/90">
                {gregorianDateLine}
              </p>
            </div>

            {/* Bottom Gold Strip */}
            <div className="flex items-center justify-center gap-2 bg-gradient-to-l from-[#F6D365] via-[#E5BA4A] to-[#D4A738] px-3 py-2 text-[#0B231A]">
              <MosqueBannerSvg className="h-5 w-5 shrink-0 text-[#0B231A]" />
              <span className="text-[14px] font-extrabold sm:text-[15px]">
                الصلاة القادمة: {nextPrayerInfo.nameAr} —{' '}
                <span dir="ltr" className="font-mono-num">
                  {nextPrayerInfo.timeStr}
                </span>
              </span>
              <span
                dir="ltr"
                className="font-mono-num rounded-full bg-[#0B231A]/15 px-2 py-0.5 text-[11px] font-extrabold text-[#0B231A]"
              >
                {nextPrayerInfo.countdown}
              </span>
            </div>
          </section>

          {/* ==================== OFFLINE LOCATION + EGYPTIAN AUTHORITY BAR ==================== */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C9A227]/45 bg-[#102E23]/95 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[#F6D365]" />
              <div className="min-w-0">
                <p className="truncate font-extrabold text-[#FCE38A]">
                  {location.city}، {location.country}
                  {locationSavedOnce ? ' (موقع محفوظ ✓)' : ''}
                </p>
                <p className="flex items-center gap-1 truncate text-[10px] font-semibold text-[#D6CEB8]/90">
                  <WifiOff className="h-3 w-3 shrink-0 text-[#F6D365]" />
                  <span>حساب محلي بدون نت • الهيئة المصرية العامة للمساحة</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCitySearch('');
                setCityPickerOpen(true);
              }}
              className="shrink-0 rounded-xl border border-[#C9A227]/50 bg-[#0B2219] px-2.5 py-1 text-[11px] font-bold text-[#F6D365] active:scale-95"
            >
              تغيير
            </button>
          </div>

          {/* ==================== PRAYER TIMES HEADER ==================== */}
          <div className="flex items-center justify-between px-1 pt-1">
            <h2 className="text-[20px] font-extrabold text-[#F6D365]">
              أوقات الصلوات الخمس
            </h2>
            <span className="text-xs font-bold text-[#E6DFC8]/85">
              تفعيل منبه الصوت
            </span>
          </div>

          {/* ==================== 5 PRAYERS LIST ==================== */}
          <div className="space-y-2.5">
            {fivePrayerItems.map((item) => (
              <div
                key={item.key}
                className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 transition-all ${
                  item.isNext
                    ? 'border-[#F6D365]/85 bg-[#153B2D] shadow-[0_0_16px_rgba(246,211,101,0.14)]'
                    : 'border-[#C9A227]/45 bg-[#113125]/95'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setVideoPreview({
                      prayerNameAr: `صلاة ${item.nameAr}`,
                      voice: resolveAdhanVoiceById(
                        settings.perPrayerAdhan?.[item.key] ||
                          settings.preferredAdhan,
                      ),
                      mode: 'adhan',
                    })
                  }
                  className="flex items-center gap-3 text-right active:opacity-80"
                >
                  <PrayerRowIcon prayer={item.key} />
                  <span className="text-[18px] font-extrabold text-white">
                    {item.nameAr}
                  </span>
                </button>

                <div className="flex items-center gap-3.5">
                  <span
                    dir="ltr"
                    className="font-mono-num text-[18px] font-extrabold text-white"
                  >
                    {item.formatted}
                  </span>
                  <GoldSwitch
                    checked={item.isEnabled}
                    onChange={() => handleToggleSinglePrayer(item.key)}
                    ariaLabel={`تفعيل أو إيقاف تنبيه صلاة ${item.nameAr}`}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* ==================== 3 ACTION BUTTONS BELOW PRAYERS ==================== */}
          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
            <button
              type="button"
              disabled={activating}
              onClick={() => void handleActivateAdhanButton()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#FCE38A] bg-gradient-to-l from-[#F6D365] via-[#E5BA4A] to-[#D4A738] px-3 py-2.5 text-sm font-extrabold text-[#0B231A] shadow-[0_8px_22px_rgba(212,167,56,0.28)] transition active:scale-[0.98] disabled:opacity-70"
            >
              <span>
                {activating
                  ? 'جاري طلب الأذونات...'
                  : 'تشغيل الأذان'}
              </span>
              {settings.adhanEnabled &&
                permSnapshot?.notifications.granted && (
                  <Check className="h-4 w-4 shrink-0" />
                )}
            </button>

            <button
              type="button"
              onClick={handleToggleIqamah20}
              aria-pressed={iqamahEnabled}
              className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-extrabold transition active:scale-[0.98] ${
                iqamahEnabled
                  ? 'border-[#F6D365] bg-[#174231] text-[#F6D365]'
                  : 'border-[#C9A227]/45 bg-[#102C21] text-[#E6DFC8]/80'
              }`}
            >
              <span>الإقامة بعد {iqamahMinutes} دقيقة</span>
              {iqamahEnabled && <Check className="h-4 w-4 shrink-0" />}
            </button>

            <button
              type="button"
              onClick={handleToggleQiyam2Am}
              aria-pressed={qiyamEnabled}
              className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-extrabold transition active:scale-[0.98] ${
                qiyamEnabled
                  ? 'border-[#F6D365] bg-[#174231] text-[#F6D365]'
                  : 'border-[#C9A227]/45 bg-[#102C21] text-[#E6DFC8]/80'
              }`}
            >
              <span>قيام الليل 2 بالليل</span>
              {qiyamEnabled && <Check className="h-4 w-4 shrink-0" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleScheduleTestAdhan30s()}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F6D365]/75 bg-[#123528] px-4 py-2.5 text-sm font-extrabold text-[#FCE38A] shadow-md transition active:scale-[0.98]"
          >
            <AlarmClock className="h-4 w-4 shrink-0 text-[#F6D365]" />
            <span>
              {test30Countdown !== null
                ? `سيرن منبه الأذان خلال ${test30Countdown} ثانية (يمكنك إغلاق التطبيق)`
                : 'جرب الاذان بعد 30 ثانية'}
            </span>
          </button>

          {/* ==================== 5 ADHAN PERMISSIONS PANEL (ON MAIN ADHAN SECTION) ==================== */}
          <section className="rounded-2xl border border-[#C9A227]/50 bg-[#102E23]/95 p-3 shadow-lg">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#F6D365]" />
                <h3 className="text-xs font-extrabold text-[#F6D365]">
                  أذونات منبه الأذان الدقيق
                </h3>
              </div>
              <span className="text-[10px] font-bold text-[#D6CEB8]/80">
                تُطلب عند تشغيل الأذان
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {adhanFivePermissionsList.map((perm) => (
                <div
                  key={perm.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/30 bg-[#0C241B] px-2.5 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0">{perm.icon}</span>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-extrabold text-white">
                        {perm.title}
                      </p>
                      <p className="truncate text-[10px] text-[#D6CEB8]/75">
                        {perm.subtitle}
                      </p>
                    </div>
                  </div>
                  {perm.permKey ? (
                    <button
                      type="button"
                      onClick={() => void handleRequestSinglePermission(perm.permKey!)}
                      className={`min-h-[28px] shrink-0 rounded-lg px-2 text-[10px] font-extrabold transition active:scale-95 ${
                        perm.granted
                          ? 'border border-emerald-400/50 bg-emerald-900/50 text-emerald-200'
                          : 'bg-[#F6D365] text-[#0B231A]'
                      }`}
                    >
                      {getPermBadgeText(perm.status, perm.androidOnly)}
                    </button>
                  ) : (
                    <span
                      className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-extrabold ${
                        perm.granted
                          ? 'border border-emerald-400/50 bg-emerald-900/50 text-emerald-200'
                          : 'bg-[#F6D365]/20 text-[#F6D365]'
                      }`}
                    >
                      {perm.granted ? 'مفعل ✓' : 'عند التشغيل'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        /* ==================== ADHAN SETTINGS SCREEN ==================== */
        <div className="relative z-10 mx-auto max-w-md space-y-3">
          {/* Top Header Bar */}
          <div className="flex items-center justify-between rounded-2xl border border-[#C9A227]/45 bg-[#113125]/95 px-3 py-2.5">
            <button
              type="button"
              onClick={() => {
                stopPreviewAudio();
                setSubScreen('main');
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2 text-sm font-extrabold text-[#F6D365] transition active:scale-95"
            >
              <span>رجوع</span>
              <ArrowLeft className="h-4 w-4" />
            </button>

            <h1 className="font-quran text-2xl font-bold text-[#F6D365]">
              الإعدادات
            </h1>

            <div className="w-14" aria-hidden="true" />
          </div>

          <IslamicDividerSvg />

          {/* Card 1: Adhan Sound Settings */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-center gap-2 text-center">
              <h2 className="text-lg font-extrabold text-[#F6D365]">
                إعدادات الأذان
              </h2>
              <MosqueBannerSvg className="h-5 w-5 text-[#F6D365]" />
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#EFE9D6]">
                اختيار صوت الأذان
              </span>
              <button
                type="button"
                onClick={() => {
                  setVoiceSearch('');
                  setVoiceModalOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#C9A227]/75 bg-[#0C241B] px-3.5 py-1.5 text-xs font-extrabold text-[#F6D365] transition active:scale-95"
              >
                <ChevronDown className="h-4 w-4 shrink-0" />
                <span>صوت: {getShortVoiceLabel(selectedAdhanVoice)}</span>
              </button>
            </div>
          </section>

          {/* Card 2: Iqamah */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-center gap-2 text-center">
              <h2 className="text-lg font-extrabold text-[#F6D365]">الإقامة</h2>
              <Clock className="h-4 w-4 text-[#F6D365]" />
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-white">
                  الإقامة: {iqamahMinutes} دقيقة
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#D6CEB8]/90">
                  يبدأ الإقامة بعد الأذان بـ {iqamahMinutes} دقيقة
                </p>
              </div>
              <GoldSwitch
                checked={iqamahEnabled}
                onChange={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    iqamahEnabled: !(prev.iqamahEnabled ?? true),
                  }))
                }
                ariaLabel="تفعيل أو إيقاف الإقامة"
              />
            </div>

            {iqamahEnabled && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#C9A227]/25 pt-2.5">
                <div className="flex items-center gap-1">
                  {[10, 15, 20, 25, 30].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          iqamahMinutes: m,
                        }))
                      }
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                        iqamahMinutes === m
                          ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                          : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                      }`}
                    >
                      {m} د
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setIqamahVoiceModalOpen(true)}
                  className="rounded-lg border border-[#C9A227]/50 bg-[#0C241B] px-2.5 py-1 text-[11px] font-bold text-[#F6D365]"
                >
                  صوت الإقامة: {selectedIqamahVoice.muezzinAr.replace(/^الشيخ\s+/, '')}
                </button>
              </div>
            )}
          </section>

          {/* Card 3: Qiyam Al-Layl */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-center gap-2 text-center">
              <h2 className="text-lg font-extrabold text-[#F6D365]">
                قيام الليل
              </h2>
              <CrescentStarSvg className="h-4 w-4" />
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-white">
                  قيام الليل
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#D6CEB8]/90">
                  {qiyamTimeMode === '2am'
                    ? 'تنبيه الساعة 2:00 بالليل'
                    : 'تنبيه قبل أذان الفجر بـ 30 دقيقة'}
                </p>
              </div>
              <GoldSwitch
                checked={qiyamEnabled}
                onChange={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    qiyamEnabled: !(prev.qiyamEnabled ?? true),
                  }))
                }
                ariaLabel="تفعيل أو إيقاف قيام الليل"
              />
            </div>

            {qiyamEnabled && (
              <div className="mt-2.5 flex items-center gap-2 border-t border-[#C9A227]/25 pt-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      qiyamTimeMode: '2am',
                    }))
                  }
                  className={`flex-1 rounded-xl border py-1.5 text-xs font-bold transition ${
                    qiyamTimeMode === '2am'
                      ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                      : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                  }`}
                >
                  الساعة 2:00 بالليل
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      qiyamTimeMode: 'before_fajr',
                    }))
                  }
                  className={`flex-1 rounded-xl border py-1.5 text-xs font-bold transition ${
                    qiyamTimeMode === 'before_fajr'
                      ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                      : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                  }`}
                >
                  قبل الفجر بـ 30 دقيقة
                </button>
              </div>
            )}
          </section>

          {/* Card 4: Location */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-center gap-2 text-center">
              <h2 className="text-lg font-extrabold text-[#F6D365]">الموقع</h2>
              <MapPin className="h-4 w-4 text-[#F6D365]" />
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-white">تلقائي</p>
                <p className="mt-0.5 text-xs font-medium text-[#D6CEB8]/90">
                  {gpsLoading
                    ? 'جاري تحديد الموقع عبر GPS...'
                    : locationSavedOnce
                      ? `محفوظ مرة واحدة • ${location.city}، ${location.country}`
                      : `الموقع المختار • ${location.city}، ${location.country}`}
                </p>
              </div>
              <GoldSwitch
                checked={autoLocationEnabled}
                onChange={() => void handleToggleAutoLocation()}
                ariaLabel="تحديد الموقع تلقائياً"
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-[#C9A227]/25 pt-2">
              <button
                type="button"
                onClick={() => onRequestGps()}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#F6D365]"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>تحديث GPS الآن</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCitySearch('');
                  setCityPickerOpen(true);
                }}
                className="text-xs font-bold text-[#E6DFC8] underline underline-offset-4"
              >
                اختيار مدينة يدوياً
              </button>
            </div>
          </section>

          {/* Card 5: Volume Controls */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-center gap-2 text-center">
              <h2 className="text-lg font-extrabold text-[#F6D365]">
                التحكم بالصوت
              </h2>
              <Volume2 className="h-4 w-4 text-[#F6D365]" />
            </div>

            <div className="mt-3 space-y-3.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    مستوى صوت الأذان
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono-num text-xs font-bold text-[#F6D365]"
                  >
                    {adhanVolume}%
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Volume2 className="h-4 w-4 shrink-0 text-[#F6D365]" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={adhanVolume}
                    aria-label="مستوى صوت الأذان"
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateSettings((prev) => ({...prev, adhanVolume: val}));
                      if (previewAudioRef.current) {
                        previewAudioRef.current.volume = Math.max(
                          0,
                          Math.min(1, val / 100),
                        );
                      }
                    }}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#3A4D3E] accent-[#F6D365]"
                  />
                  <Volume2 className="h-4 w-4 shrink-0 text-[#F6D365]/75" />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    مستوى صوت الإقامة
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono-num text-xs font-bold text-[#F6D365]"
                  >
                    {iqamahVolume}%
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Volume2 className="h-4 w-4 shrink-0 text-[#F6D365]" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={iqamahVolume}
                    aria-label="مستوى صوت الإقامة"
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateSettings((prev) => ({
                        ...prev,
                        iqamahVolume: val,
                      }));
                    }}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#3A4D3E] accent-[#F6D365]"
                  />
                  <Volume2 className="h-4 w-4 shrink-0 text-[#F6D365]/75" />
                </div>
              </div>
            </div>
          </section>

          {/* Card 6: The 5 Adhan Permissions (Requested inside Adhan section on activation) */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-center gap-2 text-center">
              <h2 className="text-lg font-extrabold text-[#F6D365]">
                أذونات الأذان الخمسة
              </h2>
              <ShieldCheck className="h-4 w-4 text-[#F6D365]" />
            </div>
            <p className="mt-1 text-center text-[11px] font-medium text-[#D6CEB8]/90">
              لتشغيل منبه الأذان بصوت المؤذن الكامل من داخل التطبيق حتى مع إغلاقه أو إعادة تشغيل الهاتف
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={activating}
                onClick={() => void handleRequestAllPermissionsFromSettings()}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-[#F6D365] to-[#D4A738] px-2.5 text-xs font-extrabold text-[#0B231A] active:scale-95 disabled:opacity-70"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>تفعيل الأذونات</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsGuide(true)}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#C9A227]/55 bg-[#0C241B] px-2.5 text-xs font-extrabold text-[#F6D365] active:scale-95"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>إعدادات الجهاز</span>
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {adhanFivePermissionsList.map((perm) => {
                const badgeText = perm.permKey
                  ? getPermBadgeText(perm.status, perm.androidOnly)
                  : perm.granted
                    ? 'مفعل ✓'
                    : 'تلقائي';
                return (
                  <div
                    key={perm.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/35 bg-[#0C241B] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0">{perm.icon}</span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-white">
                          {perm.title}
                        </p>
                        <p className="truncate text-[10px] text-[#D6CEB8]/80">
                          {perm.subtitle}
                        </p>
                      </div>
                    </div>
                    {perm.permKey ? (
                      <button
                        type="button"
                        onClick={() => void handleRequestSinglePermission(perm.permKey!)}
                        className={`min-h-[32px] shrink-0 rounded-lg px-2.5 text-[11px] font-extrabold transition active:scale-95 ${
                          perm.granted
                            ? 'border border-emerald-400/50 bg-emerald-900/50 text-emerald-200'
                            : 'bg-[#F6D365] text-[#0B231A]'
                        }`}
                      >
                        {badgeText}
                      </button>
                    ) : (
                      <span
                        className={`min-h-[32px] shrink-0 inline-flex items-center rounded-lg px-2.5 text-[11px] font-extrabold ${
                          perm.granted
                            ? 'border border-emerald-400/50 bg-emerald-900/50 text-emerald-200'
                            : 'bg-[#F6D365]/20 text-[#F6D365]'
                        }`}
                      >
                        {badgeText}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Card 7: Muezzin Master Controls, Calculation Method & Live Test */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-white">
                  تفعيل المؤذن التلقائي
                </p>
                <p className="text-[11px] text-[#D6CEB8]/85">
                  تشغيل صوت الأذان والإشعارات لجميع الصلوات المفعّلة
                </p>
              </div>
              <GoldSwitch
                checked={settings.adhanEnabled}
                onChange={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    adhanEnabled: !prev.adhanEnabled,
                  }))
                }
                ariaLabel="تفعيل أو إيقاف المؤذن التلقائي"
              />
            </div>

            <div className="border-t border-[#C9A227]/25 pt-2.5">
              <p className="mb-2 text-xs font-extrabold text-[#F6D365]">
                طريقة حساب المواقيت
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {id: 'Egyptian', label: 'الهيئة المصرية'},
                    {id: 'UmmAlQura', label: 'أم القرى (مكة)'},
                    {id: 'MuslimWorldLeague', label: 'رابطة العالم الإسلامي'},
                    {id: 'NorthAmerica', label: 'أمريكا الشمالية (ISNA)'},
                  ] as Array<{id: CalculationMethodId; label: string}>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        calculationMethod: m.id,
                      }))
                    }
                    className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold transition ${
                      settings.calculationMethod === m.id
                        ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                        : 'border-[#C9A227]/35 bg-[#0C241B] text-[#E6DFC8]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleTestLiveAdhanAndNotification()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#F6D365]/75 bg-[#153D2E] px-3 text-xs font-extrabold text-[#F6D365] active:scale-95"
              >
                <Play className="h-4 w-4" />
                <span>تجربة الأذان الآن</span>
              </button>
              <button
                type="button"
                onClick={() => void handleScheduleTestAdhan30s()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#FCE38A] bg-[#1D4B38] px-3 text-xs font-extrabold text-[#FCE38A] active:scale-95"
              >
                <AlarmClock className="h-4 w-4" />
                <span>
                  {test30Countdown !== null
                    ? `خلال ${test30Countdown} ث...`
                    : 'جرب الاذان بعد 30 ثانية'}
                </span>
              </button>
            </div>
          </section>

          {/* Save Button */}
          <button
            type="button"
            onClick={handleSaveSettings}
            className="w-full rounded-2xl border border-[#C9A227]/85 bg-[#123226] py-3.5 text-lg font-extrabold text-[#F6D365] shadow-[0_10px_24px_rgba(0,0,0,0.35)] transition active:scale-[0.98]"
          >
            حفظ الإعدادات
          </button>
        </div>
      )}

      {/* ==================== ADHAN VOICE PICKER MODAL ==================== */}
      {voiceModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار صوت الأذان"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#C9A227] bg-[#0D271E] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3">
              <h3 className="text-base font-extrabold text-[#F6D365]">
                اختيار صوت الأذان
              </h3>
              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setVoiceModalOpen(false);
                }}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/40 text-[#F6D365]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[#C9A227]/20 p-3">
              <div className="flex items-center gap-2 rounded-xl border border-[#C9A227]/40 bg-[#091D16] px-3 py-2">
                <Search className="h-4 w-4 text-[#F6D365]" />
                <input
                  type="text"
                  value={voiceSearch}
                  onChange={(e) => setVoiceSearch(e.target.value)}
                  placeholder="ابحث عن صوت المؤذن أو المدينة..."
                  className="w-full bg-transparent text-xs text-white placeholder:text-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {allSelectableVoices.map((voice) => {
                const isSelected = selectedAdhanVoice.id === voice.id;
                const isPlayingThis = playingId === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 ${
                      isSelected
                        ? 'border-[#F6D365] bg-[#164030]'
                        : 'border-[#C9A227]/35 bg-[#102E23]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings((prev) => ({
                          ...prev,
                          preferredAdhan: voice.id,
                          perPrayerAdhan: {
                            fajr: voice.id,
                            dhuhr: voice.id,
                            asr: voice.id,
                            maghrib: voice.id,
                            isha: voice.id,
                          },
                        }));
                        void cacheAudioUrl(voice.url);
                        stopPreviewAudio();
                        setVoiceModalOpen(false);
                      }}
                      className="min-w-0 flex-1 text-right"
                    >
                      <p className="truncate text-sm font-extrabold text-white">
                        {getShortVoiceLabel(voice)} — {voice.nameAr}
                      </p>
                      <p className="truncate text-[11px] text-[#D6CEB8]/80">
                        {voice.locationAr}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleVoicePreview(voice, adhanVolume)
                        }
                        aria-label="استماع"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/50 bg-[#0B2219] text-[#F6D365]"
                      >
                        {isPlayingThis ? (
                          <Pause className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                      </button>
                      {isSelected && (
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6D365] text-[#0B231A]">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== IQAMAH VOICE PICKER MODAL ==================== */}
      {iqamahVoiceModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار صوت الإقامة"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#C9A227] bg-[#0D271E] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3">
              <h3 className="text-base font-extrabold text-[#F6D365]">
                اختيار صوت الإقامة
              </h3>
              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setIqamahVoiceModalOpen(false);
                }}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/40 text-[#F6D365]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {IQAMAH_VOICES_10.map((voice) => {
                const isSelected = selectedIqamahVoice.id === voice.id;
                const isPlayingThis = playingId === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 ${
                      isSelected
                        ? 'border-[#F6D365] bg-[#164030]'
                        : 'border-[#C9A227]/35 bg-[#102E23]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings((prev) => ({
                          ...prev,
                          preferredIqamah: voice.id,
                          perPrayerIqamah: {
                            fajr: voice.id,
                            dhuhr: voice.id,
                            asr: voice.id,
                            maghrib: voice.id,
                            isha: voice.id,
                          },
                        }));
                        void cacheAudioUrl(voice.url);
                        stopPreviewAudio();
                        setIqamahVoiceModalOpen(false);
                      }}
                      className="min-w-0 flex-1 text-right"
                    >
                      <p className="truncate text-sm font-extrabold text-white">
                        {voice.nameAr}
                      </p>
                      <p className="truncate text-[11px] text-[#D6CEB8]/80">
                        {voice.muezzinAr}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void toggleVoicePreview(voice, iqamahVolume)
                      }
                      aria-label="استماع"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/50 bg-[#0B2219] text-[#F6D365]"
                    >
                      {isPlayingThis ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== CITY PICKER MODAL ==================== */}
      {cityPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار المدينة"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#C9A227] bg-[#0D271E] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3">
              <h3 className="text-base font-extrabold text-[#F6D365]">
                اختيار المدينة
              </h3>
              <button
                type="button"
                onClick={() => setCityPickerOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/40 text-[#F6D365]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="border-b border-[#C9A227]/20 p-3">
              <div className="flex items-center gap-2 rounded-xl border border-[#C9A227]/40 bg-[#091D16] px-3 py-2">
                <Search className="h-4 w-4 text-[#F6D365]" />
                <input
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="ابحث باسم المدينة أو الدولة..."
                  className="w-full bg-transparent text-xs text-white placeholder:text-zinc-400 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {filteredCities.map((city) => (
                <button
                  key={`${city.city}-${city.country}`}
                  type="button"
                  onClick={() => {
                    onSelectLocation({
                      ...city,
                      isGps: false,
                    });
                    onUpdateSettings((prev) => ({
                      ...prev,
                      autoLocationEnabled: false,
                    }));
                    setCityPickerOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#C9A227]/35 bg-[#102E23] px-3 py-2.5 text-right text-sm font-bold text-white active:scale-[0.99]"
                >
                  <span>
                    {city.city}، {city.country}
                  </span>
                  {location.city === city.city && (
                    <Check className="h-4 w-4 text-[#F6D365]" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== DENIED SYSTEM PERMISSIONS RECOVERY ==================== */}
      {showSettingsGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="فتح إعدادات النظام للأذونات"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/85 p-3 sm:items-center"
        >
          <div className="w-full max-w-sm space-y-3 rounded-3xl border border-[#C9A227] bg-[#0D271E] p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 pb-2.5">
              <h3 className="text-sm font-extrabold text-[#F6D365]">
                تفعيل أذونات الأذان من إعدادات الجهاز
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsGuide(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/40 text-[#F6D365]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs leading-relaxed text-[#E6DFC8]">
              {OPEN_SETTINGS_STEPS_AR.map((line) => (
                <p
                  key={line}
                  className="rounded-xl border border-[#C9A227]/25 bg-[#091D16] p-2.5"
                >
                  {line}
                </p>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  void openNativeOrBrowserSettings();
                  setShowSettingsGuide(false);
                }}
                className="min-h-[42px] rounded-xl bg-gradient-to-l from-[#F6D365] to-[#D4A738] px-3 text-xs font-extrabold text-[#0B231A]"
              >
                فتح الإعدادات
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsGuide(false)}
                className="min-h-[42px] rounded-xl border border-[#C9A227]/40 bg-[#102E23] px-3 text-xs font-bold text-[#E6DFC8]"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== LIVE ADHAN MODAL PREVIEW ==================== */}
      {videoPreview && (
        <AdhanLiveModal
          prayerNameAr={videoPreview.prayerNameAr}
          voice={videoPreview.voice}
          cityAr={location.city}
          countryAr={location.country}
          now={now}
          schedule={dailyData.schedule}
          mode={videoPreview.mode || 'adhan'}
          isPreview
          postAdhanDuaEnabled={settings.postAdhanDuaEnabled ?? true}
          iqamahVoice={selectedIqamahVoice}
          iqamahMinutes={iqamahMinutes}
          adhanVolume={adhanVolume}
          iqamahVolume={iqamahVolume}
          postAdhanDuaVoice={selectedDuaVoice}
          postAdhanDuaDelaySeconds={settings.postAdhanDuaDelaySeconds ?? 135}
          onClose={() => setVideoPreview(null)}
        />
      )}
    </div>
  );
};
