import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  Download,
  Flame,
  MapPin,
  Moon,
  Navigation,
  Pause,
  Play,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sunrise,
  Trash2,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import {findNearestCity, PRESET_CITIES} from '../data/cities';
import {
  ADHAN_VOICES_30,
  DOWNLOADABLE_ADHAN_VOICES_20,
  EID_TAKBEERAT_VOICES_3,
  IQAMAH_VOICES_10,
  OFFLINE_ADHAN_VOICES_10,
  PRE_ADHAN_VOICES_10,
  QIYAM_VOICES_5,
  TAWASIH_NAQSHABANDI,
  resolveAdhanVoiceById,
  resolveIqamahVoiceById,
  resolvePostAdhanDuaVoiceById,
  resolvePreAdhanVoiceById,
  resolveQiyamVoiceById,
  getStoredCustomVoices,
  saveCustomVoice,
  deleteCustomVoiceStorage,
} from '../data/reciters';
import {
  cancelAdhanVoiceDownload,
  deleteDownloadedAdhanVoice,
  downloadAdhanVoice,
  getVoiceDownloadState,
  hydrateDownloadedAdhanVoices,
  isVoiceAvailableOffline,
  subscribeAdhanVoiceDownloads,
} from '../services/adhanVoiceDownloader';
import {
  AdhanVoice,
  AppSettings,
  CalculationMethodId,
  PrayerKey,
  PrayerOffsets,
  TrackablePrayer,
  UserLocation,
} from '../types';
import {AppAudioManager, registerExclusiveAudio} from '../utils/audioFocus';
import {useHardwareBack} from '../utils/backNavigation';
import {getEidStatus, getHijriParts, isRamadanMonth} from '../utils/hijri';
import {
  detectRuntimePlatform,
  launchNativeAlertPreview,
  scheduleRealAlarmTestIn60s,
  stopActiveNativeAdhan,
  UnifiedAlertEventType,
} from '../utils/nativeBridge';
import {
  cacheAudioUrl,
  resolveOfflinePlayableUrl,
} from '../utils/offlineAudioCache';
import {
  AdhanSixPermissionKey,
  areMilitaryAdhanPermissionsGranted,
  captureLocationOnceIfNeeded,
  getMissingAdhanPermissionsList,
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  markLocationSavedOnce,
  OPEN_SETTINGS_STEPS_AR,
  openAdhanPermissionSystemPage,
  openNativeBootAutostartSettings,
  openNativeOrBrowserSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestRealLocationPermission,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from '../utils/permissions';
import {
  computeDailyPrayerData,
  computeQiyamAlLaylTime,
  DEFAULT_PRAYER_OFFSETS,
  formatClock12,
  formatClock24,
  formatCountdown,
  formatTime12,
  formatTime24,
  precomputeMonthlyPrayerCache,
} from '../utils/prayerTimes';
import {AdhanFullScreen} from './AdhanFullScreen';
import {AdhanLiveModal} from './AdhanLiveModal';
import {CompactPermissionsBox} from './CompactPermissionsBox';
import {SheikhAvatar} from './SheikhAvatar';

interface AdhanMuezzinViewProps {
  now: Date;
  location: UserLocation;
  onSelectLocation: (loc: UserLocation) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  settings: AppSettings;
  onUpdateSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  onActivateAdhanEngine?: () => Promise<void> | void;
  parentPermSnapshot?: RealPermissionSnapshot;
  onOpenPermissionsScreen?: () => void;
}

const FARD_PRAYERS_ORDER: Array<{key: TrackablePrayer; nameAr: string}> = [
  {key: 'fajr', nameAr: 'الفجر'},
  {key: 'dhuhr', nameAr: 'الظهر'},
  {key: 'asr', nameAr: 'العصر'},
  {key: 'maghrib', nameAr: 'المغرب'},
  {key: 'isha', nameAr: 'العشاء'},
];

const PRAYER_NAMES_AR: Record<TrackablePrayer, string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

const DEFAULT_IQAMAH_BY_PRAYER: Record<TrackablePrayer, number> = {
  fajr: 20,
  dhuhr: 15,
  asr: 15,
  maghrib: 10,
  isha: 15,
};

const SEVEN_DAILY_SLOTS: Array<{
  key: PrayerKey | 'qiyam';
  nameAr: string;
  subtitleAr?: string;
}> = [
  {key: 'fajr', nameAr: 'الفجر'},
  {key: 'sunrise', nameAr: 'الشروق', subtitleAr: 'وقت الشروق (أوفلاين)'},
  {key: 'dhuhr', nameAr: 'الظهر'},
  {key: 'asr', nameAr: 'العصر'},
  {key: 'maghrib', nameAr: 'المغرب'},
  {key: 'isha', nameAr: 'العشاء'},
  {key: 'qiyam', nameAr: 'قيام الليل', subtitleAr: 'منبه صلاة الليل'},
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

const PrayerRowIcon: React.FC<{prayer: PrayerKey | 'qiyam'}> = ({prayer}) => {
  switch (prayer) {
    case 'fajr':
      return <MosqueBannerSvg className="h-6 w-6 shrink-0 text-[#F6D365]" />;
    case 'sunrise':
      return <Sunrise className="h-6 w-6 shrink-0 text-[#F6D365]" />;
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
    case 'qiyam':
      return <Moon className="h-6 w-6 shrink-0 text-[#F6D365]" />;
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
  parentPermSnapshot,
  onOpenPermissionsScreen,
}) => {
  const [subScreen, setSubScreen] = useState<'main' | 'settings'>('main');
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceModalTarget, setVoiceModalTarget] = useState<'all' | TrackablePrayer>('all');
  const [iqamahVoiceModalOpen, setIqamahVoiceModalOpen] = useState(false);
  const [preAdhanVoiceModalOpen, setPreAdhanVoiceModalOpen] = useState(false);
  const [qiyamVoiceModalOpen, setQiyamVoiceModalOpen] = useState(false);
  const [ramadanModalOpen, setRamadanModalOpen] = useState(false);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [voiceSearch, setVoiceSearch] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [dlTick, setDlTick] = useState(0);
  const [activating, setActivating] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [showSettingsGuide, setShowSettingsGuide] = useState(false);
  const [permSnapshot, setPermSnapshot] = useState<RealPermissionSnapshot>(
    parentPermSnapshot || INITIAL_REAL_PERMISSION_SNAPSHOT,
  );
  const [permChecked, setPermChecked] = useState(() =>
    Boolean(
      parentPermSnapshot &&
        areMilitaryAdhanPermissionsGranted(parentPermSnapshot),
    ),
  );

  const [videoPreview, setVideoPreview] = useState<{
    prayerNameAr: string;
    prayerKey?: PrayerKey;
    voice: AdhanVoice;
    mode?: 'pre-adhan' | 'adhan' | 'iqamah' | 'qiyam' | 'dua';
  } | null>(null);
  const [showAdhanFullScreen, setShowAdhanFullScreen] = useState(false);
  const [realTestType, setRealTestType] = useState<UnifiedAlertEventType>('adhan');
  const [realTestScheduledAt, setRealTestScheduledAt] = useState<number | null>(null);
  const [realTestBusy, setRealTestBusy] = useState(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const customFileInputRef = useRef<HTMLInputElement | null>(null);

  const customVoicesList = useMemo(() => {
    return getStoredCustomVoices();
  }, [dlTick]);

  const handleUploadCustomAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const dataUrl = uploadEvent.target?.result as string;
      if (!dataUrl) return;
      const defaultName = file.name.replace(/\.[^/.]+$/, '');
      const userTitle =
        prompt('أدخل اسم الصوت المخصص (مثل: أذان خاص أو إقامة محلية):', defaultName) ||
        defaultName;
      const newVoice: AdhanVoice = {
        id: `custom-${Date.now()}`,
        nameAr: userTitle,
        muezzinAr: 'صوت مخصص من الهاتف',
        locationAr: 'الملف المحلي — الهاتف',
        descAr: 'صوت تم تحميله مباشرة من ذاكرة جهازك',
        url: dataUrl,
        fallbackUrl: dataUrl,
        isOfflineBundled: true,
        estimatedMb: Number((file.size / (1024 * 1024)).toFixed(1)),
        category: 'adhan',
      };
      saveCustomVoice(newVoice);
      setStatusToast(`تمت إضافة الصوت "${userTitle}" بنجاح! ✓`);
      setDlTick((n) => n + 1);
    };
    reader.readAsDataURL(file);
    if (e.target) e.target.value = '';
  };

  const handleDeleteCustomVoice = (id: string, name: string) => {
    if (window.confirm(`هل أنت متأكد من حذف الصوت المخصص "${name}"؟`)) {
      deleteCustomVoiceStorage(id);
      setStatusToast(`تم حذف الصوت "${name}" ✓`);
      setDlTick((n) => n + 1);
    }
  };

  useHardwareBack(voiceModalOpen, () => setVoiceModalOpen(false));
  useHardwareBack(iqamahVoiceModalOpen, () => setIqamahVoiceModalOpen(false));
  useHardwareBack(preAdhanVoiceModalOpen, () => setPreAdhanVoiceModalOpen(false));
  useHardwareBack(qiyamVoiceModalOpen, () => setQiyamVoiceModalOpen(false));
  useHardwareBack(ramadanModalOpen, () => setRamadanModalOpen(false));
  useHardwareBack(cityPickerOpen, () => setCityPickerOpen(false));
  useHardwareBack(showSettingsGuide, () => setShowSettingsGuide(false));
  useHardwareBack(
    subScreen === 'settings' &&
      !voiceModalOpen &&
      !iqamahVoiceModalOpen &&
      !preAdhanVoiceModalOpen &&
      !qiyamVoiceModalOpen &&
      !ramadanModalOpen &&
      !cityPickerOpen &&
      !showSettingsGuide,
    () => setSubScreen('main'),
  );

  useEffect(() => {
    void hydrateDownloadedAdhanVoices([
      ...DOWNLOADABLE_ADHAN_VOICES_20,
      ...QIYAM_VOICES_5,
    ]);
    return subscribeAdhanVoiceDownloads(() => {
      setDlTick((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    let active = true;
    const sync = async () => {
      const snap = await readRealPermissionsSnapshot();
      if (!active) return;
      setPermSnapshot(snap);
      setPermChecked(true);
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
  const iqamahMinutes = Math.min(60, Math.max(1, settings.iqamahMinutes || 20));
  const preAdhanEnabled = settings.preAdhanEnabled ?? true;
  const preAdhanMinutes = settings.preAdhanMinutes ?? 10;
  const qiyamEnabled = settings.qiyamEnabled ?? true;
  const qiyamTimeMode = settings.qiyamTimeMode || '10pm';
  const fajrTawasihEnabled = Boolean(settings.fajrTawasihEnabled);
  const fajrTawasihMinutes = Math.max(5, Math.min(90, settings.fajrTawasihMinutesBeforeFajr ?? 30));
  const suhoorEnabled = Boolean(settings.suhoorEnabled);
  const suhoorMinutes = Math.max(15, Math.min(120, settings.suhoorMinutesBeforeFajr ?? 45));
  const eidTakbeeratEnabled = Boolean(settings.eidTakbeeratEnabled);
  const ramadanCannonEnabled = Boolean(settings.ramadanCannonEnabled);
  const autoLocationEnabled = settings.autoLocationEnabled ?? location.isGps;

  const selectedAdhanVoice = useMemo(
    () => resolveAdhanVoiceById(settings.preferredAdhan),
    [settings.preferredAdhan],
  );
  const selectedIqamahVoice = useMemo(
    () => resolveIqamahVoiceById(settings.preferredIqamah),
    [settings.preferredIqamah],
  );
  const selectedPreAdhanVoice = useMemo(
    () => resolvePreAdhanVoiceById(settings.preferredPreAdhanSound),
    [settings.preferredPreAdhanSound],
  );
  const selectedQiyamVoice = useMemo(
    () => resolveQiyamVoiceById(settings.preferredQiyamSound),
    [settings.preferredQiyamSound],
  );
  const selectedDuaVoice = useMemo(
    () => resolvePostAdhanDuaVoiceById(settings.preferredPostAdhanDua),
    [settings.preferredPostAdhanDua],
  );

  const hasValidLocation =
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    !(Math.abs(location.latitude) < 0.001 && Math.abs(location.longitude) < 0.001);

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
  const isRamadanNow = useMemo(() => isRamadanMonth(now), [now]);
  const eidStatus = useMemo(() => getEidStatus(now), [now]);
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

  const qiyamComputedDate = useMemo(() => {
    if (qiyamTimeMode === 'before_fajr') {
      const fajrItem = dailyData.schedule.find((s) => s.key === 'fajr');
      if (fajrItem) {
        return new Date(fajrItem.time.getTime() - 30 * 60 * 1000);
      }
      return computeQiyamAlLaylTime(
        location.latitude,
        location.longitude,
        now,
        settings.calculationMethod,
        settings.madhab,
        offsets,
      ).lastThirdStart;
    }
    const d = new Date(now);
    if (qiyamTimeMode === '2am') {
      d.setHours(2, 0, 0, 0);
    } else {
      d.setHours(22, 0, 0, 0);
    }
    return d;
  }, [
    qiyamTimeMode,
    dailyData.schedule,
    location.latitude,
    location.longitude,
    now,
    settings.calculationMethod,
    settings.madhab,
    offsets,
  ]);

  const qiyamTimeLabelAr = useMemo(() => {
    const str =
      timeFormat === '24'
        ? formatTime24(qiyamComputedDate)
        : formatTime12(qiyamComputedDate);
    return qiyamTimeMode === 'before_fajr'
      ? `${str} (قبل الفجر بـ ٣٠ د)`
      : str;
  }, [qiyamComputedDate, qiyamTimeMode, timeFormat]);

  const fajrTimeItem = useMemo(
    () => (hasValidLocation ? dailyData.schedule.find((s) => s.key === 'fajr') : undefined),
    [hasValidLocation, dailyData.schedule],
  );

  const fajrTawasihTimeLabel = useMemo(() => {
    if (!fajrTimeItem) return `قبل الفجر بـ ${fajrTawasihMinutes} دقيقة`;
    const dt = new Date(fajrTimeItem.time.getTime() - fajrTawasihMinutes * 60 * 1000);
    const str = timeFormat === '24' ? formatTime24(dt) : formatTime12(dt);
    return `${str} (قبل الفجر بـ ${fajrTawasihMinutes} د)`;
  }, [fajrTimeItem, fajrTawasihMinutes, timeFormat]);

  const suhoorTimeLabel = useMemo(() => {
    if (!fajrTimeItem) return `قبل الفجر بـ ${suhoorMinutes} دقيقة`;
    const dt = new Date(fajrTimeItem.time.getTime() - suhoorMinutes * 60 * 1000);
    const str = timeFormat === '24' ? formatTime24(dt) : formatTime12(dt);
    return `${str} (قبل الفجر بـ ${suhoorMinutes} د)`;
  }, [fajrTimeItem, suhoorMinutes, timeFormat]);

  const fiveDailyItems = useMemo(() => {
    return FARD_PRAYERS_ORDER.map((prayer) => {
      const trackKey = prayer.key;
      const found = hasValidLocation
        ? dailyData.schedule.find((s) => s.key === trackKey)
        : undefined;
      const isEnabled =
        (settings.enabledPrayers?.[trackKey] ?? true) &&
        (settings.perPrayerAlertMode?.[trackKey] || 'audio') !== 'off';
      const prayerVoice = resolveAdhanVoiceById(
        settings.perPrayerAdhan?.[trackKey] || settings.preferredAdhan,
      );
      return {
        key: trackKey,
        nameAr: prayer.nameAr,
        sheikhLabelAr: getShortVoiceLabel(prayerVoice),
        sheikhNameFull: prayerVoice.muezzinAr,
        formatted: found
          ? timeFormat === '24'
            ? formatTime24(found.time)
            : formatTime12(found.time).replace(/\s*[صم]$/, '')
          : '--:--',
        isNext: Boolean(found?.isNext),
        isEnabled,
      };
    });
  }, [
    hasValidLocation,
    dailyData.schedule,
    settings.enabledPrayers,
    settings.perPrayerAlertMode,
    settings.perPrayerAdhan,
    settings.preferredAdhan,
    timeFormat,
  ]);

  const nextPrayerInfo = useMemo(() => {
    const nextItem =
      dailyData.schedule.find((s) => s.isNext && s.key !== 'sunrise') ||
      dailyData.schedule.find((s) => s.isNext) ||
      dailyData.schedule[0];
    const nextTimeStr = hasValidLocation && nextItem
      ? timeFormat === '24'
        ? formatTime24(nextItem.time)
        : formatTime12(nextItem.time).replace(/\s*[صم]$/, '')
      : '--:--';
    return {
      key: (nextItem?.key === 'sunrise' ? 'fajr' : nextItem?.key || 'fajr') as TrackablePrayer,
      nameAr: nextItem?.nameAr || 'الفجر',
      timeStr: nextTimeStr,
      countdown: hasValidLocation
        ? formatCountdown(dailyData.nextPrayer.remainingMs)
        : '--:--:--',
    };
  }, [hasValidLocation, dailyData, timeFormat]);

  const nextPrayerAdhanVoice = useMemo(
    () =>
      resolveAdhanVoiceById(
        settings.perPrayerAdhan?.[nextPrayerInfo.key] || settings.preferredAdhan,
      ),
    [settings.perPrayerAdhan, settings.preferredAdhan, nextPrayerInfo.key],
  );

  const filteredOfflineVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    if (!q) return OFFLINE_ADHAN_VOICES_10;
    return OFFLINE_ADHAN_VOICES_10.filter(
      (v) =>
        v.nameAr.toLowerCase().includes(q) ||
        v.muezzinAr.toLowerCase().includes(q) ||
        v.locationAr.toLowerCase().includes(q),
    );
  }, [voiceSearch]);

  const filteredDownloadableVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    if (!q) return DOWNLOADABLE_ADHAN_VOICES_20;
    return DOWNLOADABLE_ADHAN_VOICES_20.filter(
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
    AppAudioManager.getInstance().stopAndRelease();
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
      } catch {
        // ignore
      }
    }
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
      void stopActiveNativeAdhan();
      AppAudioManager.getInstance().stopAndRelease();
      const el = new Audio();
      el.preload = 'auto';
      previewAudioRef.current = el;
      registerExclusiveAudio(el, () => setPlayingId(null));
      el.volume = Math.max(0.05, Math.min(1, volPercent / 100));
      const playableUrl = await resolveOfflinePlayableUrl(voice.url);
      el.src = playableUrl;
      el.onended = () => setPlayingId(null);
      el.onerror = () => {
        setPlayingId(null);
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setStatusToast('هذا الصوت غير محمّل بعد — وصّل الإنترنت واضغط زر التحميل لحفظه أوفلاين');
        }
      };
      await el.play();
      setPlayingId(voice.id);
    } catch {
      setPlayingId(null);
    }
  };

  const handleToggleSlot = (key: PrayerKey | 'qiyam') => {
    setSessionAudioUnlocked(true);
    if (key === 'qiyam') {
      handleToggleQiyam();
      return;
    }
    if (key === 'sunrise') {
      onUpdateSettings((prev) => {
        const cur = prev.perPrayerAlertMode?.sunrise || 'silent';
        const nextMode = cur === 'off' ? 'silent' : 'off';
        return {
          ...prev,
          perPrayerAlertMode: {
            fajr: prev.perPrayerAlertMode?.fajr || 'audio',
            sunrise: nextMode,
            dhuhr: prev.perPrayerAlertMode?.dhuhr || 'audio',
            asr: prev.perPrayerAlertMode?.asr || 'audio',
            maghrib: prev.perPrayerAlertMode?.maghrib || 'audio',
            isha: prev.perPrayerAlertMode?.isha || 'audio',
          },
        };
      });
      return;
    }
    const trackKey = key as TrackablePrayer;
    onUpdateSettings((prev) => {
      const currentEnabled = prev.enabledPrayers?.[trackKey] ?? true;
      const nextEnabled = !currentEnabled;
      return {
        ...prev,
        enabledPrayers: {
          ...prev.enabledPrayers,
          [trackKey]: nextEnabled,
        },
        perPrayerAlertMode: {
          fajr: prev.perPrayerAlertMode?.fajr || 'audio',
          sunrise: prev.perPrayerAlertMode?.sunrise || 'silent',
          dhuhr: prev.perPrayerAlertMode?.dhuhr || 'audio',
          asr: prev.perPrayerAlertMode?.asr || 'audio',
          maghrib: prev.perPrayerAlertMode?.maghrib || 'audio',
          isha: prev.perPrayerAlertMode?.isha || 'audio',
          [trackKey]: nextEnabled ? 'audio' : 'off',
        },
      };
    });
  };

  // Enables Adhan schedule safely without crashing or requiring permissions up front
  const handleActivateAdhanButton = async () => {
    setSessionAudioUnlocked(true);
    setActivating(true);
    try {
      onUpdateSettings((prev) => ({
        ...prev,
        adhanEnabled: true,
        calculationMethod: prev.calculationMethod || 'UmmAlQura',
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

      void cacheAudioUrl(nextPrayerAdhanVoice.url);
      if (nextPrayerAdhanVoice.fallbackUrl) {
        void cacheAudioUrl(nextPrayerAdhanVoice.fallbackUrl);
      }
      void cacheAudioUrl(selectedIqamahVoice.url);

      if (onActivateAdhanEngine) {
        await onActivateAdhanEngine();
      } else {
        await captureLocationOnceIfNeeded((coords) => {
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
            calculationMethod: prev.calculationMethod || 'UmmAlQura',
            autoLocationEnabled: true,
          }));
        });
      }
      const snap = await readRealPermissionsSnapshot();
      setPermSnapshot(snap);
      setPermChecked(true);

      if (hasValidLocation) {
        precomputeMonthlyPrayerCache(
          location.latitude,
          location.longitude,
          settings.calculationMethod || 'UmmAlQura',
          settings.madhab,
          offsets,
          location.city,
          30,
          Boolean(settings.dstEnabled),
        );
      }

      const missing = getMissingAdhanPermissionsList(snap);
      if (missing.length > 0) {
        setStatusToast(
          `تم تفعيل الأذان — باقي أذونات ناقصة (${missing.length}) في شاشة «فعّل الأذان صح»`,
        );
      } else {
        setStatusToast('تم تفعيل الأذان الدقيق وصوت المؤذن الكامل بدون إنترنت ✓');
      }
    } finally {
      setActivating(false);
    }
  };

  const handleRequestSinglePermission = async (key: AdhanSixPermissionKey) => {
    setSessionAudioUnlocked(true);
    const snap = await openAdhanPermissionSystemPage(key, (coords) => {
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
    setPermSnapshot(snap);
    setPermChecked(true);
    if (snap[key]?.granted) {
      setStatusToast('تم تفعيل الإذن بنجاح ✓');
    } else {
      setStatusToast('لسه مقفول - افتح الإعدادات أو دوس تاني');
    }
  };

  const resolveEventDefaultAudio = (type: UnifiedAlertEventType, voice?: AdhanVoice): {audioUrl: string; voiceId: string} => {
    if (type === 'eid') return {audioUrl: '/audio/eid-makkah-1.mp3', voiceId: 'eid-makkah-1'};
    if (type === 'tawasih') return {audioUrl: '/audio/tawasih-naqshabandi-1.mp3', voiceId: 'tawasih-naqshabandi-1'};
    if (type === 'iftar') return {audioUrl: '/audio/pre-takbeer.mp3', voiceId: 'iftar-takbeer-fallback'};
    if (voice) return {audioUrl: voice.url, voiceId: voice.id};
    if (type === 'pre-adhan') return {audioUrl: selectedPreAdhanVoice.url, voiceId: selectedPreAdhanVoice.id};
    if (type === 'iqamah') return {audioUrl: selectedIqamahVoice.url, voiceId: selectedIqamahVoice.id};
    if (type === 'post-adhan-dua') return {audioUrl: selectedDuaVoice.url, voiceId: selectedDuaVoice.id};
    if (type === 'qiyam') return {audioUrl: selectedQiyamVoice.url, voiceId: selectedQiyamVoice.id};
    return {audioUrl: nextPrayerAdhanVoice.url, voiceId: nextPrayerAdhanVoice.id};
  };

  const openUnifiedEventScreen = async (
    type: UnifiedAlertEventType,
    prayerNameAr: string,
    voice?: AdhanVoice,
    prayerKey?: PrayerKey,
  ) => {
    setSessionAudioUnlocked(true);
    stopPreviewAudio();
    const {audioUrl, voiceId} = resolveEventDefaultAudio(type, voice);
    const cleanPrayerName = prayerNameAr.replace(/^صلاة\s+/, '');

    // On Android APK, ALWAYS open the exact same native Activity used by real AlarmManager alarms
    if (detectRuntimePlatform() === 'capacitor-android') {
      const opened = await launchNativeAlertPreview({
        type,
        prayerName: cleanPrayerName,
        voiceId,
        audioUrl,
      });
      if (opened) return;
    }

    // Web browser fallback only
    if (type === 'eid' || type === 'iftar' || type === 'tawasih') {
      try {
        const el = new Audio(audioUrl);
        previewAudioRef.current = el;
        registerExclusiveAudio(el, () => setPlayingId(null));
        el.volume = Math.max(0.05, Math.min(1, adhanVolume / 100));
        el.onended = () => setPlayingId(null);
        await el.play();
        setPlayingId(type);
      } catch {
        setPlayingId(null);
      }
      setStatusToast(
        type === 'eid'
          ? 'معاينة تكبيرات العيد — تعمل بشاشتها الموحدة على أندرويد ✓'
          : type === 'tawasih'
            ? 'معاينة تواشيح الفجر — تعمل بشاشتها الموحدة على أندرويد ✓'
            : 'معاينة مدفع الإفطار (صوت تكبير بديل لعدم توفر ملف مدفع مدمج) — تعمل بشاشتها الموحدة على أندرويد ✓',
      );
      return;
    }

    if (type === 'adhan') {
      if (prayerKey && prayerKey !== 'sunrise' && voice) {
        setVideoPreview({
          prayerNameAr,
          prayerKey,
          voice,
          mode: 'adhan',
        });
      } else {
        setShowAdhanFullScreen(true);
      }
      return;
    }

    setVideoPreview({
      prayerNameAr,
      prayerKey,
      voice: voice || nextPrayerAdhanVoice,
      mode: type === 'post-adhan-dua' ? 'dua' : type,
    });
  };

  const handleScheduleRealOneMinuteTest = async () => {
    setSessionAudioUnlocked(true);
    setRealTestBusy(true);
    try {
      const {audioUrl, voiceId} = resolveEventDefaultAudio(realTestType);
      const labelMap: Record<UnifiedAlertEventType, string> = {
        'pre-adhan': `تنبيه ${nextPrayerInfo.nameAr}`,
        adhan: nextPrayerInfo.nameAr,
        iqamah: nextPrayerInfo.nameAr,
        'post-adhan-dua': nextPrayerInfo.nameAr,
        qiyam: 'قيام الليل',
        eid: 'تكبيرات العيد',
        iftar: 'مدفع الإفطار',
        tawasih: 'تواشيح الفجر',
      };
      const scheduledAt = await scheduleRealAlarmTestIn60s({
        type: realTestType,
        prayerName: labelMap[realTestType],
        voiceId,
        audioUrl,
      });
      if (scheduledAt > 0) {
        setRealTestScheduledAt(scheduledAt);
        setStatusToast('تم جدولة منبه حقيقي بعد 60 ثانية — أغلق التطبيق واقفل الشاشة الآن للتجربة ✓');
      } else {
        setStatusToast('اختبار المنبه الحقيقي بـ AlarmManager يعمل داخل تطبيق أندرويد (APK) فقط.');
      }
    } finally {
      setRealTestBusy(false);
    }
  };

  const handleTryAdhan = () => {
    void openUnifiedEventScreen('adhan', `صلاة ${nextPrayerInfo.nameAr}`, nextPrayerAdhanVoice);
  };

  const handleToggleIqamah20 = () => {
    setSessionAudioUnlocked(true);
    onUpdateSettings((prev) => {
      const next = !(prev.iqamahEnabled ?? true);
      return {
        ...prev,
        iqamahEnabled: next,
        iqamahMinutes: prev.iqamahMinutes || 15,
      };
    });
    setStatusToast(
      !iqamahEnabled
        ? 'تم تفعيل الإقامة التلقائية حسب توقيت كل فرض ✓'
        : 'تم إيقاف تنبيه الإقامة',
    );
  };

  const handleToggleQiyam = () => {
    setSessionAudioUnlocked(true);
    const next = !(settings.qiyamEnabled ?? true);
    onUpdateSettings((prev) => ({
      ...prev,
      qiyamEnabled: next,
      qiyamTimeMode: prev.qiyamTimeMode || '10pm',
    }));
    setStatusToast(
      next
        ? `تم تفعيل منبه قيام الليل (${qiyamTimeMode === '2am' ? '٢:٠٠ ص' : qiyamTimeMode === 'before_fajr' ? 'قبل الفجر بـ ٣٠ د' : '١٠:٠٠ م'}) ✓`
        : 'تم إيقاف منبه قيام الليل',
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
    if (hasValidLocation) {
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
    }
    void cacheAudioUrl(selectedAdhanVoice.url);
    void cacheAudioUrl(selectedIqamahVoice.url);
    setStatusToast('تم حفظ إعدادات الأذان وتحديث المواعيد ✓');
    stopPreviewAudio();
    setSubScreen('main');
  };

  const locationSavedOnce = Boolean(permSnapshot.location.granted);
  const backgroundReady = Boolean(permSnapshot.backgroundActivity.granted);

  const missingPermissionsList = useMemo(
    () => (permChecked ? getMissingAdhanPermissionsList(permSnapshot) : []),
    [permChecked, permSnapshot],
  );

  const adhanSixPermissionsList: Array<{
    id: AdhanSixPermissionKey;
    permKey: AdhanSixPermissionKey;
    title: string;
    granted: boolean;
  }> = [
    {
      id: 'notifications',
      permKey: 'notifications',
      title: 'الإشعارات',
      granted: Boolean(permSnapshot?.notifications.granted),
    },
    {
      id: 'exactAlarm',
      permKey: 'exactAlarm',
      title: 'المنبه الدقيق',
      granted: Boolean(permSnapshot?.exactAlarm.granted),
    },
    {
      id: 'overlay',
      permKey: 'overlay',
      title: 'الظهور فوق التطبيقات',
      granted: Boolean(permSnapshot?.overlay.granted),
    },
    {
      id: 'battery',
      permKey: 'battery',
      title: 'تجاهل تحسين البطارية',
      granted: Boolean(permSnapshot?.battery.granted),
    },
    {
      id: 'backgroundActivity',
      permKey: 'backgroundActivity',
      title: 'التشغيل بالخلفية والتلقائي',
      granted: backgroundReady,
    },
    {
      id: 'location',
      permKey: 'location',
      title: 'الموقع',
      granted: locationSavedOnce,
    },
  ];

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
              onClick={handleTryAdhan}
              aria-label="تجربة الأذان"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C9A227]/40 bg-[#123226]/80 px-2.5 text-[11px] font-bold text-[#E6DFC8] transition active:scale-95"
            >
              <Play className="h-3.5 w-3.5 text-[#F6D365]" />
              <span>تجربة الأذان</span>
            </button>
          </div>

          <CompactPermissionsBox
            missingPermissions={missingPermissionsList}
            onActivatePermission={(k) => void handleRequestSinglePermission(k)}
          />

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
                  {hasValidLocation && location.city
                    ? `${location.city}${location.country ? `، ${location.country}` : ''}`
                    : 'جاري تحديد الموقع تلقائياً من GPS...'}
                  {hasValidLocation && locationSavedOnce ? ' (موقع محفوظ ✓)' : ''}
                </p>
                <p className="flex items-center gap-1 truncate text-[10px] font-semibold text-[#D6CEB8]/90">
                  <WifiOff className="h-3 w-3 shrink-0 text-[#F6D365]" />
                  <span>
                    حساب محلي بدون نت •{' '}
                    {settings.calculationMethod === 'Egyptian'
                      ? 'الهيئة المصرية للمساحة'
                      : settings.calculationMethod === 'MuslimWorldLeague'
                        ? 'رابطة العالم الإسلامي'
                        : settings.calculationMethod === 'NorthAmerica'
                          ? 'ISNA'
                          : 'تقويم أم القرى'}
                  </span>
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

          {/* ==================== 5 FARD PRAYERS HEADER ==================== */}
          <div className="flex items-center justify-between px-1 pt-1">
            <h2 className="text-[20px] font-extrabold text-[#F6D365]">
              مواقيت الصلاة
            </h2>
            <span className="text-xs font-bold text-[#E6DFC8]/85">
              اضغط للتفعيل أو الإيقاف
            </span>
          </div>

          {/* ==================== 5 FARD PRAYERS ONLY (NO EXTRA CARDS BELOW) ==================== */}
          <div className="space-y-2.5">
            {fiveDailyItems.map((item) => (
              <div
                key={item.key}
                role="button"
                tabIndex={0}
                onClick={() => handleToggleSlot(item.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleToggleSlot(item.key);
                  }
                }}
                aria-pressed={item.isEnabled}
                aria-label={`${item.nameAr} — ${item.isEnabled ? 'مفعّل' : 'متوقف'}`}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 transition-all active:scale-[0.99] ${
                  item.isNext
                    ? 'border-[#F6D365]/85 bg-[#153B2D] shadow-[0_0_16px_rgba(246,211,101,0.14)]'
                    : item.isEnabled
                      ? 'border-[#C9A227]/45 bg-[#113125]/95'
                      : 'border-[#C9A227]/20 bg-[#0B2119]/80 opacity-75'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <PrayerRowIcon prayer={item.key} />
                  <div className="min-w-0">
                    <span className="block truncate text-[18px] font-extrabold text-white">
                      {item.nameAr}
                    </span>
                    <span className="block truncate text-[11px] font-bold text-[#FCE38A]/85">
                      {item.isEnabled ? 'التنبيه مفعّل' : 'التنبيه متوقف'}
                    </span>
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span
                    dir="ltr"
                    className="font-mono-num text-[17px] font-extrabold text-white"
                  >
                    {item.formatted}
                  </span>
                  <GoldSwitch
                    checked={item.isEnabled}
                    onChange={() => handleToggleSlot(item.key)}
                    ariaLabel={`تفعيل أو إيقاف ${item.nameAr}`}
                  />
                </div>
              </div>
            ))}
          </div>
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

          {/* Card 1: Adhan Sound (Global + Per-Prayer Sheikh) & Pre-Adhan Settings */}
          <section className="space-y-3 rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-center gap-2 text-center">
              <h2 className="text-lg font-extrabold text-[#F6D365]">
                إعدادات الأذان والتنبيه المسبق
              </h2>
              <MosqueBannerSvg className="h-5 w-5 text-[#F6D365]" />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-sm font-bold text-[#EFE9D6]">
                  صوت المؤذن العام ({ADHAN_VOICES_30.length} صوت)
                </span>
                <span className="block text-[11px] text-[#D6CEB8]/75">
                  تعيين شيخ واحد لجميع الصلوات الخمس
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVoiceModalTarget('all');
                  setVoiceSearch('');
                  setVoiceModalOpen(true);
                }}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border border-[#C9A227]/75 bg-[#0C241B] py-1 pl-3 pr-1.5 text-xs font-extrabold text-[#F6D365] transition active:scale-95"
              >
                <SheikhAvatar nameOrId={selectedAdhanVoice.muezzinAr} size="sm" />
                <span>{getShortVoiceLabel(selectedAdhanVoice)}</span>
                <ChevronDown className="h-4 w-4 shrink-0" />
              </button>
            </div>

            {/* Per-Prayer Sheikh Selection */}
            <div className="space-y-2 border-t border-[#C9A227]/25 pt-3">
              <div>
                <p className="text-xs font-extrabold text-[#F6D365]">
                  تخصيص صوت الشيخ لكل فرض
                </p>
                <p className="text-[10px] text-[#D6CEB8]/75">
                  اختر شيخًا مختلفًا لصلاة الفجر أو الظهر أو العصر أو المغرب أو العشاء
                </p>
              </div>
              <div className="space-y-1.5">
                {FARD_PRAYERS_ORDER.map((prayer) => {
                  const prayerVoice = resolveAdhanVoiceById(
                    settings.perPrayerAdhan?.[prayer.key] ||
                      settings.preferredAdhan,
                  );
                  return (
                    <div
                      key={prayer.key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/35 bg-[#0C241B] px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SheikhAvatar nameOrId={prayerVoice.muezzinAr} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-white">
                            صلاة {prayer.nameAr}
                          </p>
                          <p className="truncate text-[11px] font-semibold text-[#FCE38A]/85">
                            {prayerVoice.muezzinAr}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceModalTarget(prayer.key);
                          setVoiceSearch('');
                          setVoiceModalOpen(true);
                        }}
                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-[#C9A227]/60 bg-[#133529] px-2.5 text-[11px] font-extrabold text-[#F6D365] active:scale-95"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                        <span>{getShortVoiceLabel(prayerVoice)}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#C9A227]/25 pt-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-white">
                    تنبيه قبل الأذان ({preAdhanMinutes} دقيقة)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#D6CEB8]/80">
                    {selectedPreAdhanVoice.nameAr}
                  </p>
                </div>
                <GoldSwitch
                  checked={preAdhanEnabled}
                  onChange={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      preAdhanEnabled: !(prev.preAdhanEnabled ?? true),
                    }))
                  }
                  ariaLabel="تفعيل أو إيقاف التنبيه قبل الأذان"
                />
              </div>

              {preAdhanEnabled && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {[1, 5, 10, 15, 30].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            preAdhanMinutes: m,
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          preAdhanMinutes === m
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
                    onClick={() => setPreAdhanVoiceModalOpen(true)}
                    className="rounded-lg border border-[#C9A227]/50 bg-[#0C241B] px-2.5 py-1 text-[11px] font-bold text-[#F6D365]"
                  >
                    صوت التنبيه ({PRE_ADHAN_VOICES_10.length} أصوات)
                  </button>
                </div>
              )}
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
              <div className="mt-3 space-y-2.5 border-t border-[#C9A227]/25 pt-2.5">
                <p className="text-xs font-extrabold text-[#F6D365]">
                  تخصيص وقت الإقامة لكل فرض (بالدقائق)
                </p>
                <div className="space-y-1.5">
                  {FARD_PRAYERS_ORDER.map((prayer) => {
                    const pMinutes =
                      settings.iqamahMinutesByPrayer?.[prayer.key] ??
                      DEFAULT_IQAMAH_BY_PRAYER[prayer.key];
                    return (
                      <div
                        key={prayer.key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/35 bg-[#0C241B] px-3 py-2"
                      >
                        <span className="text-xs font-extrabold text-white">
                          {prayer.nameAr} (+{pMinutes} د)
                        </span>
                        <div className="flex items-center gap-1">
                          {[5, 10, 15, 20, 25].map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                onUpdateSettings((prev) => ({
                                  ...prev,
                                  iqamahMinutesByPrayer: {
                                    ...DEFAULT_IQAMAH_BY_PRAYER,
                                    ...(prev.iqamahMinutesByPrayer || {}),
                                    [prayer.key]: m,
                                  },
                                }))
                              }
                              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                                pMinutes === m
                                  ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                                  : 'border-[#C9A227]/40 bg-[#102E23] text-[#E6DFC8]'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setIqamahVoiceModalOpen(true)}
                  className="w-full rounded-lg border border-[#C9A227]/50 bg-[#0C241B] px-2.5 py-2 text-[11px] font-bold text-[#F6D365]"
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
              <Moon className="h-4 w-4 text-[#F6D365]" />
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-white">
                  منبه قيام الليل ({qiyamTimeLabelAr})
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#D6CEB8]/90">
                  {selectedQiyamVoice.nameAr}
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
              <div className="mt-2.5 space-y-2 border-t border-[#C9A227]/25 pt-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        qiyamTimeMode: '10pm',
                      }))
                    }
                    className={`rounded-xl border py-1.5 text-[11px] font-bold transition ${
                      qiyamTimeMode === '10pm'
                        ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                        : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                    }`}
                  >
                    ١٠:٠٠ مساءً
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        qiyamTimeMode: '2am',
                      }))
                    }
                    className={`rounded-xl border py-1.5 text-[11px] font-bold transition ${
                      qiyamTimeMode === '2am'
                        ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                        : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                    }`}
                  >
                    ٢:٠٠ بالليل
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        qiyamTimeMode: 'before_fajr',
                      }))
                    }
                    className={`rounded-xl border py-1.5 text-[11px] font-bold transition ${
                      qiyamTimeMode === 'before_fajr'
                        ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                        : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                    }`}
                  >
                    قبل الفجر ٣٠ د
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setQiyamVoiceModalOpen(true)}
                    className="flex-1 rounded-xl border border-[#C9A227]/50 bg-[#0C241B] px-3 py-2 text-xs font-bold text-[#F6D365]"
                  >
                    اختيار صوت قيام الليل ({QIYAM_VOICES_5.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void openUnifiedEventScreen(
                        'qiyam',
                        'قيام الليل',
                        selectedQiyamVoice,
                      )
                    }
                    className="rounded-xl border border-[#F6D365]/60 bg-[#174231] px-3 py-2 text-xs font-extrabold text-[#FCE38A]"
                  >
                    معاينة
                  </button>
                </div>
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
                <span>تحديث الموقع</span>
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

          {/* Card 6: Compact Adhan Permissions & Auto-Start */}
          <section className="space-y-2 rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <h2 className="text-sm font-extrabold text-[#F6D365]">
              أذونات الأذان والتشغيل التلقائي
            </h2>

            <div className="space-y-1.5">
              {adhanSixPermissionsList.map((perm) => (
                <div
                  key={perm.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/35 bg-[#0C241B] px-3 py-1.5"
                >
                  <span className="truncate text-xs font-extrabold text-white">
                    {perm.title} {perm.granted ? '✅' : '❌'}
                  </span>
                  {!perm.granted && (
                    <button
                      type="button"
                      onClick={() => void handleRequestSinglePermission(perm.permKey)}
                      className="min-h-[30px] shrink-0 rounded-lg bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95"
                    >
                      فعّل
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void openNativeBootAutostartSettings()}
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-[#F6D365] to-[#D4A738] px-3 text-xs font-extrabold text-[#0B231A] active:scale-95"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>فعّل التشغيل التلقائي</span>
            </button>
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
                    {id: 'UmmAlQura', label: 'أم القرى (الافتراضي)'},
                    {id: 'Egyptian', label: 'الهيئة المصرية'},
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

            <div>
              <button
                type="button"
                onClick={handleTryAdhan}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#F6D365]/75 bg-[#153D2E] px-3 text-xs font-extrabold text-[#F6D365] active:scale-95"
              >
                <Play className="h-4 w-4" />
                <span>تجربة الأذان</span>
              </button>
            </div>
          </section>

          {/* Card 8: Ramadan & Eid Settings Button (Combines Suhoor, Iftar, Ramadan Cannon, Eid Takbeerat) */}
          <section className="rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <button
              type="button"
              onClick={() => setRamadanModalOpen(true)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#F6D365]/60 bg-gradient-to-l from-[#184433] to-[#0E2A20] px-4 py-3.5 text-right transition active:scale-[0.98]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F6D365]/70 bg-[#0B231A] text-[#F6D365]">
                  <Flame className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#F6D365]">
                    إعداد شهر رمضان
                  </p>
                  <p className="truncate text-[11px] text-[#D6CEB8]/85">
                    السحور · الإفطار · مدفع رمضان · تكبيرات العيد
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-lg border border-[#C9A227]/50 bg-[#0B231A] px-2.5 py-1 text-[11px] font-extrabold text-[#FCE38A]">
                فتح
              </span>
            </button>
          </section>

          {/* Card 9: Fajr Tawashih (Computed before Fajr, inline voice picker when enabled) */}
          <section className="space-y-3 rounded-2xl border border-[#C9A227]/60 bg-[#102E23]/95 p-3.5 shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <SheikhAvatar nameOrId="الشيخ سيد النقشبندي" size="md" />
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-[#F6D365]">
                    تواشيح الفجر
                  </h2>
                  <p className="truncate text-[11px] text-[#D6CEB8]/85">
                    {fajrTawasihEnabled ? fajrTawasihTimeLabel : 'ابتهالات الشيخ النقشبندي قبل الفجر'}
                  </p>
                </div>
              </div>
              <GoldSwitch
                checked={fajrTawasihEnabled}
                onChange={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    fajrTawasihEnabled: !prev.fajrTawasihEnabled,
                    fajrTawasihMinutesBeforeFajr:
                      prev.fajrTawasihMinutesBeforeFajr ?? 30,
                  }))
                }
                ariaLabel="تفعيل أو إيقاف تواشيح الفجر"
              />
            </div>

            {fajrTawasihEnabled && (
              <div className="space-y-2.5 border-t border-[#C9A227]/25 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-[#FCE38A]">
                    موعد التشغيل قبل الفجر:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[15, 20, 30, 45].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            fajrTawasihMinutesBeforeFajr: m,
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          fajrTawasihMinutes === m
                            ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                            : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                        }`}
                      >
                        {m} د
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  {TAWASIH_NAQSHABANDI.map((item) => {
                    const isSelected = settings.preferredTawasih === item.id;
                    const isPlayingThis = playingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${
                          isSelected
                            ? 'border-[#F6D365] bg-[#164030]'
                            : 'border-[#C9A227]/35 bg-[#0C241B]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              preferredTawasih: item.id,
                              fajrTawasihEnabled: true,
                            }))
                          }
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                        >
                          <SheikhAvatar nameOrId={item.reciterAr} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-white">
                              {item.titleAr}
                            </p>
                            <p className="truncate text-[10px] text-[#FCE38A]/85">
                              {item.reciterAr} · متاح أوفلاين ✓
                            </p>
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleVoicePreview(
                                {
                                  id: item.id,
                                  nameAr: item.titleAr,
                                  muezzinAr: item.reciterAr,
                                  locationAr: 'مصر',
                                  descAr: '',
                                  url: item.url,
                                  fallbackUrl: item.url,
                                },
                                adhanVolume,
                              )
                            }
                            aria-label="استماع"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C9A227]/50 bg-[#0B2219] text-[#F6D365]"
                          >
                            {isPlayingThis ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {isSelected && (
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6D365] text-[#0B231A]">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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

      {/* ==================== ADHAN VOICE PICKER MODAL (10 OFFLINE + 20 DOWNLOADABLE) ==================== */}
      {voiceModalOpen && (() => {
        const activeTargetVoiceId =
          voiceModalTarget === 'all'
            ? selectedAdhanVoice.id
            : resolveAdhanVoiceById(
                settings.perPrayerAdhan?.[voiceModalTarget] ||
                  settings.preferredAdhan,
              ).id;
        const applySelectedAdhanVoice = (voice: AdhanVoice) => {
          if (voiceModalTarget === 'all') {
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
            setStatusToast(`تم اختيار ${voice.muezzinAr} لجميع الصلوات الخمس ✓`);
          } else {
            const pKey = voiceModalTarget;
            onUpdateSettings((prev) => ({
              ...prev,
              perPrayerAdhan: {
                fajr: prev.perPrayerAdhan?.fajr || prev.preferredAdhan,
                dhuhr: prev.perPrayerAdhan?.dhuhr || prev.preferredAdhan,
                asr: prev.perPrayerAdhan?.asr || prev.preferredAdhan,
                maghrib: prev.perPrayerAdhan?.maghrib || prev.preferredAdhan,
                isha: prev.perPrayerAdhan?.isha || prev.preferredAdhan,
                [pKey]: voice.id,
              },
            }));
            setStatusToast(
              `تم تخصيص ${voice.muezzinAr} لصلاة ${PRAYER_NAMES_AR[pKey]} ✓`,
            );
          }
          void cacheAudioUrl(voice.url);
          if (voice.fallbackUrl) void cacheAudioUrl(voice.fallbackUrl);
          stopPreviewAudio();
          setVoiceModalOpen(false);
        };

        return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار صوت الأذان"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="flex max-h-[86vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#C9A227] bg-[#0D271E] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3">
              <div>
                <h3 className="text-base font-extrabold text-[#F6D365]">
                  {voiceModalTarget === 'all'
                    ? `اختيار صوت الأذان العام (${ADHAN_VOICES_30.length} صوت)`
                    : `اختيار مؤذن صلاة ${PRAYER_NAMES_AR[voiceModalTarget]}`}
                </h3>
                <p className="text-[10px] text-[#D6CEB8]/75">
                  {voiceModalTarget === 'all'
                    ? `${OFFLINE_ADHAN_VOICES_10.length} أصوات مدمجة بدون نت + ${DOWNLOADABLE_ADHAN_VOICES_20.length} صوت اختياري للتحميل`
                    : 'يتم تطبيق الصوت على هذا الفرض فقط دون تغيير باقي الصلوات'}
                </p>
              </div>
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
                  placeholder="ابحث باسم الشيخ أو المدينة..."
                  className="w-full bg-transparent text-xs text-white placeholder:text-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              {/* Custom Phone Audio Upload Section */}
              <div className="rounded-2xl border border-dashed border-[#C9A227]/60 bg-[#123829] p-3 text-center">
                <input
                  type="file"
                  ref={customFileInputRef}
                  accept="audio/*"
                  className="hidden"
                  onChange={handleUploadCustomAudio}
                />
                <button
                  type="button"
                  onClick={() => customFileInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F6D365] px-4 py-2.5 text-xs font-extrabold text-[#0B231A] shadow-md transition active:scale-95"
                >
                  <span>📁 رفع صوت جديد من الهاتف (MP3 / WAV)</span>
                </button>
                <p className="mt-1.5 text-[10px] text-[#D6CEB8]/80">
                  أضف أي ملف صوتي من ذاكرة هاتفك لاستخدامه كأذان
                </p>
              </div>

              {customVoicesList.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-xs font-extrabold text-[#F6D365]">
                      أصواتك المخصصة من الهاتف ({customVoicesList.length})
                    </h4>
                  </div>
                  {customVoicesList.map((voice) => {
                    const isSelected = activeTargetVoiceId === voice.id;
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
                          onClick={() => applySelectedAdhanVoice(voice)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                        >
                          <SheikhAvatar nameOrId={voice.muezzinAr} size="md" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-extrabold text-white">
                              {voice.nameAr}
                            </p>
                            <p className="truncate text-[11px] font-semibold text-amber-300">
                              صوت مخصص من الهاتف · {voice.estimatedMb ?? 0.5} ميجا
                            </p>
                          </div>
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
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteCustomVoice(voice.id, voice.nameAr)
                            }
                            aria-label="حذف"
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/55 bg-rose-950/40 text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {filteredOfflineVoices.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-xs font-extrabold text-[#F6D365]">
                      {OFFLINE_ADHAN_VOICES_10.length} أصوات أذان أوفلاين (مدمجة داخل التطبيق)
                    </h4>
                    <span className="text-[10px] font-bold text-emerald-300">
                      جاهزة فوراً
                    </span>
                  </div>
                  {filteredOfflineVoices.map((voice) => {
                    const isSelected = activeTargetVoiceId === voice.id;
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
                          onClick={() => applySelectedAdhanVoice(voice)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                        >
                          <SheikhAvatar nameOrId={voice.muezzinAr} size="md" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-extrabold text-white">
                              {voice.nameAr}
                            </p>
                            <p className="truncate text-[11px] font-semibold text-emerald-300/90">
                              متاح أوفلاين ✓ · {voice.estimatedMb ?? 0.5} ميجا
                            </p>
                          </div>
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
              )}

              {filteredDownloadableVoices.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="flex items-center gap-1 text-xs font-extrabold text-[#FCE38A]">
                      <Cloud className="h-3.5 w-3.5 text-[#F6D365]" />
                      <span>{DOWNLOADABLE_ADHAN_VOICES_20.length} صوت أذان إضافي (تحميل اختياري)</span>
                    </h4>
                    <span className="text-[10px] font-semibold text-[#D6CEB8]/75">
                      يعمل أوفلاين بعد الحفظ
                    </span>
                  </div>
                  {filteredDownloadableVoices.map((voice) => {
                    const isSelected = activeTargetVoiceId === voice.id;
                    const isPlayingThis = playingId === voice.id;
                    const dlState = getVoiceDownloadState(voice);
                    const offlineReady = isVoiceAvailableOffline(voice);
                    const isDownloading = dlState.status === 'downloading';

                    return (
                      <div
                        key={voice.id}
                        className={`space-y-2 rounded-2xl border p-2.5 ${
                          isSelected
                            ? 'border-[#F6D365] bg-[#164030]'
                            : 'border-[#C9A227]/35 bg-[#102E23]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!offlineReady) {
                                void downloadAdhanVoice(voice);
                                setStatusToast(
                                  `جاري تحميل ${voice.muezzinAr} لتشغيله أوفلاين...`,
                                );
                                return;
                              }
                              applySelectedAdhanVoice(voice);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                          >
                            <SheikhAvatar nameOrId={voice.muezzinAr} size="md" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-extrabold text-white">
                                {voice.nameAr}
                              </p>
                              <p className="flex items-center gap-1.5 truncate text-[11px]">
                                {offlineReady ? (
                                  <span className="font-semibold text-emerald-300">
                                    متاح أوفلاين ✓
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 text-[#D6CEB8]/80">
                                    <Cloud className="h-3 w-3 text-[#F6D365]" />
                                    <span>
                                      سحابي · {voice.estimatedMb ?? 1.5} ميجا
                                    </span>
                                  </span>
                                )}
                              </p>
                            </div>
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

                            {isDownloading ? (
                              <button
                                type="button"
                                onClick={() =>
                                  cancelAdhanVoiceDownload(voice.id)
                                }
                                aria-label="إلغاء التحميل"
                                className="flex h-9 items-center gap-1 rounded-xl border border-rose-500/60 bg-rose-950/50 px-2.5 text-[11px] font-bold text-rose-200"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>إلغاء</span>
                              </button>
                            ) : offlineReady ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void deleteDownloadedAdhanVoice(voice)
                                  }
                                  aria-label="حذف الملف المحمل"
                                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/40 bg-[#0B2219] text-rose-300"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applySelectedAdhanVoice(voice)}
                                  className={`flex h-9 items-center justify-center rounded-xl px-2.5 text-[11px] font-extrabold ${
                                    isSelected
                                      ? 'bg-[#F6D365] text-[#0B231A]'
                                      : 'border border-[#F6D365]/60 bg-[#0B2219] text-[#F6D365]'
                                  }`}
                                >
                                  {isSelected ? <Check className="h-4 w-4" /> : 'اختيار'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void downloadAdhanVoice(voice)}
                                aria-label="تحميل الصوت للعمل بدون نت"
                                className="flex h-9 items-center gap-1 rounded-xl bg-gradient-to-l from-[#F6D365] to-[#D4A738] px-2.5 text-[11px] font-extrabold text-[#0B231A]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>تحميل</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {isDownloading && (
                          <div className="space-y-1">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#091D16]">
                              <div
                                className="h-full rounded-full bg-gradient-to-l from-[#FCE38A] to-[#F6D365] transition-all duration-200"
                                style={{width: `${dlState.percent}%`}}
                              />
                            </div>
                            <p className="font-mono-num text-[10px] font-bold text-[#FCE38A]">
                              جاري التحميل... {dlState.percent}%
                            </p>
                          </div>
                        )}

                        {dlState.status === 'error' && dlState.errorAr && (
                          <p className="text-[10px] font-bold text-rose-300">
                            {dlState.errorAr}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* ==================== PRE-ADHAN 5 SHEIKH VOICES MODAL ==================== */}
      {preAdhanVoiceModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار صوت تنبيه ما قبل الأذان"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#C9A227] bg-[#0D271E] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3">
              <div>
                <h3 className="text-base font-extrabold text-[#F6D365]">
                  أصوات تنبيه ما قبل الأذان ({PRE_ADHAN_VOICES_10.length} أصوات أوفلاين)
                </h3>
                <p className="text-[10px] text-[#D6CEB8]/75">
                  جميع تنبيهات قبل الصلاة مدمجة هنا وتعمل بدون نت
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setPreAdhanVoiceModalOpen(false);
                }}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/40 text-[#F6D365]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              {/* Custom Phone Audio Upload Section */}
              <div className="rounded-2xl border border-dashed border-[#C9A227]/60 bg-[#123829] p-3 text-center">
                <input
                  type="file"
                  ref={customFileInputRef}
                  accept="audio/*"
                  className="hidden"
                  onChange={handleUploadCustomAudio}
                />
                <button
                  type="button"
                  onClick={() => customFileInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F6D365] px-4 py-2.5 text-xs font-extrabold text-[#0B231A] shadow-md transition active:scale-95"
                >
                  <span>📁 رفع صوت تنبيه من الهاتف</span>
                </button>
              </div>

              {customVoicesList.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-xs font-extrabold text-[#F6D365]">
                      أصواتك المخصصة ({customVoicesList.length})
                    </h4>
                  </div>
                  {customVoicesList.map((voice) => {
                    const isSelected = selectedPreAdhanVoice.id === voice.id;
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
                              preferredPreAdhanSound: voice.id,
                            }));
                            stopPreviewAudio();
                            setPreAdhanVoiceModalOpen(false);
                          }}
                          className="min-w-0 flex-1 text-right"
                        >
                          <p className="truncate text-sm font-extrabold text-white">
                            {voice.nameAr}
                          </p>
                          <p className="truncate text-[11px] font-semibold text-amber-300">
                            صوت مخصص من الهاتف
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
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteCustomVoice(voice.id, voice.nameAr)
                            }
                            aria-label="حذف"
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/55 bg-rose-950/40 text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {PRE_ADHAN_VOICES_10.map((voice) => {
                const isSelected = selectedPreAdhanVoice.id === voice.id;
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
                          preferredPreAdhanSound: voice.id,
                          preAdhanEnabled: true,
                        }));
                        stopPreviewAudio();
                        setPreAdhanVoiceModalOpen(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                    >
                      <SheikhAvatar nameOrId={voice.muezzinAr} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-white">
                          {voice.nameAr}
                        </p>
                        <p className="truncate text-[11px] font-semibold text-emerald-300/90">
                          {voice.muezzinAr} · متاح أوفلاين ✓
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleVoicePreview(voice, adhanVolume)}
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

      {/* ==================== QIYAM AL-LAYL 5 VOICES MODAL (2 OFFLINE + 3 DOWNLOADABLE) ==================== */}
      {qiyamVoiceModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار صوت قيام الليل"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#C9A227] bg-[#0D271E] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3">
              <div>
                <h3 className="text-base font-extrabold text-[#F6D365]">
                  أصوات قيام الليل ({QIYAM_VOICES_5.length} أوفلاين)
                </h3>
                <p className="text-[10px] text-[#D6CEB8]/75">
                  ابتهالات وتلاوات سورة المزمل لقيام الليل
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setQiyamVoiceModalOpen(false);
                }}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/40 text-[#F6D365]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {QIYAM_VOICES_5.map((voice) => {
                const isSelected = selectedQiyamVoice.id === voice.id;
                const isPlayingThis = playingId === voice.id;
                const dlState = getVoiceDownloadState(voice);
                const offlineReady = isVoiceAvailableOffline(voice);
                const isDownloading = dlState.status === 'downloading';

                return (
                  <div
                    key={voice.id}
                    className={`space-y-2 rounded-2xl border p-2.5 ${
                      isSelected
                        ? 'border-[#F6D365] bg-[#164030]'
                        : 'border-[#C9A227]/35 bg-[#102E23]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!offlineReady) {
                            void downloadAdhanVoice(voice);
                            setStatusToast(
                              `جاري تحميل ${voice.muezzinAr} لتشغيله أوفلاين...`,
                            );
                            return;
                          }
                          onUpdateSettings((prev) => ({
                            ...prev,
                            preferredQiyamSound: voice.id,
                          }));
                          stopPreviewAudio();
                          setQiyamVoiceModalOpen(false);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                      >
                        <SheikhAvatar nameOrId={voice.muezzinAr} size="md" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-white">
                            {voice.nameAr}
                          </p>
                          <p className="truncate text-[11px] font-semibold">
                            {offlineReady ? (
                              <span className="text-emerald-300">
                                {voice.muezzinAr} · متاح أوفلاين ✓
                              </span>
                            ) : (
                              <span className="text-[#D6CEB8]/80">
                                {voice.muezzinAr} · سحابي ({voice.estimatedMb ?? 3.5} ميجا)
                              </span>
                            )}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void toggleVoicePreview(voice, adhanVolume)}
                          aria-label="استماع"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/50 bg-[#0B2219] text-[#F6D365]"
                        >
                          {isPlayingThis ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                        </button>

                        {!voice.isOfflineBundled && isDownloading ? (
                          <button
                            type="button"
                            onClick={() => cancelAdhanVoiceDownload(voice.id)}
                            className="flex h-9 items-center gap-1 rounded-xl border border-rose-500/60 bg-rose-950/50 px-2.5 text-[11px] font-bold text-rose-200"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>إلغاء</span>
                          </button>
                        ) : !voice.isOfflineBundled && !offlineReady ? (
                          <button
                            type="button"
                            onClick={() => void downloadAdhanVoice(voice)}
                            className="flex h-9 items-center gap-1 rounded-xl bg-gradient-to-l from-[#F6D365] to-[#D4A738] px-2.5 text-[11px] font-extrabold text-[#0B231A]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>تحميل</span>
                          </button>
                        ) : (
                          <>
                            {!voice.isOfflineBundled && (
                              <button
                                type="button"
                                onClick={() =>
                                  void deleteDownloadedAdhanVoice(voice)
                                }
                                aria-label="حذف الملف المحمل"
                                className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/40 bg-[#0B2219] text-rose-300"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                            {isSelected && (
                              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6D365] text-[#0B231A]">
                                <Check className="h-4 w-4" />
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {isDownloading && (
                      <div className="space-y-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#091D16]">
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-[#FCE38A] to-[#F6D365]"
                            style={{width: `${dlState.percent}%`}}
                          />
                        </div>
                        <p className="font-mono-num text-[10px] font-bold text-[#FCE38A]">
                          جاري التحميل... {dlState.percent}%
                        </p>
                      </div>
                    )}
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
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                    >
                      <SheikhAvatar nameOrId={voice.muezzinAr} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-white">
                          {voice.nameAr}
                        </p>
                        <p className="truncate text-[11px] text-[#D6CEB8]/80">
                          {voice.muezzinAr}
                        </p>
                      </div>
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

      {/* ==================== RAMADAN & EID SETTINGS MODAL ==================== */}
      {ramadanModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إعداد شهر رمضان"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#C9A227] bg-[#0D271E] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-[#F6D365]" />
                <div>
                  <h3 className="text-base font-extrabold text-[#F6D365]">
                    إعداد شهر رمضان
                  </h3>
                  <p className="text-[10px] text-[#D6CEB8]/80">
                    السحور · الإفطار · مدفع رمضان · تكبيرات العيد
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setRamadanModalOpen(false);
                }}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/40 text-[#F6D365]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
              {/* 1) Suhoor Alert */}
              <div className="space-y-2.5 rounded-2xl border border-[#C9A227]/45 bg-[#102E23] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-white">
                      تفعيل تنبيه السحور
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#D6CEB8]/85">
                      {suhoorEnabled
                        ? `يعمل في رمضان: ${suhoorTimeLabel}`
                        : 'تنبيه قبل أذان الفجر خلال شهر رمضان المبارك'}
                    </p>
                  </div>
                  <GoldSwitch
                    checked={suhoorEnabled}
                    onChange={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        suhoorEnabled: !prev.suhoorEnabled,
                        suhoorMinutesBeforeFajr:
                          prev.suhoorMinutesBeforeFajr ?? 45,
                      }))
                    }
                    ariaLabel="تفعيل أو إيقاف تنبيه السحور"
                  />
                </div>
                {suhoorEnabled && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C9A227]/20 pt-2">
                    <span className="text-[11px] font-bold text-[#FCE38A]">
                      قبل أذان الفجر بـ:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[30, 45, 60, 90].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              suhoorMinutesBeforeFajr: m,
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            suhoorMinutes === m
                              ? 'border-[#F6D365] bg-[#F6D365] text-[#0B231A]'
                              : 'border-[#C9A227]/40 bg-[#0C241B] text-[#E6DFC8]'
                          }`}
                        >
                          {m} د
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 2) Ramadan Cannon & Iftar */}
              <div className="space-y-2.5 rounded-2xl border border-[#C9A227]/45 bg-[#102E23] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-white">
                      تفعيل تنبيه مدفع رمضان والإفطار
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#D6CEB8]/85">
                      ينطلق تلقائياً وقت أذان المغرب طوال شهر رمضان
                    </p>
                  </div>
                  <GoldSwitch
                    checked={ramadanCannonEnabled}
                    onChange={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        ramadanCannonEnabled: !prev.ramadanCannonEnabled,
                      }))
                    }
                    ariaLabel="تفعيل أو إيقاف مدفع رمضان والإفطار"
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#C9A227]/25 bg-[#0C241B] px-3 py-2 text-[11px]">
                  <span className="font-bold text-[#E6DFC8]">حالة الشهر الحالي:</span>
                  <span
                    className={`rounded-lg px-2 py-0.5 font-extrabold ${
                      isRamadanNow
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {isRamadanNow ? 'رمضان المبارك 🌙' : 'خارج رمضان'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void openUnifiedEventScreen('iftar', 'مدفع الإفطار')}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#C9A227]/50 bg-[#0C241B] text-xs font-bold text-[#FCE38A] active:scale-95"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>تجربة تنبيه الإفطار</span>
                </button>
              </div>

              {/* 3) Eid Takbeerat (strictly scheduled on actual Eid days) */}
              <div className="space-y-2.5 rounded-2xl border border-[#C9A227]/45 bg-[#102E23] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-white">
                      تفعيل تكبيرات العيد
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#D6CEB8]/85">
                      {eidStatus.detailAr}
                    </p>
                  </div>
                  <GoldSwitch
                    checked={eidTakbeeratEnabled}
                    onChange={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        eidTakbeeratEnabled: !prev.eidTakbeeratEnabled,
                      }))
                    }
                    ariaLabel="تفعيل أو إيقاف تكبيرات العيد"
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#C9A227]/25 bg-[#0C241B] px-3 py-2 text-[11px]">
                  <span className="font-bold text-[#E6DFC8]">التقويم الهجري:</span>
                  <span
                    className={`rounded-lg px-2 py-0.5 font-extrabold ${
                      eidStatus.isEid
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {eidStatus.labelAr}
                  </span>
                </div>

                <div className="space-y-1.5 pt-1">
                  {EID_TAKBEERAT_VOICES_3.map((item) => {
                    const isSelected = settings.preferredEidTakbeer === item.id;
                    const isPlayingThis = playingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${
                          isSelected
                            ? 'border-[#F6D365] bg-[#164030]'
                            : 'border-[#C9A227]/35 bg-[#0C241B]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              preferredEidTakbeer: item.id,
                              eidTakbeeratEnabled: true,
                            }))
                          }
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                        >
                          <SheikhAvatar nameOrId={item.reciterAr} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-white">
                              {item.titleAr}
                            </p>
                            <p className="truncate text-[10px] text-[#FCE38A]/85">
                              {item.reciterAr} · متاح أوفلاين ✓
                            </p>
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleVoicePreview(
                                {
                                  id: item.id,
                                  nameAr: item.titleAr,
                                  muezzinAr: item.reciterAr,
                                  locationAr: 'مكة المكرمة',
                                  descAr: '',
                                  url: item.url,
                                  fallbackUrl: item.url,
                                },
                                adhanVolume,
                              )
                            }
                            aria-label="استماع"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C9A227]/50 bg-[#0B2219] text-[#F6D365]"
                          >
                            {isPlayingThis ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {isSelected && (
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6D365] text-[#0B231A]">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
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
          prayerKey={videoPreview.prayerKey}
          voice={videoPreview.voice}
          cityAr={location.city}
          countryAr={location.country}
          now={now}
          schedule={dailyData.schedule}
          mode={videoPreview.mode || 'adhan'}
          isPreview
          postAdhanDuaEnabled={settings.postAdhanDuaEnabled ?? true}
          iqamahVoice={selectedIqamahVoice}
          iqamahMinutes={
            (videoPreview.prayerKey &&
            videoPreview.prayerKey !== 'sunrise'
              ? settings.iqamahMinutesByPrayer?.[videoPreview.prayerKey]
              : undefined) ?? iqamahMinutes
          }
          preAdhanVoice={selectedPreAdhanVoice}
          preAdhanMinutes={preAdhanMinutes}
          qiyamVoice={selectedQiyamVoice}
          qiyamTimeLabelAr={qiyamTimeLabelAr}
          adhanVolume={adhanVolume}
          iqamahVolume={iqamahVolume}
          postAdhanDuaVoice={selectedDuaVoice}
          postAdhanDuaDelaySeconds={settings.postAdhanDuaDelaySeconds ?? 135}
          onClose={() => setVideoPreview(null)}
        />
      )}

      {/* ==================== DIRECT FULLSCREEN ADHAN PREVIEW ==================== */}
      {showAdhanFullScreen && (
        <AdhanFullScreen
          prayerNameAr={`صلاة ${nextPrayerInfo.nameAr}`}
          prayerKey={nextPrayerInfo.key}
          voice={nextPrayerAdhanVoice}
          cityAr={location.city}
          countryAr={location.country}
          now={now}
          isPreview
          adhanVolume={adhanVolume}
          iqamahVolume={iqamahVolume}
          iqamahMinutes={
            settings.iqamahMinutesByPrayer?.[nextPrayerInfo.key] ??
            DEFAULT_IQAMAH_BY_PRAYER[nextPrayerInfo.key]
          }
          iqamahEnabled={iqamahEnabled}
          iqamahVoice={selectedIqamahVoice}
          postAdhanDuaEnabled={settings.postAdhanDuaEnabled ?? true}
          postAdhanDuaVoice={selectedDuaVoice}
          onClose={() => setShowAdhanFullScreen(false)}
        />
      )}
    </div>
  );
};
