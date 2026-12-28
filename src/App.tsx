import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Geolocation} from '@capacitor/geolocation';
import {
  BellRing,
  BookOpen,
  Check,
  Compass,
  Download,
  HeartHandshake,
  Home,
  Moon,
  Pause,
  Play,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import {
  AdhanPermissionGate,
  areCore4AdhanPermissionsGranted,
} from './components/AdhanPermissionGate';
import {AdhanLiveModal} from './components/AdhanLiveModal';
import {AdhanMuezzinView} from './components/AdhanMuezzinView';
import {AppUpdateDialog} from './components/AppUpdateDialog';
import {AzkarView} from './components/AzkarView';
import {HomeView} from './components/HomeView';
import {MoreView} from './components/MoreView';
import {PostPrayerDuaScreen} from './components/PostPrayerDuaScreen';
import {PWAInstallButton} from './components/PWAInstallButton';
import {QiblaView} from './components/QiblaView';
import {QuranTestModal} from './components/QuranTestModal';
import {QuranLaunchDirective, QuranView} from './components/QuranView';
import {SplashScreen} from './components/SplashScreen';
import {AZKAR_CATEGORIES} from './data/azkar';
import {INITIAL_QURAN_SEED} from './data/initialSeedData';
import {findNearestCity} from './data/cities';
import {
  ADHAN_VOICES_30,
  EID_TAKBEERAT_VOICES_3,
  IQAMAH_VOICES_10,
  MUEZZIN_POPUP_VOICES_5,
  POST_ADHAN_DUA,
  POST_ADHAN_DUA_VOICES_10,
  PRE_ADHAN_VOICES_10,
  TAWASIH_NAQSHABANDI,
  QIYAM_VOICES_5,
  getPreAdhanAudioUrl,
  resolveAdhanVoiceById,
  resolveIqamahVoiceById,
  resolvePostAdhanDuaVoiceById,
  resolvePreAdhanVoiceById,
  resolveQiyamVoiceById,
  resolveSalawatTrackById,
  SALAWAT_AUDIO_TRACKS,
} from './data/reciters';
import {useLocalStorage} from './hooks/useLocalStorage';
import {
  AdhanVoice,
  AppSettings,
  AzkarCategoryId,
  CompactSurah,
  DailyPrayerLog,
  KhatmaPlan,
  MemorizationTestResult,
  MoreSubPageId,
  PrayerTrackStatus,
  QuranBookmark,
  ReciterId,
  StoryCategoryId,
  TabId,
  TrackablePrayer,
  UserLocation,
} from './types';
import {
  AppAudioManager,
  getIsAdhanPlaying,
  registerExclusiveAudio,
  setIsAdhanPlaying,
} from './utils/audioFocus';
import {
  popHistoryEntrySilently,
  pushNavigationState,
  setRootBackHandler,
} from './utils/backNavigation';
import {getDateKey, getEidStatus, getHijriParts} from './utils/hijri';
import {
  BackgroundOfflineProgress,
  cancelFullOfflineBackgroundDownload,
  getCurrentOfflineProgress,
  hydrateOfflineStateFromIdb,
  loadOfflineJson,
  notifyNetworkOfflineToSw,
  notifyNetworkOnlineAutoResumeToSw,
  pauseFullOfflineBackgroundDownload,
  prewarmCoreOfflineTextData,
  prewarmTopThreeRecitersOffline,
  resolveOfflinePlayableUrl,
  resumeFullOfflineBackgroundDownload,
  subscribeOfflineDownloadState,
  syncOfflineContentUpdatesInBackground,
} from './utils/offlineAudioCache';
import {
  ensureInitialOfflineSeedData,
  readKhatmaFromIdb,
  readLastReadFromIdb,
  requestPersistentStorage,
  saveKhatmaToIdb,
  saveLastReadToIdb,
} from './utils/offlineDb';
import {
  computeDailyPrayerData,
  computeQiyamAlLaylTime,
  DEFAULT_PRAYER_OFFSETS,
  formatCountdown,
  formatTime12,
  hydrateMonthlyPrayerCacheFromIdb,
  precomputeMonthlyPrayerCache,
} from './utils/prayerTimes';
import {processPendingDownloadsIfReady} from './services/downloadManager';
import {
  AppVersionInfo,
  checkForAppUpdate,
  CURRENT_WEB_VERSION_CODE,
  CURRENT_WEB_VERSION_NAME,
  dismissAppUpdate,
  getApkDownloadStatus,
  getAppVersionInfo,
  installDownloadedApk,
  openInstallUnknownAppsSettings,
  setCustomUpdateFeedUrl,
  startApkUpdateDownload,
  subscribeUpdateDownloadProgress,
  UpdateCheckResult,
  UpdateDownloadProgress,
} from './services/appUpdater';
import {playRamadanCannonSound} from './utils/ramadanCannon';
import {
  AdhanSixPermissionKey,
  areAllRequiredPermissionsRealGranted,
  areMilitaryAdhanPermissionsGranted,
  captureLocationOnceIfNeeded,
  clearLegacyPermissionStorageFlags,
  getMissingAdhanPermissionsList,
  hasSavedLocationOnce,
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  isNativeCapacitorAndroid,
  markLocationSavedOnce,
  OPEN_SETTINGS_STEPS_AR,
  getOrCreateGlobalAudioContext,
  openAdhanPermissionSystemPage,
  openNativeOrBrowserSettings,
  RealPermissionSnapshot,
  requestAdhanCorePermissions,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from './utils/permissions';
import {
  checkIsNativeAudioPlaying,
  consumePendingNativeFullScreenAdhan,
  consumePendingPostPrayerDua,
  detectRuntimePlatform,
  dismissNativePrayerReminder,
  getDesktopBridge,
  getSavedNativeLocationPrefs,
  isNativeCallActive,
  saveNativeLocationPrefs,
  setNativeSalawatConfig,
  stopActiveNativeAdhan,
  subscribeNativeFullScreenAdhan,
  subscribeNativeLocalNotificationEvents,
  subscribeOpenPostPrayerDua,
  syncAlertsToNativePlatform,
  syncNativePrayerConfig,
  triggerBrandedNativeNotification,
} from './utils/nativeBridge';

let splashPlayedThisLaunch = false;
let updatePromptHandledThisLaunch = false;
const FIRED_ALERTS_STORAGE_KEY = 'alzahabi_fired_alerts_v1';
const SALAWAT_ANCHOR_STORAGE_KEY = 'alzahabi_salawat_anchor_v1';

function getOrInitSalawatAnchor(intervalMin: number): number {
  if (typeof window === 'undefined') return Date.now();
  try {
    const raw = window.localStorage.getItem(SALAWAT_ANCHOR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {ts?: number; interval?: number};
      if (
        typeof parsed.ts === 'number' &&
        parsed.ts > 0 &&
        parsed.interval === intervalMin
      ) {
        return parsed.ts;
      }
    }
    const ts = Date.now();
    window.localStorage.setItem(
      SALAWAT_ANCHOR_STORAGE_KEY,
      JSON.stringify({ts, interval: intervalMin}),
    );
    return ts;
  } catch {
    return Date.now();
  }
}

function readPersistedFiredAlerts(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(FIRED_ALERTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as Record<string, number>;
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const validKeys = Object.entries(parsed)
      .filter(([, ts]) => typeof ts === 'number' && ts >= cutoff)
      .map(([k]) => k);
    return new Set(validKeys);
  } catch {
    return new Set();
  }
}

function persistFiredAlert(key: string) {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(FIRED_ALERTS_STORAGE_KEY);
    const parsed: Record<string, number> = raw ? JSON.parse(raw) : {};
    const nowTs = Date.now();
    const cutoff = nowTs - 48 * 60 * 60 * 1000;
    const cleaned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && ts >= cutoff) cleaned[k] = ts;
    }
    cleaned[key] = nowTs;
    window.localStorage.setItem(FIRED_ALERTS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage limits
  }
}

const UNSET_LOCATION: UserLocation = {
  latitude: 0,
  longitude: 0,
  city: 'جاري تحديد الموقع...',
  country: '',
  isGps: false,
};

function isValidCoords(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    !(Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001)
  );
}

const DEFAULT_IQAMAH_MINUTES_BY_PRAYER: Record<TrackablePrayer, number> = {
  fajr: 20,
  dhuhr: 15,
  asr: 15,
  maghrib: 10,
  isha: 15,
};

function capitalizePrayerKey(
  pKey: TrackablePrayer,
): 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha' {
  switch (pKey) {
    case 'fajr':
      return 'Fajr';
    case 'dhuhr':
      return 'Dhuhr';
    case 'asr':
      return 'Asr';
    case 'maghrib':
      return 'Maghrib';
    case 'isha':
      return 'Isha';
  }
}

const DEFAULT_SETTINGS: AppSettings = {
  calculationMethod: 'UmmAlQura',
  madhab: 'Shafi',
  darkMode: true,
  quranFontSize: 22,
  tasbihSound: true,
  tasbihVibration: true,
  preferredReciter: 'alafasy',
  preferredAdhan: 'muezzin-makkah',
  perPrayerAdhan: {
    fajr: 'muezzin-makkah',
    dhuhr: 'muezzin-makkah',
    asr: 'muezzin-makkah',
    maghrib: 'muezzin-makkah',
    isha: 'muezzin-makkah',
  },
  enabledPrayers: {
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  },
  perPrayerAlertMode: {
    fajr: 'audio',
    sunrise: 'silent',
    dhuhr: 'audio',
    asr: 'audio',
    maghrib: 'audio',
    isha: 'audio',
  },
  preferredIqamah: 'iqamah-makkah',
  perPrayerIqamah: {
    fajr: 'iqamah-makkah',
    dhuhr: 'iqamah-makkah',
    asr: 'iqamah-makkah',
    maghrib: 'iqamah-makkah',
    isha: 'iqamah-makkah',
  },
  iqamahEnabled: true,
  iqamahMinutes: 20,
  iqamahMinutesByPrayer: {...DEFAULT_IQAMAH_MINUTES_BY_PRAYER},
  postAdhanDuaEnabled: true,
  preferredPostAdhanDua: 'dua-hisn',
  postAdhanDuaDelaySeconds: 135,
  qiyamEnabled: true,
  qiyamTimeMode: '10pm',
  preferredQiyamSound: 'qiyam-qunut-hisn',
  adhanVolume: 100,
  iqamahVolume: 100,
  autoLocationEnabled: true,
  preferredPreAdhanSound: 'pre-sheikh-alafasy',
  preferredTawasih: 'tawasih-naqshabandi-1',
  preferredEidTakbeer: 'eid-makkah-1',
  preferredFridayKahf: 'kahf-alafasy',
  adhanEnabled: true,
  preAdhanEnabled: true,
  preAdhanMinutes: 10,
  dstEnabled: false,
  timeFormat: '12',
  customFajrAngle: 18.5,
  customIshaAngle: 17.5,
  prayerOffsets: {...DEFAULT_PRAYER_OFFSETS},
  ramadanCannonEnabled: true,
  suhoorEnabled: false,
  suhoorMinutesBeforeFajr: 45,
  fajrTawasihEnabled: false,
  fajrTawasihMinutesBeforeFajr: 30,
  eidTakbeeratEnabled: false,
  fridayKahfReminder: false,
  postPrayerAzkarEnabled: true,
  backgroundAlertsEnabled: true,
  lockScreenKeepAlive: true,
  prayerConfirmReminderEnabled: true,
  salawatReminderEnabled: false,
  salawatIntervalMinutes: 10,
  preferredSalawatTrack: SALAWAT_AUDIO_TRACKS[0].id,
};

const NAV_ITEMS: Array<{id: TabId; labelAr: string; icon: typeof Home}> = [
  {id: 'home', labelAr: 'الرئيسية', icon: Home},
  {id: 'quran', labelAr: 'القرآن', icon: BookOpen},
  {id: 'adhan', labelAr: 'الأذان', icon: BellRing},
  {id: 'azkar', labelAr: 'الأذكار', icon: HeartHandshake},
  {id: 'qibla', labelAr: 'القبلة', icon: Compass},
  {id: 'settings', labelAr: 'الإعدادات', icon: Settings},
];

export interface LastReadPosition {
  surahNumber: number;
  ayahNumber: number;
  page: number;
  updatedAt: number;
}

interface AppContentProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  khatma: KhatmaPlan;
  setKhatma: React.Dispatch<React.SetStateAction<KhatmaPlan>>;
}

function AppContent({
  settings,
  setSettings,
  khatma,
  setKhatma,
}: AppContentProps) {

  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (splashPlayedThisLaunch) return false;
    splashPlayedThisLaunch = true;
    return true;
  });
  const showSplashRef = useRef(showSplash);
  showSplashRef.current = showSplash;
  const appMountSecRef = useRef(Math.floor(Date.now() / 1000));
  const handleSplashComplete = useCallback(() => {
    splashPlayedThisLaunch = true;
    setShowSplash(false);
  }, []);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [moreSubPage, setMoreSubPage] = useState<MoreSubPageId>('menu');
  const [storyCategory, setStoryCategory] =
    useState<StoryCategoryId>('prophets');
  const [quranDirective, setQuranDirective] =
    useState<QuranLaunchDirective | null>(null);
  const [directTestOpen, setDirectTestOpen] = useState(false);
  const [directTestSurahs, setDirectTestSurahs] =
    useState<CompactSurah[]>(INITIAL_QURAN_SEED);
  const [now, setNow] = useState<Date>(() => new Date());

  const [location, setLocation] = useLocalStorage<UserLocation>(
    'ana_muslim_location',
    UNSET_LOCATION,
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [notifPermState, setNotifPermState] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [showDeniedRecoveryDialog, setShowDeniedRecoveryDialog] =
    useState(false);
  const [adhanPermSnapshot, setAdhanPermSnapshot] =
    useState<RealPermissionSnapshot>(INITIAL_REAL_PERMISSION_SNAPSHOT);
  const [adhanPermChecked, setAdhanPermChecked] = useState(false);
  const adhanWasPreviouslyGrantedRef = useRef(false);
  const [adhanPermRevoked, setAdhanPermRevoked] = useState(false);
  const [adhanGateOpen, setAdhanGateOpen] = useState(false);
  const [postPrayerDuaOpen, setPostPrayerDuaOpen] = useState<{
    prayerNameAr?: string;
  } | null>(null);
  const [justUpdatedToast, setJustUpdatedToast] = useState<string | null>(null);

  const syncAllRealPermissions = useCallback(async () => {
    try {
      const {allGranted, snapshot: snap} =
        await areAllRequiredPermissionsRealGranted();
      setAdhanPermSnapshot(snap);
      setAdhanPermChecked(true);
      if (allGranted) {
        adhanWasPreviouslyGrantedRef.current = true;
        setAdhanPermRevoked(false);
      } else if (adhanWasPreviouslyGrantedRef.current) {
        setAdhanPermRevoked(true);
      }
      const nStatus = snap.notifications.status;
      setNotifPermState(
        nStatus === 'granted'
          ? 'granted'
          : nStatus === 'denied'
            ? 'denied'
            : nStatus === 'unsupported'
              ? 'unsupported'
              : 'default',
      );
    } catch {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setNotifPermState(Notification.permission);
      }
    }
  }, []);

  useEffect(() => {
    clearLegacyPermissionStorageFlags();
    void syncAllRealPermissions();
    const unsub = subscribePermissionChanges(() => {
      void syncAllRealPermissions();
    });
    return () => {
      unsub();
    };
  }, [syncAllRealPermissions]);

  // Do NOT open mandatory permission gates on the Home page at startup.
  // Mandatory Adhan permissions are shown ONLY when the user enters the Adhan section.

  useEffect(() => {
    if (activeTab === 'adhan') {
      void syncAllRealPermissions();
    }
  }, [activeTab, syncAllRealPermissions]);

  const [bookmarks, setBookmarks] = useLocalStorage<QuranBookmark[]>(
    'ana_muslim_bookmarks',
    [],
  );

  const [testHistory, setTestHistory] = useLocalStorage<
    MemorizationTestResult[]
  >('ana_muslim_test_history', []);

  const [lastRead, setLastRead] = useLocalStorage<LastReadPosition>(
    'alzahabi_last_read_v1',
    {
      surahNumber: 1,
      ayahNumber: 1,
      page: 1,
      updatedAt: Date.now(),
    },
  );

  const [azkarLog, setAzkarLog] = useLocalStorage<{
    date: string;
    counts: Record<string, number>;
  }>('ana_muslim_azkar', {
    date: getDateKey(new Date()),
    counts: {},
  });

  const [prayerLog, setPrayerLog] = useLocalStorage<DailyPrayerLog>(
    'ana_muslim_prayer_log',
    {},
  );

  // Hydrate Khatma & LastRead permanently from IndexedDB on boot and persist every change
  const idbKhatmaHydratedRef = useRef(false);
  useEffect(() => {
    void (async () => {
      const [idbLastRead, idbKhatma] = await Promise.all([
        readLastReadFromIdb(),
        readKhatmaFromIdb(),
      ]);
      if (idbLastRead && idbLastRead.page >= 1 && idbLastRead.page <= 604) {
        setLastRead((prev) =>
          idbLastRead.updatedAt > prev.updatedAt ? idbLastRead : prev,
        );
      }
      if (
        idbKhatma &&
        Array.isArray(idbKhatma.completedPages) &&
        idbKhatma.completedPages.length > 0
      ) {
        setKhatma((prev) =>
          idbKhatma.completedPages.length > prev.completedPages.length
            ? idbKhatma
            : prev,
        );
      }
      idbKhatmaHydratedRef.current = true;
    })();
  }, [setKhatma, setLastRead]);

  useEffect(() => {
    if (!idbKhatmaHydratedRef.current) return;
    void saveLastReadToIdb(lastRead);
  }, [lastRead]);

  useEffect(() => {
    if (!idbKhatmaHydratedRef.current) return;
    void saveKhatmaToIdb(khatma);
  }, [khatma]);

  // Live Adhan & Special Events Banner State
  const [adhanBanner, setAdhanBanner] = useState<{
    text: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [liveAdhanModal, setLiveAdhanModal] = useState<{
    prayerNameAr: string;
    prayerKey?: TrackablePrayer;
    voice: AdhanVoice;
    mode?: 'pre-adhan' | 'adhan' | 'iqamah' | 'qiyam' | 'dua';
    nativeManagedAudio?: boolean;
  } | null>(null);
  const adhanAudioRef = useRef<HTMLAudioElement | null>(null);
  const triggeredAlertsRef = useRef<Set<string>>(readPersistedFiredAlerts());
  const navStateRef = useRef<{
    activeTab: TabId;
    moreSubPage: MoreSubPageId;
    storyCategory: StoryCategoryId;
  }>({
    activeTab: 'home',
    moreSubPage: 'menu',
    storyCategory: 'prophets',
  });
  navStateRef.current = {activeTab, moreSubPage, storyCategory};

  const navHistoryRef = useRef<
    Array<{
      activeTab: TabId;
      moreSubPage: MoreSubPageId;
      storyCategory: StoryCategoryId;
      scrollTop: number;
    }>
  >([]);
  const pendingScrollRestoreRef = useRef<number | null>(null);

  const mainScrollRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const target = pendingScrollRestoreRef.current;
    pendingScrollRestoreRef.current = null;
    const el = mainScrollRef.current;
    if (!el) return;
    if (target === null) return;

    el.scrollTop = target;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = target;
      }
      raf2 = window.requestAnimationFrame(() => {
        if (mainScrollRef.current && target > 0) {
          mainScrollRef.current.scrollTop = target;
        }
      });
    });
    const t =
      target > 0
        ? window.setTimeout(() => {
            if (mainScrollRef.current) {
              mainScrollRef.current.scrollTop = target;
            }
          }, 45)
        : 0;
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      if (t) window.clearTimeout(t);
    };
  }, [activeTab, moreSubPage, storyCategory]);

  const navigateForward = useCallback(
    (next: {
      activeTab: TabId;
      moreSubPage: MoreSubPageId;
      storyCategory?: StoryCategoryId;
      tag: string;
    }) => {
      const cur = navStateRef.current;
      const effectiveNextStory = next.storyCategory ?? cur.storyCategory;
      if (
        cur.activeTab === next.activeTab &&
        cur.moreSubPage === next.moreSubPage &&
        cur.storyCategory === effectiveNextStory
      ) {
        mainScrollRef.current?.scrollTo({top: 0, behavior: 'smooth'});
        return;
      }

      const currentScroll = mainScrollRef.current?.scrollTop ?? 0;
      navHistoryRef.current = [
        ...navHistoryRef.current.slice(-39),
        {
          activeTab: cur.activeTab,
          moreSubPage: cur.moreSubPage,
          storyCategory: cur.storyCategory,
          scrollTop: currentScroll,
        },
      ];
      pendingScrollRestoreRef.current = 0;
      pushNavigationState(next.tag);
      setActiveTab(next.activeTab);
      setMoreSubPage(next.moreSubPage);
      if (next.storyCategory) {
        setStoryCategory(next.storyCategory);
      }
    },
    [],
  );

  const navigateBackFromStack = useCallback((fromHardwarePop: boolean) => {
    const prev = navHistoryRef.current.pop();
    if (prev) {
      pendingScrollRestoreRef.current = prev.scrollTop;
      setActiveTab(prev.activeTab);
      setMoreSubPage(prev.moreSubPage);
      setStoryCategory(prev.storyCategory);
      if (!fromHardwarePop) {
        popHistoryEntrySilently();
      }
      return true;
    }

    const {activeTab: tab, moreSubPage: sub} = navStateRef.current;
    if (tab === 'more' && sub !== 'menu') {
      pendingScrollRestoreRef.current = 0;
      setMoreSubPage('menu');
      if (!fromHardwarePop) popHistoryEntrySilently();
      return true;
    }
    if (tab === 'settings' && sub !== 'settings') {
      pendingScrollRestoreRef.current = 0;
      setMoreSubPage('settings');
      if (!fromHardwarePop) popHistoryEntrySilently();
      return true;
    }
    if (tab !== 'home') {
      pendingScrollRestoreRef.current = 0;
      setActiveTab('home');
      setMoreSubPage('menu');
      if (!fromHardwarePop) popHistoryEntrySilently();
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    setRootBackHandler(() => navigateBackFromStack(true));
    return () => setRootBackHandler(null);
  }, [navigateBackFromStack]);

  const [appVersionInfo, setAppVersionInfo] = useState<AppVersionInfo>({
    versionCode: CURRENT_WEB_VERSION_CODE,
    versionName: CURRENT_WEB_VERSION_NAME,
    packageName: 'com.alzahabi.adhan.app',
    canInstallPackages: true,
    defaultUpdateUrl: '',
  });
  const [availableUpdate, setAvailableUpdate] =
    useState<UpdateCheckResult | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateDownloadProgress, setUpdateDownloadProgress] =
    useState<UpdateDownloadProgress | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateCheckLoading, setUpdateCheckLoading] = useState(false);
  const [manualUpdateNotice, setManualUpdateNotice] = useState<string | null>(
    null,
  );
  const autoUpdateCheckedRef = useRef(false);

  useEffect(() => {
    let active = true;
    let toastTimer: number | null = null;
    void (async () => {
      try {
        const info = await getAppVersionInfo();
        if (active) {
          setAppVersionInfo(info);
          if (info.justUpdated) {
            setJustUpdatedToast(
              `تم التحديث بنجاح ✅ (الإصدار v${info.versionName})`,
            );
            toastTimer = window.setTimeout(() => {
              if (active) setJustUpdatedToast(null);
            }, 8500);
          }
        }
        const dlStatus = await getApkDownloadStatus();
        if (active && dlStatus && dlStatus.status !== 'idle') {
          setUpdateDownloadProgress(dlStatus);
        }
      } catch {
        // ignore startup info failure
      }
    })();

    const unsub = subscribeUpdateDownloadProgress((prog) => {
      if (!active) return;
      setUpdateDownloadProgress(prog);
      if (prog.status === 'failed') {
        setUpdateError('توقف التحميل أو تعذر إكماله، حاول مرة أخرى');
      } else if (prog.status === 'running' || prog.status === 'successful') {
        setUpdateError(null);
      }
    });

    const timer = window.setTimeout(() => {
      if (autoUpdateCheckedRef.current || updatePromptHandledThisLaunch) {
        return;
      }
      autoUpdateCheckedRef.current = true;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void checkForAppUpdate({force: false})
        .then((res) => {
          if (!active || updatePromptHandledThisLaunch) return;
          if (
            res.updateAvailable &&
            res.latestVersionCode > res.currentVersionCode &&
            !res.isGooglePlay
          ) {
            setAvailableUpdate(res);
          }
        })
        .catch(() => {
          // silent on background auto-check if offline or unreachable
        });
    }, 1200);

    return () => {
      active = false;
      unsub();
      window.clearTimeout(timer);
      if (toastTimer !== null) window.clearTimeout(toastTimer);
    };
  }, []);

  const handleManualCheckForUpdate = useCallback(async () => {
    setUpdateCheckLoading(true);
    setManualUpdateNotice(null);
    setUpdateError(null);
    try {
      const res = await checkForAppUpdate({force: true});
      if (res.isGooglePlay) {
        setManualUpdateNotice(
          `التطبيق يعمل بنسخة متجر Google Play ويتم تحديثه تلقائيًا بأمان عبر المتجر (v${res.currentVersionName} · كود ${res.currentVersionCode}) ✓`,
        );
      } else if (
        res.updateAvailable &&
        res.latestVersionCode > res.currentVersionCode
      ) {
        setAvailableUpdate(res);
        setUpdateModalOpen(true);
        setManualUpdateNotice(
          `يوجد تحديث جديد متاح: v${res.latestVersionName} (كود ${res.latestVersionCode})`,
        );
      } else if (!res.configured) {
        setManualUpdateNotice(
          'أدخل رابط version.json على GitHub أو حدّث التطبيق عبر GitHub Release ليتم الفحص.',
        );
      } else {
        setManualUpdateNotice(
          `أنت تستخدم أحدث إصدار حاليًا (v${res.currentVersionName} · كود ${res.currentVersionCode}) ✓`,
        );
      }
    } catch {
      setManualUpdateNotice('تعذر الاتصال بخادم التحديثات، تحقق من الإنترنت ثم حاول مجددًا.');
    } finally {
      setUpdateCheckLoading(false);
    }
  }, []);

  const handleStartUpdateDownload = useCallback(async () => {
    if (!availableUpdate?.apkUrl) return;
    updatePromptHandledThisLaunch = true;
    setUpdateError(null);
    try {
      const prog = await startApkUpdateDownload({
        apkUrl: availableUpdate.apkUrl,
        versionName: availableUpdate.latestVersionName,
        versionCode: availableUpdate.latestVersionCode,
      });
      setUpdateDownloadProgress(prog);
    } catch {
      setUpdateError('تعذر بدء تحميل التحديث، تحقق من اتصال الإنترنت');
    }
  }, [availableUpdate]);

  const handleInstallDownloadedUpdate = useCallback(async () => {
    setUpdateError(null);
    try {
      const res = await installDownloadedApk();
      if (res.needsInstallPermission) {
        setUpdateDownloadProgress((prev) =>
          prev
            ? {...prev, needsInstallPermission: true, status: 'needs_permission'}
            : {
                downloadId: -1,
                status: 'needs_permission',
                progress: 100,
                downloadedBytes: 0,
                totalBytes: 0,
                needsInstallPermission: true,
              },
        );
      }
    } catch {
      setUpdateError('تعذر فتح شاشة التثبيت، افتح إعدادات التثبيت ثم حاول مجددًا');
    }
  }, []);

  const handleOpenUnknownAppsPermission = useCallback(async () => {
    await openInstallUnknownAppsSettings();
  }, []);

  const handleSaveUpdateFeedUrl = useCallback(async (url: string) => {
    const resolved = await setCustomUpdateFeedUrl(url);
    setAppVersionInfo((prev) => ({...prev, defaultUpdateUrl: resolved}));
  }, []);

  // Automatic live GPS detection via @capacitor/geolocation (no fixed city fallback)
  // Refreshes automatically every day at 00:05 local time.
  const firstRunLocationInitRef = useRef(false);
  const locationPrefsReadyRef = useRef(false);
  const lastDailyGpsRefreshRef = useRef<string>('');

  const refreshLiveGpsLocation = useCallback(async (): Promise<boolean> => {
    try {
      let coords: {latitude: number; longitude: number} | null = null;
      try {
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
        if (isValidCoords(pos?.coords?.latitude, pos?.coords?.longitude)) {
          coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          };
        }
      } catch {
        if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
          coords = await new Promise<{latitude: number; longitude: number} | null>(
            (resolve) => {
              navigator.geolocation.getCurrentPosition(
                (p) => {
                  if (isValidCoords(p?.coords?.latitude, p?.coords?.longitude)) {
                    resolve({
                      latitude: p.coords.latitude,
                      longitude: p.coords.longitude,
                    });
                  } else {
                    resolve(null);
                  }
                },
                () => resolve(null),
                {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
              );
            },
          );
        }
      }

      if (!coords) return false;
      const nearest = findNearestCity(coords.latitude, coords.longitude);
      const nextLoc: UserLocation = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        city: nearest.city,
        country: nearest.country,
        isGps: true,
      };
      markLocationSavedOnce();
      setLocation(nextLoc);
      locationPrefsReadyRef.current = true;
      await saveNativeLocationPrefs({...nextLoc, savedOnce: true});
      return true;
    } catch {
      return false;
    }
  }, [setLocation]);

  useEffect(() => {
    if (firstRunLocationInitRef.current || typeof window === 'undefined') return;
    firstRunLocationInitRef.current = true;

    void (async () => {
      try {
        const nativeSaved = await getSavedNativeLocationPrefs();
        if (
          nativeSaved &&
          isValidCoords(nativeSaved.latitude, nativeSaved.longitude)
        ) {
          const lat = nativeSaved.latitude as number;
          const lon = nativeSaved.longitude as number;
          const resolvedCity =
            nativeSaved.city || findNearestCity(lat, lon).city;
          const resolvedCountry =
            nativeSaved.country || findNearestCity(lat, lon).country;
          markLocationSavedOnce();
          setLocation({
            latitude: lat,
            longitude: lon,
            city: resolvedCity,
            country: resolvedCountry,
            isGps: Boolean(nativeSaved.isGps),
          });
          locationPrefsReadyRef.current = true;
          return;
        }

        if (isValidCoords(location.latitude, location.longitude)) {
          locationPrefsReadyRef.current = true;
          await saveNativeLocationPrefs({
            latitude: location.latitude,
            longitude: location.longitude,
            city:
              location.city ||
              findNearestCity(location.latitude, location.longitude).city,
            country:
              location.country ||
              findNearestCity(location.latitude, location.longitude).country,
            isGps: Boolean(location.isGps),
            savedOnce: true,
          });
          return;
        }

        await refreshLiveGpsLocation();
      } finally {
        locationPrefsReadyRef.current = true;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timerId: number | null = null;
    let cancelled = false;

    const scheduleNext0005 = () => {
      if (cancelled) return;
      const current = new Date();
      const target = new Date(current);
      target.setHours(0, 5, 0, 0);
      if (target.getTime() <= current.getTime()) {
        target.setDate(target.getDate() + 1);
      }
      const delay = Math.max(1000, target.getTime() - current.getTime());
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const dKey = getDateKey(new Date());
        if (lastDailyGpsRefreshRef.current !== dKey) {
          lastDailyGpsRefreshRef.current = dKey;
          void refreshLiveGpsLocation();
        }
        scheduleNext0005();
      }, delay);
    };

    scheduleNext0005();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [refreshLiveGpsLocation]);

  useEffect(() => {
    if (!locationPrefsReadyRef.current) return;
    if (!isValidCoords(location.latitude, location.longitude)) return;
    void saveNativeLocationPrefs({
      latitude: location.latitude,
      longitude: location.longitude,
      city: location.city,
      country: location.country,
      isGps: location.isGps,
      savedOnce: true,
    });
  }, [location.latitude, location.longitude, location.city, location.country, location.isGps]);

  // Unlock Web Audio cleanly on first user interaction (no silent looping WAV to avoid speaker hiss)
  const unlockAudioEngine = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      if (!adhanAudioRef.current) {
        adhanAudioRef.current = new Audio();
        adhanAudioRef.current.preload = 'auto';
      }
      const adhanEl = adhanAudioRef.current;
      adhanEl.volume = 1;
      adhanEl.muted = false;
      getOrCreateGlobalAudioContext();
      setSessionAudioUnlocked(true);
      setAudioUnlocked(true);
    } catch {
      setSessionAudioUnlocked(true);
      setAudioUnlocked(true);
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || audioUnlocked) return;
    const onFirstGesture = () => {
      unlockAudioEngine();
    };
    document.addEventListener('pointerdown', onFirstGesture, {
      once: true,
      passive: true,
    });
    return () => {
      document.removeEventListener('pointerdown', onFirstGesture);
    };
  }, [audioUnlocked, unlockAudioEngine]);

  // Unified full offline pack progress state + automatic network offline/online resume & updates
  const [offlineDl, setOfflineDl] = useState<BackgroundOfflineProgress>(() =>
    getCurrentOfflineProgress(),
  );
  const [offlineDoneBannerVisible, setOfflineDoneBannerVisible] =
    useState(false);
  const prevOfflineDlStatusRef = useRef<BackgroundOfflineProgress['status']>(
    offlineDl.status,
  );

  useEffect(() => {
    void requestPersistentStorage();
    void ensureInitialOfflineSeedData();
    void hydrateOfflineStateFromIdb();
    void hydrateMonthlyPrayerCacheFromIdb();

    const unsub = subscribeOfflineDownloadState((next) => {
      const prevStatus = prevOfflineDlStatusRef.current;
      prevOfflineDlStatusRef.current = next.status;
      setOfflineDl(next);
      if (
        next.status === 'completed' &&
        (prevStatus === 'downloading' || prevStatus === 'paused')
      ) {
        setOfflineDoneBannerVisible(true);
      } else if (next.status !== 'completed') {
        setOfflineDoneBannerVisible(false);
      }
    });

    const handleOffline = () => {
      void notifyNetworkOfflineToSw();
    };
    const handleOnline = () => {
      void notifyNetworkOnlineAutoResumeToSw();
      void syncOfflineContentUpdatesInBackground(settings.preferredReciter);
      void processPendingDownloadsIfReady();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (navigator.onLine) {
          void notifyNetworkOnlineAutoResumeToSw();
          void syncOfflineContentUpdatesInBackground(settings.preferredReciter);
          void processPendingDownloadsIfReady();
        } else {
          void notifyNetworkOfflineToSw();
        }
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsub();
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [settings.preferredReciter]);

  // Pre-warm ONLY local bundled core text & local audio (zero external network fetches on startup)
  const corePrewarmedRef = useRef(false);
  useEffect(() => {
    if (corePrewarmedRef.current) return;
    corePrewarmedRef.current = true;
    const t = window.setTimeout(() => {
      void prewarmCoreOfflineTextData(settings.preferredReciter);
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        window.setTimeout(() => {
          void prewarmTopThreeRecitersOffline();
        }, 1800);
      }
    }, 350);
    return () => window.clearTimeout(t);
  }, [settings.preferredReciter]);

  // Lock-Screen MediaSession metadata + WakeLock (without looping 8kHz silent audio to keep speaker clean)
  useEffect(() => {
    if (
      showSplash ||
      !(settings.adhanEnabled || settings.salawatReminderEnabled) ||
      !settings.lockScreenKeepAlive ||
      typeof window === 'undefined'
    ) {
      return;
    }

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: settings.salawatReminderEnabled
            ? 'المؤذن الذهبي ومذكّر الصلاة على النبي ﷺ نشط'
            : 'المؤذن الإلكتروني الذهبي نشط',
          artist: `${location.city} · يعمل في الخلفية`,
          album: 'البرنامج الإسلامي الذهبي',
        });
      } catch {
        // ignore unsupported mediaSession
      }
    }

    let wakeSentinel: {release?: () => Promise<void>} | null = null;
    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: {request: (type: string) => Promise<{release?: () => Promise<void>}>};
    };
    if (navWithWakeLock.wakeLock) {
      navWithWakeLock.wakeLock
        .request('screen')
        .then((s) => {
          wakeSentinel = s;
        })
        .catch(() => {});
    }

    return () => {
      wakeSentinel?.release?.().catch(() => {});
    };
  }, [
    showSplash,
    settings.adhanEnabled,
    settings.salawatReminderEnabled,
    settings.lockScreenKeepAlive,
    location.city,
  ]);

  const showSystemNotification = useCallback(
    (title: string, body: string, tag: string, audioUrl?: string) => {
      const brandedTitle = title || 'الإسلامي الذهبي';
      void triggerBrandedNativeNotification(
        brandedTitle,
        body,
        tag,
        audioUrl,
      ).then((handledNatively) => {
        if (handledNatively) return;
        if (
          typeof window === 'undefined' ||
          !('Notification' in window) ||
          Notification.permission !== 'granted'
        ) {
          return;
        }
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) => {
              reg.showNotification(brandedTitle, {
                body,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                tag,
                dir: 'rtl',
                lang: 'ar',
              });
            })
            .catch(() => {
              try {
                new Notification(brandedTitle, {
                  body,
                  icon: '/pwa-192x192.png',
                  tag,
                });
              } catch {
                // ignore
              }
            });
        } else {
          try {
            new Notification(brandedTitle, {
              body,
              icon: '/pwa-192x192.png',
              tag,
            });
          } catch {
            // ignore
          }
        }
      });
    },
    [],
  );

  const playManagedAudio = useCallback((url: string, volumePercent = 100) => {
    const attemptPlay = () => {
      void isNativeCallActive().then((callActive) => {
        if (callActive) {
          window.setTimeout(attemptPlay, 30000);
          return;
        }
        void stopActiveNativeAdhan();
        AppAudioManager.getInstance().stopAndRelease();
        const el = new Audio();
        el.preload = 'auto';
        el.volume = Math.max(0, Math.min(1, volumePercent / 100));
        el.muted = false;
        el.onended = () => {
          setIsAdhanPlaying(false);
          if (adhanAudioRef.current === el) {
            adhanAudioRef.current = null;
          }
        };
        el.onerror = () => {
          setIsAdhanPlaying(false);
          if (adhanAudioRef.current === el) {
            adhanAudioRef.current = null;
          }
        };
        adhanAudioRef.current = el;
        registerExclusiveAudio(el, () => {
          setIsAdhanPlaying(false);
          if (adhanAudioRef.current === el) {
            adhanAudioRef.current = null;
          }
        });
        void resolveOfflinePlayableUrl(url).then((playableUrl) => {
          el.src = playableUrl;
          el.load();
          el.play().catch(() => {
            setIsAdhanPlaying(false);
          });
        });
      });
    };
    attemptPlay();
  }, []);

  const playPostPrayerAzkar = useCallback(() => {
    void stopActiveNativeAdhan();
    AppAudioManager.getInstance().stopAndRelease();
    setPostPrayerDuaOpen({prayerNameAr: liveAdhanModal?.prayerNameAr});
  }, [liveAdhanModal]);

  const isForcedBlackGold =
    settings.darkMode ||
    (activeTab === 'more' && moreSubPage === 'prayer_guide');

  useEffect(() => {
    const root = document.documentElement;
    if (isForcedBlackGold) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isForcedBlackGold]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Listen to Service Worker background notification clicks & query string triggers
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const playAlertUrl = params.get('playAlert');
    const alertTypeParam = params.get('alertType');
    const prayerParam = params.get('prayer');
    const voiceIdParam = params.get('voiceId');
    const openMuezzin = params.get('openMuezzin');
    const tabParam = params.get('tab');
    if (playAlertUrl) {
      const matchedVoice =
        MUEZZIN_POPUP_VOICES_5.find((v) => v.id === voiceIdParam) ||
        ADHAN_VOICES_30.find((v) => v.id === voiceIdParam) ||
        IQAMAH_VOICES_10.find((v) => v.id === voiceIdParam) ||
        POST_ADHAN_DUA_VOICES_10.find((v) => v.id === voiceIdParam) ||
        PRE_ADHAN_VOICES_10.find((v) => v.id === voiceIdParam) ||
        QIYAM_VOICES_5.find((v) => v.id === voiceIdParam) ||
        MUEZZIN_POPUP_VOICES_5.find((v) => v.url === playAlertUrl) ||
        ADHAN_VOICES_30.find((v) => v.url === playAlertUrl) ||
        QIYAM_VOICES_5.find((v) => v.url === playAlertUrl);
      if (matchedVoice) {
        const isPreAdhanMode =
          alertTypeParam === 'pre-adhan' ||
          PRE_ADHAN_VOICES_10.some((p) => p.id === matchedVoice.id);
        const isQiyamMode =
          alertTypeParam === 'qiyam' ||
          QIYAM_VOICES_5.some((q) => q.id === matchedVoice.id);
        const isIqamahMode =
          alertTypeParam === 'iqamah' ||
          IQAMAH_VOICES_10.some((i) => i.id === matchedVoice.id);
        const isDuaMode =
          alertTypeParam === 'post-adhan-dua' ||
          POST_ADHAN_DUA_VOICES_10.some((d) => d.id === matchedVoice.id);
        setLiveAdhanModal({
          prayerNameAr: isQiyamMode ? 'قيام الليل' : prayerParam || 'الصلاة',
          voice: matchedVoice,
          mode: isPreAdhanMode
            ? 'pre-adhan'
            : isQiyamMode
              ? 'qiyam'
              : isDuaMode
                ? 'dua'
                : isIqamahMode
                  ? 'iqamah'
                  : 'adhan',
        });
      } else {
        setAdhanBanner({
          text: prayerParam
            ? `تنبيه المؤذن الإلكتروني — ${prayerParam}`
            : 'تنبيه المؤذن الإلكتروني — حان وقت الذكر أو الصلاة',
        });
        playManagedAudio(playAlertUrl);
      }
      window.history.replaceState({}, '', window.location.pathname);
    } else if (openMuezzin) {
      setActiveTab('adhan');
      setMoreSubPage('menu');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (
      tabParam === 'quran' ||
      tabParam === 'adhan' ||
      tabParam === 'azkar' ||
      tabParam === 'qibla' ||
      tabParam === 'settings' ||
      tabParam === 'more'
    ) {
      setActiveTab(tabParam);
      if (tabParam === 'settings') setMoreSubPage('settings');
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (!('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data?.type === 'MARK_PRAYER_CONFIRMED' && data.dateKey && data.prayerKey) {
        const pKey = data.prayerKey as TrackablePrayer;
        setPrayerLog((prev) => {
          const existingDay = prev[data.dateKey] || {
            fajr: 'none',
            dhuhr: 'none',
            asr: 'none',
            maghrib: 'none',
            isha: 'none',
          };
          return {
            ...prev,
            [data.dateKey]: {
              ...existingDay,
              [pKey]: 'ontime',
            },
          };
        });
        return;
      }

      if (data?.type === 'DISMISSED_PRAYERS_SNAPSHOT' && data.dismissed) {
        const dismissedMap = data.dismissed as Record<string, number>;
        const entries = Object.keys(dismissedMap);
        if (entries.length > 0) {
          setPrayerLog((prev) => {
            let changed = false;
            const next = {...prev};
            for (const composite of entries) {
              const lastDash = composite.lastIndexOf('-');
              if (lastDash <= 0) continue;
              const dKey = composite.slice(0, lastDash);
              const pKey = composite.slice(lastDash + 1) as TrackablePrayer;
              const existingDay = next[dKey] || {
                fajr: 'none',
                dhuhr: 'none',
                asr: 'none',
                maghrib: 'none',
                isha: 'none',
              };
              if (existingDay[pKey] === 'none') {
                next[dKey] = {...existingDay, [pKey]: 'ontime'};
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        }
        return;
      }

      if (data?.type === 'PLAY_ADHAN_FROM_NOTIFICATION') {
        if (data.alertType === 'salawat') {
          if (
            !showSplashRef.current &&
            !getIsAdhanPlaying() &&
            !AppAudioManager.getInstance().isPlaying
          ) {
            const fallbackSalawatUrl = resolveSalawatTrackById(
              settings.preferredSalawatTrack,
            ).url;
            playManagedAudio(
              data.audioUrl && !data.audioUrl.includes('salawat-short')
                ? data.audioUrl
                : fallbackSalawatUrl,
            );
          }
          return;
        }
        // Only auto-play from explicit notification clicks; ignore passive catch-up chatter on app launch
        if (!data.fromNotificationClick || showSplashRef.current) {
          return;
        }
        if (
          data.alertType === 'post-prayer-dua-screen' ||
          (typeof data.tag === 'string' &&
            data.tag.startsWith('post-prayer-dua-'))
        ) {
          setPostPrayerDuaOpen({
            prayerNameAr: data.prayerName || data.prayerNameAr || undefined,
          });
          return;
        }
        if (getIsAdhanPlaying() || AppAudioManager.getInstance().isPlaying) {
          return;
        }
        const matchedVoice =
          MUEZZIN_POPUP_VOICES_5.find((v) => v.id === data.voiceId) ||
          ADHAN_VOICES_30.find((v) => v.id === data.voiceId) ||
          IQAMAH_VOICES_10.find((v) => v.id === data.voiceId) ||
          POST_ADHAN_DUA_VOICES_10.find((v) => v.id === data.voiceId) ||
          PRE_ADHAN_VOICES_10.find((v) => v.id === data.voiceId) ||
          QIYAM_VOICES_5.find((v) => v.id === data.voiceId) ||
          MUEZZIN_POPUP_VOICES_5.find((v) => v.url === data.audioUrl) ||
          ADHAN_VOICES_30.find((v) => v.url === data.audioUrl) ||
          QIYAM_VOICES_5.find((v) => v.url === data.audioUrl);
        if (matchedVoice) {
          const isPreAdhanMode =
            data.alertType === 'pre-adhan' ||
            PRE_ADHAN_VOICES_10.some((p) => p.id === matchedVoice.id);
          const isQiyamMode =
            data.alertType === 'qiyam' ||
            QIYAM_VOICES_5.some((q) => q.id === matchedVoice.id);
          const isIqamahMode =
            data.alertType === 'iqamah' ||
            IQAMAH_VOICES_10.some((i) => i.id === matchedVoice.id);
          const isDuaMode =
            data.alertType === 'post-adhan-dua' ||
            POST_ADHAN_DUA_VOICES_10.some((d) => d.id === matchedVoice.id);
          setLiveAdhanModal({
            prayerNameAr: isQiyamMode
              ? 'قيام الليل'
              : data.prayerName || data.prayerNameAr || 'الصلاة',
            prayerKey: (data.prayerKey || undefined) as
              | TrackablePrayer
              | undefined,
            voice: matchedVoice,
            mode: isPreAdhanMode
              ? 'pre-adhan'
              : isQiyamMode
                ? 'qiyam'
                : isDuaMode
                  ? 'dua'
                  : isIqamahMode
                    ? 'iqamah'
                    : 'adhan',
          });
        } else {
          setAdhanBanner({
            text: data.title || 'الأذان الإلكتروني — حان وقت التنبيه',
          });
          if (data.audioUrl) {
            playManagedAudio(data.audioUrl);
          }
        }
      }
    };
    const desktop = getDesktopBridge();
    const unsubDesktopAudio = desktop?.onTriggerAlertAudio
      ? desktop.onTriggerAlertAudio((payload) => {
          if (showSplashRef.current) return;
          if (getIsAdhanPlaying() || AppAudioManager.getInstance().isPlaying) {
            return;
          }
          const matchedVoice =
            MUEZZIN_POPUP_VOICES_5.find((v) => v.id === payload.voiceId) ||
            ADHAN_VOICES_30.find((v) => v.id === payload.voiceId) ||
            IQAMAH_VOICES_10.find((v) => v.id === payload.voiceId) ||
            POST_ADHAN_DUA_VOICES_10.find((v) => v.id === payload.voiceId) ||
            PRE_ADHAN_VOICES_10.find((v) => v.id === payload.voiceId) ||
            QIYAM_VOICES_5.find((v) => v.id === payload.voiceId) ||
            MUEZZIN_POPUP_VOICES_5.find((v) => v.url === payload.audioUrl) ||
            ADHAN_VOICES_30.find((v) => v.url === payload.audioUrl) ||
            QIYAM_VOICES_5.find((v) => v.url === payload.audioUrl);
          if (matchedVoice) {
            const isPreAdhanMode =
              payload.type === 'pre-adhan' ||
              PRE_ADHAN_VOICES_10.some((p) => p.id === matchedVoice.id);
            const isQiyamMode =
              payload.type === 'qiyam' ||
              QIYAM_VOICES_5.some((q) => q.id === matchedVoice.id);
            const isIqamahMode =
              payload.type === 'iqamah' ||
              IQAMAH_VOICES_10.some((i) => i.id === matchedVoice.id);
            const isDuaMode =
              payload.type === 'post-adhan-dua' ||
              POST_ADHAN_DUA_VOICES_10.some((d) => d.id === matchedVoice.id);
            setLiveAdhanModal({
              prayerNameAr: isQiyamMode
                ? 'قيام الليل'
                : payload.prayerName || 'الصلاة',
              voice: matchedVoice,
              mode: isPreAdhanMode
                ? 'pre-adhan'
                : isQiyamMode
                  ? 'qiyam'
                  : isDuaMode
                    ? 'dua'
                    : isIqamahMode
                      ? 'iqamah'
                      : 'adhan',
            });
          } else {
            setAdhanBanner({
              text: payload.title || 'الإسلامي الذهبي — تنبيه',
            });
            if (payload.audioUrl) {
              playManagedAudio(payload.audioUrl);
            }
          }
        })
      : undefined;

    const unsubNativeNotif = subscribeNativeLocalNotificationEvents(
      (payload) => {
        if (showSplashRef.current) return;
        const notifTag = payload.tag || '';
        if (notifTag && triggeredAlertsRef.current.has(notifTag)) {
          return;
        }
        if (
          payload.type === 'post-prayer-dua-screen' ||
          notifTag.startsWith('post-prayer-dua-')
        ) {
          if (notifTag) {
            triggeredAlertsRef.current.add(notifTag);
            persistFiredAlert(notifTag);
          }
          setPostPrayerDuaOpen({
            prayerNameAr: payload.prayerNameAr || undefined,
          });
          return;
        }
        if (getIsAdhanPlaying() || AppAudioManager.getInstance().isPlaying) {
          return;
        }
        void (async () => {
          const callBusy = await isNativeCallActive();
          if (callBusy) {
            window.setTimeout(() => {
              void checkIsNativeAudioPlaying().then((nativePlaying) => {
                if (
                  !nativePlaying &&
                  !getIsAdhanPlaying() &&
                  payload.audioUrl
                ) {
                  playManagedAudio(
                    payload.audioUrl,
                    settings.adhanVolume ?? 100,
                  );
                }
              });
            }, 30000);
            return;
          }
          if (notifTag) {
            triggeredAlertsRef.current.add(notifTag);
            persistFiredAlert(notifTag);
          }
          const nativePlaying = await checkIsNativeAudioPlaying();
          const matchedVoice =
            MUEZZIN_POPUP_VOICES_5.find((v) => v.id === payload.voiceId) ||
            ADHAN_VOICES_30.find((v) => v.id === payload.voiceId) ||
            IQAMAH_VOICES_10.find((v) => v.id === payload.voiceId) ||
            POST_ADHAN_DUA_VOICES_10.find((v) => v.id === payload.voiceId) ||
            PRE_ADHAN_VOICES_10.find((v) => v.id === payload.voiceId) ||
            QIYAM_VOICES_5.find((v) => v.id === payload.voiceId) ||
            MUEZZIN_POPUP_VOICES_5.find((v) => v.url === payload.audioUrl) ||
            ADHAN_VOICES_30.find((v) => v.url === payload.audioUrl) ||
            QIYAM_VOICES_5.find((v) => v.url === payload.audioUrl);
          if (matchedVoice) {
            const isPreAdhanMode =
              payload.type === 'pre-adhan' ||
              PRE_ADHAN_VOICES_10.some((p) => p.id === matchedVoice.id);
            const isQiyamMode =
              payload.type === 'qiyam' ||
              QIYAM_VOICES_5.some((q) => q.id === matchedVoice.id);
            const isIqamahMode =
              payload.type === 'iqamah' ||
              IQAMAH_VOICES_10.some((i) => i.id === matchedVoice.id);
            const isDuaMode =
              payload.type === 'post-adhan-dua' ||
              POST_ADHAN_DUA_VOICES_10.some((d) => d.id === matchedVoice.id);
            setLiveAdhanModal({
              prayerNameAr: isQiyamMode
                ? 'قيام الليل'
                : payload.prayerNameAr || 'الصلاة',
              prayerKey: (payload.prayerKey || undefined) as
                | TrackablePrayer
                | undefined,
              voice: matchedVoice,
              mode: isPreAdhanMode
                ? 'pre-adhan'
                : isQiyamMode
                  ? 'qiyam'
                  : isDuaMode
                    ? 'dua'
                    : isIqamahMode
                      ? 'iqamah'
                      : 'adhan',
              nativeManagedAudio: nativePlaying,
            });
          } else {
            setAdhanBanner({
              text: payload.title || 'الإسلامي الذهبي — تنبيه',
            });
            if (payload.audioUrl && !nativePlaying) {
              playManagedAudio(payload.audioUrl, settings.adhanVolume ?? 100);
            }
          }
        })();
      },
    );

    const openFromNativeFullScreenPayload = (payload: {
      prayerName?: string;
      voiceId?: string;
      audioUrl?: string;
      type?: string;
      prayerKey?: string;
    }) => {
      if (getIsAdhanPlaying()) return;
      const matchedVoice =
        MUEZZIN_POPUP_VOICES_5.find((v) => v.id === payload.voiceId) ||
        ADHAN_VOICES_30.find((v) => v.id === payload.voiceId) ||
        IQAMAH_VOICES_10.find((v) => v.id === payload.voiceId) ||
        POST_ADHAN_DUA_VOICES_10.find((v) => v.id === payload.voiceId) ||
        PRE_ADHAN_VOICES_10.find((v) => v.id === payload.voiceId) ||
        QIYAM_VOICES_5.find((v) => v.id === payload.voiceId) ||
        MUEZZIN_POPUP_VOICES_5.find((v) => v.url === payload.audioUrl) ||
        ADHAN_VOICES_30.find((v) => v.url === payload.audioUrl) ||
        QIYAM_VOICES_5.find((v) => v.url === payload.audioUrl) ||
        MUEZZIN_POPUP_VOICES_5[0];
      const isPreAdhanMode =
        payload.type === 'pre-adhan' ||
        PRE_ADHAN_VOICES_10.some((p) => p.id === matchedVoice.id);
      const isQiyamMode =
        payload.type === 'qiyam' ||
        QIYAM_VOICES_5.some((q) => q.id === matchedVoice.id);
      const isIqamahMode =
        payload.type === 'iqamah' ||
        IQAMAH_VOICES_10.some((i) => i.id === matchedVoice.id);
      const isDuaMode =
        payload.type === 'post-adhan-dua' ||
        POST_ADHAN_DUA_VOICES_10.some((d) => d.id === matchedVoice.id);
      setLiveAdhanModal({
        prayerNameAr: isQiyamMode
          ? 'قيام الليل'
          : payload.prayerName || 'الأذان الآن',
        prayerKey: (payload.prayerKey || undefined) as
          | TrackablePrayer
          | undefined,
        voice: matchedVoice,
        mode: isPreAdhanMode
          ? 'pre-adhan'
          : isQiyamMode
            ? 'qiyam'
            : isDuaMode
              ? 'dua'
              : isIqamahMode
                ? 'iqamah'
                : 'adhan',
        nativeManagedAudio: true,
      });
    };

    const unsubNativeFullScreen = subscribeNativeFullScreenAdhan((payload) => {
      openFromNativeFullScreenPayload(payload);
    });
    void consumePendingNativeFullScreenAdhan().then((pendingPayload) => {
      if (pendingPayload) {
        openFromNativeFullScreenPayload(pendingPayload);
      }
    });

    const unsubOpenDua = subscribeOpenPostPrayerDua((payload) => {
      setPostPrayerDuaOpen({prayerNameAr: payload.prayerName || undefined});
    });
    void consumePendingPostPrayerDua().then((pendingDua) => {
      if (pendingDua?.openPostPrayerDua) {
        setPostPrayerDuaOpen({prayerNameAr: pendingDua.prayerName || undefined});
      }
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
      }
    };
    const onFocusOrPageShow = () => {
      setNow(new Date());
    };
    const hasSw = 'serviceWorker' in navigator;
    if (hasSw) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocusOrPageShow);
    window.addEventListener('pageshow', onFocusOrPageShow);
    return () => {
      unsubDesktopAudio?.();
      unsubNativeNotif();
      unsubNativeFullScreen();
      unsubOpenDua();
      if (hasSw) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocusOrPageShow);
      window.removeEventListener('pageshow', onFocusOrPageShow);
    };
  }, [playManagedAudio, setPrayerLog, settings.adhanVolume, settings.preferredSalawatTrack]);

  // Precompute Today + Next 30 Days Prayer Times Cache 100% locally offline from live GPS location
  const scheduleDateKey = getDateKey(now);
  useEffect(() => {
    if (!isValidCoords(location.latitude, location.longitude)) return;
    precomputeMonthlyPrayerCache(
      location.latitude,
      location.longitude,
      settings.calculationMethod,
      settings.madhab,
      settings.prayerOffsets,
      location.city,
      30,
      Boolean(settings.dstEnabled),
    );
  }, [
    location.latitude,
    location.longitude,
    location.city,
    settings.calculationMethod,
    settings.madhab,
    settings.prayerOffsets,
    settings.dstEnabled,
    scheduleDateKey,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (!isValidCoords(location.latitude, location.longitude)) {
      void syncAlertsToNativePlatform([]);
      return;
    }
    if (!settings.adhanEnabled && !settings.salawatReminderEnabled) {
      void syncAlertsToNativePlatform([]);
      return;
    }

    const activePreSound = resolvePreAdhanVoiceById(
      settings.preferredPreAdhanSound,
    );
    const activeIqamahVoice = resolveIqamahVoiceById(settings.preferredIqamah);
    const activePostDuaVoice = resolvePostAdhanDuaVoiceById(
      settings.preferredPostAdhanDua,
    );
    const postDuaDelaySec = Math.max(
      5,
      settings.postAdhanDuaDelaySeconds ?? 135,
    );
    const adhanVolRatio = Math.max(
      0,
      Math.min(1, (settings.adhanVolume ?? 100) / 100),
    );
    const iqamahVolRatio = Math.max(
      0,
      Math.min(1, (settings.iqamahVolume ?? 100) / 100),
    );
    const activeTawasihVoice =
      TAWASIH_NAQSHABANDI.find((t) => t.id === settings.preferredTawasih) ||
      TAWASIH_NAQSHABANDI[0];
    const activeEidVoice =
      EID_TAKBEERAT_VOICES_3.find((e) => e.id === settings.preferredEidTakbeer) ||
      EID_TAKBEERAT_VOICES_3[0];

    const alerts: Array<{
      tag: string;
      title: string;
      body: string;
      prayerName: string;
      voiceId: string;
      timestamp: number;
      audioUrl: string;
      type: string;
      dateKey?: string;
      prayerKey?: string;
      volume?: number;
    }> = [];

    const nowMs = Date.now();
    // Schedule 30 days (1 full month) ahead in Service Worker so background Adhan keeps working offline all month
    for (let dayOffset = 0; settings.adhanEnabled && dayOffset < 30; dayOffset++) {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + dayOffset);
      const dayKey = getDateKey(targetDate);
      const {schedule} = computeDailyPrayerData(
        location.latitude,
        location.longitude,
        targetDate,
        settings.calculationMethod,
        settings.madhab,
        settings.prayerOffsets,
        Boolean(settings.dstEnabled),
        settings.customFajrAngle,
        settings.customIshaAngle,
      );

      for (const item of schedule) {
        if (item.key === 'sunrise') continue;
        const prayerKey = item.key as TrackablePrayer;
        const alertMode = settings.perPrayerAlertMode?.[prayerKey] || 'audio';
        const isPrayerEnabled =
          alertMode !== 'off' && (settings.enabledPrayers?.[prayerKey] ?? true);
        const voiceId =
          settings.perPrayerAdhan[prayerKey] || settings.preferredAdhan;
        const voice = resolveAdhanVoiceById(voiceId);
        const resolvedAdhanUrl =
          voice.url || voice.fallbackUrl || '/adhan-sounds/makkah.mp3';
        const ts = item.time.getTime();
        const isAlreadyPrayed =
          prayerLog[dayKey]?.[prayerKey] === 'ontime' ||
          prayerLog[dayKey]?.[prayerKey] === 'late';

        const capPrayer = capitalizePrayerKey(prayerKey);
        const prayerIqamahDelayMin = Math.max(
          1,
          settings.iqamahMinutesByPrayer?.[prayerKey] ??
            DEFAULT_IQAMAH_MINUTES_BY_PRAYER[prayerKey],
        );

        if (isPrayerEnabled && ts > nowMs) {
          alerts.push({
            tag: `adhan-${dayKey}-${capPrayer}`,
            title: `حان الآن وقت صلاة ${item.nameAr}`,
            body:
              alertMode === 'silent'
                ? `حان الآن وقت صلاة ${item.nameAr} (تنبيه صامت)`
                : `الإسلامي الذهبي — ${voice.nameAr}`,
            prayerName: item.nameAr,
            voiceId: voice.id,
            timestamp: ts,
            audioUrl: resolvedAdhanUrl,
            type: 'adhan',
            dateKey: dayKey,
            prayerKey,
            volume: adhanVolRatio,
          });
        }

        if (
          isPrayerEnabled &&
          (settings.preAdhanEnabled ?? true) &&
          settings.preAdhanMinutes > 0
        ) {
          const preTs = ts - settings.preAdhanMinutes * 60 * 1000;
          if (preTs > nowMs) {
            const preAudioUrl = getPreAdhanAudioUrl(
              settings.preferredPreAdhanSound,
              prayerKey,
            );
            alerts.push({
              tag: `pre-${dayKey}-${capPrayer}`,
              title: `اقتربت صلاة ${item.nameAr}`,
              body: `اقتربت صلاة ${item.nameAr} — متبقي ${settings.preAdhanMinutes} دقيقة (${activePreSound.nameAr})`,
              prayerName: item.nameAr,
              voiceId: activePreSound.id,
              timestamp: preTs,
              audioUrl: preAudioUrl,
              type: 'pre-adhan',
              dateKey: dayKey,
              prayerKey,
            });
          }
        }

        if (isPrayerEnabled && (settings.postAdhanDuaEnabled ?? true)) {
          const duaTs = ts + postDuaDelaySec * 1000;
          if (duaTs > nowMs) {
            alerts.push({
              tag: `dua-${dayKey}-${capPrayer}`,
              title: `دعاء ما بعد أذان ${item.nameAr}`,
              body: `${POST_ADHAN_DUA.textAr} (${activePostDuaVoice.muezzinAr})`,
              prayerName: item.nameAr,
              voiceId: activePostDuaVoice.id,
              timestamp: duaTs,
              audioUrl: activePostDuaVoice.url,
              type: 'post-adhan-dua',
              dateKey: dayKey,
              prayerKey,
            });
          }
        }

        // Iqamah according to per-prayer iqamahMinutesByPrayer & chosen 10-Sheikh voice
        if (isPrayerEnabled && (settings.iqamahEnabled ?? true)) {
          const iqamahTs = ts + prayerIqamahDelayMin * 60 * 1000;
          const prayerIqamahId =
            settings.perPrayerIqamah?.[prayerKey] || settings.preferredIqamah;
          const prayerIqamahVoice = resolveIqamahVoiceById(
            prayerIqamahId || activeIqamahVoice.id,
          );
          if (iqamahTs > nowMs) {
            alerts.push({
              tag: `iqamah-${dayKey}-${capPrayer}`,
              title: `إقامة صلاة ${item.nameAr} — بعد ${prayerIqamahDelayMin} دقيقة`,
              body: `حان وقت إقامة صلاة ${item.nameAr} (${prayerIqamahVoice.nameAr})`,
              prayerName: item.nameAr,
              voiceId: prayerIqamahVoice.id,
              timestamp: iqamahTs,
              audioUrl: prayerIqamahVoice.url,
              type: 'iqamah',
              dateKey: dayKey,
              prayerKey,
              volume: iqamahVolRatio,
            });
          }
        }

        // Post-prayer Dua & Azkar screen reminder — 2 minutes after Iqamah ends
        if (isPrayerEnabled && settings.postPrayerAzkarEnabled) {
          const postDuaScreenTs = ts + (prayerIqamahDelayMin + 2) * 60 * 1000;
          if (postDuaScreenTs > nowMs) {
            alerts.push({
              tag: `post-prayer-dua-${dayKey}-${capPrayer}`,
              title: `دعاء بعد الصلاة — ${item.nameAr}`,
              body: 'اضغط لفتح أذكار وأدعية ما بعد الصلاة المفروضة',
              prayerName: item.nameAr,
              voiceId: 'post-prayer-dua-screen',
              timestamp: postDuaScreenTs,
              audioUrl: '',
              type: 'post-prayer-dua-screen',
              dateKey: dayKey,
              prayerKey,
            });
          }
        }
      }

      // Qiyam al-Layl (default 10:00 PM / 22:00, or 2:00 AM, or 30 min before Fajr)
      if (settings.qiyamEnabled ?? true) {
        const qiyamMode = settings.qiyamTimeMode || '10pm';
        const activeQiyamVoice = resolveQiyamVoiceById(
          settings.preferredQiyamSound,
        );
        let qiyamTs: number;
        let qiyamBody: string;
        if (qiyamMode === 'before_fajr') {
          const fajrItem = schedule.find((s) => s.key === 'fajr');
          qiyamTs = fajrItem
            ? fajrItem.time.getTime() - 30 * 60 * 1000
            : computeQiyamAlLaylTime(
                location.latitude,
                location.longitude,
                targetDate,
                settings.calculationMethod,
                settings.madhab,
                settings.prayerOffsets,
              ).lastThirdStart.getTime();
          qiyamBody = 'تنبيه قيام الليل قبل أذان الفجر بـ 30 دقيقة — قم وصلِّ ركعتين';
        } else if (qiyamMode === '2am') {
          const twoAmDate = new Date(targetDate);
          twoAmDate.setHours(2, 0, 0, 0);
          qiyamTs = twoAmDate.getTime();
          qiyamBody = 'الساعة 2:00 ليلاً — وقت السحر وقيام الليل واستجابة الدعاء';
        } else {
          const tenPmDate = new Date(targetDate);
          tenPmDate.setHours(22, 0, 0, 0);
          qiyamTs = tenPmDate.getTime();
          qiyamBody = 'الساعة ١٠:٠٠ مساءً — وقت قيام الليل واستجابة الدعاء';
        }
        if (qiyamTs > nowMs) {
          alerts.push({
            tag: `qiyam-${dayKey}`,
            title: 'قيام الليل — وقت السحر المبارك',
            body: qiyamBody,
            prayerName: 'قيام الليل',
            voiceId: activeQiyamVoice.id,
            timestamp: qiyamTs,
            audioUrl: activeQiyamVoice.url,
            type: 'qiyam',
            volume: adhanVolRatio,
          });
        }
      }

      const targetHijri = getHijriParts(targetDate);
      const targetFajrItem = schedule.find((s) => s.key === 'fajr');

      // Fajr Tawashih at its real computed time before Fajr
      if (settings.fajrTawasihEnabled && targetFajrItem && activeTawasihVoice) {
        const tawasihMin = Math.max(
          5,
          Math.min(90, settings.fajrTawasihMinutesBeforeFajr ?? 30),
        );
        const tawasihTs = targetFajrItem.time.getTime() - tawasihMin * 60 * 1000;
        if (tawasihTs > nowMs) {
          alerts.push({
            tag: `tawasih-${dayKey}`,
            title: `تواشيح الفجر — ${activeTawasihVoice.reciterAr}`,
            body: `قبل أذان الفجر بـ ${tawasihMin} دقيقة — ${activeTawasihVoice.titleAr}`,
            prayerName: 'تواشيح الفجر',
            voiceId: activeTawasihVoice.id,
            timestamp: tawasihTs,
            audioUrl: activeTawasihVoice.url,
            type: 'tawasih',
            dateKey: dayKey,
            prayerKey: 'fajr',
            volume: adhanVolRatio,
          });
        }
      }

      // Ramadan Suhoor reminder (computed relative to Fajr, ONLY during Ramadan)
      if (settings.suhoorEnabled && targetHijri.month === 9 && targetFajrItem) {
        const suhoorMin = Math.max(
          15,
          Math.min(120, settings.suhoorMinutesBeforeFajr ?? 45),
        );
        const suhoorTs = targetFajrItem.time.getTime() - suhoorMin * 60 * 1000;
        if (suhoorTs > nowMs) {
          alerts.push({
            tag: `suhoor-${dayKey}`,
            title: 'تنبيه السحور — رمضان مبارك',
            body: `تبقى ${suhoorMin} دقيقة على أذان الفجر — تسحروا فإن في السحور بركة`,
            prayerName: 'السحور',
            voiceId: 'pre-istighfar',
            timestamp: suhoorTs,
            audioUrl: '/audio/pre-istighfar.mp3',
            type: 'pre-adhan',
            dateKey: dayKey,
            prayerKey: 'fajr',
            volume: adhanVolRatio,
          });
        }
      }

      // Eid Takbeerat (ONLY on actual Eid days: 1–3 Shawwal and 10–13 Dhu al-Hijjah)
      if (settings.eidTakbeeratEnabled && activeEidVoice) {
        const eidStatus = getEidStatus(targetDate);
        if (eidStatus.isEid) {
          const eidTime = new Date(targetDate);
          eidTime.setHours(6, 30, 0, 0);
          if (eidTime.getTime() > nowMs) {
            alerts.push({
              tag: `eid-${dayKey}`,
              title: `${eidStatus.labelAr} — تكبيرات العيد`,
              body: activeEidVoice.titleAr,
              prayerName: 'تكبيرات العيد',
              voiceId: activeEidVoice.id,
              timestamp: eidTime.getTime(),
              audioUrl: activeEidVoice.url,
              type: 'eid',
              dateKey: dayKey,
              volume: adhanVolRatio,
            });
          }
        }
      }
    }

    // Recurring audio-only Salawat reminder (user-selectable interval) — NO top visual notification
    if (settings.salawatReminderEnabled) {
      const intervalMin = Math.min(180, Math.max(1, Math.round(settings.salawatIntervalMinutes || 10)));
      const intervalMs = intervalMin * 60 * 1000;
      const anchorMs = getOrInitSalawatAnchor(intervalMin);
      const firstFutureSlot = Math.max(
        1,
        Math.ceil((nowMs + 3000 - anchorMs) / intervalMs),
      );
      const track = resolveSalawatTrackById(settings.preferredSalawatTrack);
      for (let idx = 0; idx < 48; idx++) {
        const slotIndex = firstFutureSlot + idx;
        const slotTs = anchorMs + slotIndex * intervalMs;
        alerts.push({
          tag: `salawat-${intervalMin}-${slotIndex}`,
          title: 'صلي على النبي ﷺ',
          body: 'صلي على النبي ﷺ',
          prayerName: 'صلي على النبي ﷺ',
          voiceId: track.id,
          timestamp: slotTs,
          audioUrl: track.url,
          type: 'salawat',
        });
      }
    }

    const activeSalawatTrack = resolveSalawatTrackById(
      settings.preferredSalawatTrack,
    );
    // Always sync upcoming alerts and native offline recalculation config to Android/iOS/Desktop
    void syncNativePrayerConfig({
      latitude: location.latitude,
      longitude: location.longitude,
      city: location.city,
      calculationMethod: settings.calculationMethod || 'UmmAlQura',
      madhab: settings.madhab || 'Shafi',
      dstEnabled: Boolean(settings.dstEnabled),
      adhanEnabled: Boolean(settings.adhanEnabled),
      preAdhanEnabled: Boolean(settings.preAdhanEnabled ?? true),
      preAdhanMinutes: settings.preAdhanMinutes ?? 10,
      iqamahEnabled: Boolean(settings.iqamahEnabled ?? true),
      iqamahMinutes: Math.max(1, settings.iqamahMinutes || 20),
      iqamahMinutesByPrayer: {
        ...DEFAULT_IQAMAH_MINUTES_BY_PRAYER,
        ...(settings.iqamahMinutesByPrayer || {}),
      },
      qiyamEnabled: Boolean(settings.qiyamEnabled ?? true),
      qiyamTimeMode: settings.qiyamTimeMode || '10pm',
      prayerOffsets: settings.prayerOffsets || DEFAULT_PRAYER_OFFSETS,
      enabledPrayers: settings.enabledPrayers || {},
      perPrayerAdhan: settings.perPrayerAdhan || {},
      preferredAdhan: settings.preferredAdhan,
      perPrayerIqamah: settings.perPrayerIqamah || {},
      preferredIqamah: settings.preferredIqamah,
      preferredPreAdhanSound: settings.preferredPreAdhanSound,
      preferredQiyamSound: settings.preferredQiyamSound,
      adhanVolume: adhanVolRatio,
      iqamahVolume: iqamahVolRatio,
      postAdhanDuaEnabled: Boolean(settings.postAdhanDuaEnabled ?? true),
      preferredPostAdhanDua: settings.preferredPostAdhanDua || 'dua-hisn',
      postAdhanDuaDelaySeconds: settings.postAdhanDuaDelaySeconds ?? 120,
      customFajrAngle: settings.customFajrAngle ?? 18.0,
      customIshaAngle: settings.customIshaAngle ?? 17.0,
      salawatReminderEnabled: Boolean(settings.salawatReminderEnabled),
      salawatIntervalMinutes: Math.min(180, Math.max(1, Math.round(settings.salawatIntervalMinutes || 10))),
      preferredSalawatTrack: activeSalawatTrack.id,
      salawatAudioUrl: activeSalawatTrack.url,
    });
    void syncAlertsToNativePlatform(alerts);
    void setNativeSalawatConfig(
      Boolean(settings.salawatReminderEnabled),
      Math.min(180, Math.max(1, Math.round(settings.salawatIntervalMinutes || 10))),
      activeSalawatTrack.url,
      activeSalawatTrack.id,
    );

    // On Android, native Kotlin AlarmManager is the SINGLE source of truth — never run parallel SW scheduling
    if (detectRuntimePlatform() === 'capacitor-android') {
      return;
    }

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const syncScheduleToSW = async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        reg.active?.postMessage({
          type: 'SCHEDULE_ADHAN_ALERTS',
          alerts,
        });

        const regWithSync = reg as ServiceWorkerRegistration & {
          sync?: {register: (tag: string) => Promise<void>};
          periodicSync?: {
            register: (tag: string, opts: {minInterval: number}) => Promise<void>;
          };
        };

        if (regWithSync.sync) {
          try {
            await regWithSync.sync.register('adhan-background-check');
          } catch {
            // ignore unsupported sync errors
          }
        }
        if (regWithSync.periodicSync) {
          try {
            await regWithSync.periodicSync.register('adhan-background-check', {
              minInterval: 15 * 60 * 1000,
            });
          } catch {
            // ignore unsupported periodicSync permission errors
          }
        }
      } catch {
        // ignore SW not ready yet
      }
    };

    void syncScheduleToSW();
    const onControllerChange = () => {
      void syncScheduleToSW();
    };
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      onControllerChange,
    );
    return () => {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange,
      );
    };
  }, [
    scheduleDateKey,
    location.latitude,
    location.longitude,
    location.city,
    settings.adhanEnabled,
    settings.iqamahEnabled,
    settings.iqamahMinutes,
    settings.iqamahMinutesByPrayer,
    settings.postAdhanDuaEnabled,
    settings.preferredPostAdhanDua,
    settings.postAdhanDuaDelaySeconds,
    settings.qiyamEnabled,
    settings.enabledPrayers,
    settings.preferredIqamah,
    settings.perPrayerIqamah,
    settings.preferredPreAdhanSound,
    settings.preAdhanEnabled,
    settings.preAdhanMinutes,
    settings.preferredAdhan,
    settings.perPrayerAdhan,
    settings.preferredTawasih,
    settings.preferredEidTakbeer,
    settings.fajrTawasihEnabled,
    settings.fajrTawasihMinutesBeforeFajr,
    settings.suhoorEnabled,
    settings.suhoorMinutesBeforeFajr,
    settings.postPrayerAzkarEnabled,
    settings.eidTakbeeratEnabled,
    settings.salawatReminderEnabled,
    settings.salawatIntervalMinutes,
    settings.preferredSalawatTrack,
    settings.prayerConfirmReminderEnabled,
    prayerLog,
    settings.calculationMethod,
    settings.madhab,
    settings.dstEnabled,
    settings.customFajrAngle,
    settings.customIshaAngle,
    settings.prayerOffsets,
    settings.adhanVolume,
    settings.iqamahVolume,
    settings.qiyamTimeMode,
    settings.preferredQiyamSound,
  ]);

  const dailyPrayerData = useMemo(
    () =>
      computeDailyPrayerData(
        location.latitude,
        location.longitude,
        new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0),
        settings.calculationMethod,
        settings.madhab,
        settings.prayerOffsets,
        Boolean(settings.dstEnabled),
        settings.customFajrAngle,
        settings.customIshaAngle,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      scheduleDateKey,
      location.latitude,
      location.longitude,
      settings.calculationMethod,
      settings.madhab,
      settings.prayerOffsets,
      settings.dstEnabled,
      settings.customFajrAngle,
      settings.customIshaAngle,
    ],
  );

  // Real-time Scheduled Adhan & Salawat Trigger Watcher (Web/PWA/Desktop only; Android uses native Kotlin AlarmManager exclusively)
  useEffect(() => {
    if (detectRuntimePlatform() === 'capacitor-android') return;
    if (showSplash) return;
    if (!isValidCoords(location.latitude, location.longitude)) return;
    if (!settings.adhanEnabled && !settings.salawatReminderEnabled) return;
    const {schedule} = dailyPrayerData;

    const todayStr = scheduleDateKey;
    const hijri = getHijriParts(now);
    const nowSec = Math.floor(now.getTime() / 1000);

    const activeIqamahVoice = resolveIqamahVoiceById(settings.preferredIqamah);
    const activePreAdhanVoice = resolvePreAdhanVoiceById(
      settings.preferredPreAdhanSound,
    );
    const activePostDuaVoice = resolvePostAdhanDuaVoiceById(
      settings.preferredPostAdhanDua,
    );
    const postDuaDelaySec = Math.max(
      5,
      settings.postAdhanDuaDelaySeconds ?? 135,
    );
    const activeTawasihVoice =
      TAWASIH_NAQSHABANDI.find((v) => v.id === settings.preferredTawasih) ||
      TAWASIH_NAQSHABANDI[0];
    const activeEidVoice =
      EID_TAKBEERAT_VOICES_3.find((v) => v.id === settings.preferredEidTakbeer) ||
      EID_TAKBEERAT_VOICES_3[0];

    // Only trigger audio for alerts actually occurring live after app launch (no launch-time catch-up chatter)
    const isDueWithinWindow = (targetSec: number, windowSec = 90) =>
      nowSec >= targetSec &&
      nowSec - targetSec <= windowSec &&
      targetSec >= appMountSecRef.current - 15;

    const markAlertHandled = (key: string) => {
      triggeredAlertsRef.current.add(key);
      persistFiredAlert(key);
    };

    const launchModalGuarded = (modalCfg: {
      prayerNameAr: string;
      prayerKey?: TrackablePrayer;
      voice: AdhanVoice;
      mode?: 'pre-adhan' | 'adhan' | 'iqamah' | 'qiyam' | 'dua';
    }) => {
      const attemptOpen = () => {
        if (getIsAdhanPlaying() || AppAudioManager.getInstance().isPlaying) {
          return;
        }
        void (async () => {
          const callBusy = await isNativeCallActive();
          if (callBusy) {
            window.setTimeout(attemptOpen, 30000);
            return;
          }
          const nativeBusy = await checkIsNativeAudioPlaying();
          setLiveAdhanModal((prev) => {
            if (prev && modalCfg.mode === 'pre-adhan') return prev;
            if (prev && modalCfg.mode === 'dua') return prev;
            return {
              ...modalCfg,
              nativeManagedAudio: nativeBusy,
            };
          });
        })();
      };
      attemptOpen();
    };

    for (const item of settings.adhanEnabled ? schedule : []) {
      if (item.key === 'sunrise') continue;
      const prayerKey = item.key as TrackablePrayer;
      const capPrayer = capitalizePrayerKey(prayerKey);
      const alertMode = settings.perPrayerAlertMode?.[prayerKey] || 'audio';
      const isPrayerEnabled =
        alertMode !== 'off' && (settings.enabledPrayers?.[prayerKey] ?? true);
      const targetSec = Math.floor(item.time.getTime() / 1000);
      const exactKey = `adhan-${todayStr}-${capPrayer}`;
      const prayerIqamahDelayMin = Math.max(
        1,
        settings.iqamahMinutesByPrayer?.[prayerKey] ??
          DEFAULT_IQAMAH_MINUTES_BY_PRAYER[prayerKey],
      );

      if (
        isPrayerEnabled &&
        isDueWithinWindow(targetSec, 300) &&
        !triggeredAlertsRef.current.has(exactKey)
      ) {
        markAlertHandled(exactKey);
        const voiceId =
          settings.perPrayerAdhan[prayerKey] || settings.preferredAdhan;
        const voice = resolveAdhanVoiceById(voiceId);

        showSystemNotification(
          `حان الآن وقت صلاة ${item.nameAr}`,
          alertMode === 'silent'
            ? `حان الآن وقت صلاة ${item.nameAr} (تنبيه صامت)`
            : `حان الآن وقت صلاة ${item.nameAr} (${voice.nameAr})`,
          exactKey,
        );

        if (alertMode === 'silent') {
          setAdhanBanner({
            text: `حان الآن وقت صلاة ${item.nameAr}`,
          });
        } else if (getIsAdhanPlaying()) {
          // Audio already locked/playing for this Adhan cycle
        } else if (
          settings.ramadanCannonEnabled &&
          item.key === 'maghrib' &&
          hijri.month === 9
        ) {
          void isNativeCallActive().then((callBusy) => {
            if (!callBusy) playRamadanCannonSound();
          });
          window.setTimeout(() => {
            launchModalGuarded({
              prayerNameAr: `صلاة ${item.nameAr}`,
              prayerKey,
              voice,
              mode: 'adhan',
            });
          }, 1500);
        } else {
          launchModalGuarded({
            prayerNameAr: `صلاة ${item.nameAr}`,
            prayerKey,
            voice,
            mode: 'adhan',
          });
        }
      }

      if (isPrayerEnabled && (settings.postAdhanDuaEnabled ?? true)) {
        const duaSec = targetSec + postDuaDelaySec;
        const duaKey = `dua-${todayStr}-${capPrayer}`;
        if (
          isDueWithinWindow(duaSec, 300) &&
          !triggeredAlertsRef.current.has(duaKey)
        ) {
          markAlertHandled(duaKey);
          showSystemNotification(
            `دعاء ما بعد أذان ${item.nameAr}`,
            `${POST_ADHAN_DUA.textAr} (${activePostDuaVoice.muezzinAr})`,
            duaKey,
          );
          setAdhanBanner({
            text: `دعاء بعد أذان ${item.nameAr} (${activePostDuaVoice.muezzinAr})`,
          });
          if (!getIsAdhanPlaying()) {
            launchModalGuarded({
              prayerNameAr: `صلاة ${item.nameAr}`,
              prayerKey,
              voice: activePostDuaVoice,
              mode: 'dua',
            });
          }
        }
      }

      // Iqamah according to per-prayer iqamahMinutesByPrayer & chosen Sheikh voice
      if (isPrayerEnabled && (settings.iqamahEnabled ?? true)) {
        const iqamahSec = targetSec + prayerIqamahDelayMin * 60;
        const iqamahKey = `iqamah-${todayStr}-${capPrayer}`;
        if (
          isDueWithinWindow(iqamahSec, 300) &&
          !triggeredAlertsRef.current.has(iqamahKey)
        ) {
          markAlertHandled(iqamahKey);
          const prayerIqamahId =
            settings.perPrayerIqamah?.[prayerKey] || settings.preferredIqamah;
          const prayerIqamahVoice = resolveIqamahVoiceById(
            prayerIqamahId || activeIqamahVoice.id,
          );
          showSystemNotification(
            `إقامة صلاة ${item.nameAr} — البرنامج الإسلامي الذهبي`,
            `حان وقت إقامة صلاة ${item.nameAr} (${prayerIqamahVoice.nameAr})`,
            iqamahKey,
          );
          launchModalGuarded({
            prayerNameAr: `صلاة ${item.nameAr}`,
            prayerKey,
            voice: prayerIqamahVoice,
            mode: 'iqamah',
          });
        }
      }

      if (
        isPrayerEnabled &&
        (settings.preAdhanEnabled ?? true) &&
        settings.preAdhanMinutes > 0
      ) {
        const preTargetSec = targetSec - settings.preAdhanMinutes * 60;
        const preKey = `pre-${todayStr}-${capPrayer}`;
        if (
          isDueWithinWindow(preTargetSec, 300) &&
          !triggeredAlertsRef.current.has(preKey)
        ) {
          markAlertHandled(preKey);
          const preAudioUrl = getPreAdhanAudioUrl(
            settings.preferredPreAdhanSound,
            prayerKey,
          );
          setAdhanBanner({
            text: `اقتربت صلاة ${item.nameAr} — متبقي ${settings.preAdhanMinutes} دقيقة (${activePreAdhanVoice.nameAr})`,
          });
          showSystemNotification(
            `اقتربت صلاة ${item.nameAr}`,
            `اقتربت صلاة ${item.nameAr} — متبقي ${settings.preAdhanMinutes} دقيقة (${activePreAdhanVoice.nameAr})`,
            preKey,
          );
          launchModalGuarded({
            prayerNameAr: `صلاة ${item.nameAr}`,
            prayerKey,
            voice: {
              ...activePreAdhanVoice,
              url: preAudioUrl,
            },
            mode: 'pre-adhan',
          });
        }
      }

      // Post-prayer Dua & Azkar notification & screen — 2 minutes after Iqamah ends
      if (isPrayerEnabled && settings.postPrayerAzkarEnabled) {
        const postDuaScreenSec = targetSec + (prayerIqamahDelayMin + 2) * 60;
        const postDuaScreenKey = `post-prayer-dua-${todayStr}-${capPrayer}`;
        if (
          isDueWithinWindow(postDuaScreenSec, 180) &&
          !triggeredAlertsRef.current.has(postDuaScreenKey)
        ) {
          markAlertHandled(postDuaScreenKey);
          showSystemNotification(
            `دعاء بعد الصلاة — ${item.nameAr}`,
            'اضغط لفتح أذكار وأدعية ما بعد الصلاة المفروضة',
            postDuaScreenKey,
          );
          if (!getIsAdhanPlaying()) {
            setPostPrayerDuaOpen({prayerNameAr: item.nameAr});
          }
        }
      }
    }

    if (settings.adhanEnabled && (settings.qiyamEnabled ?? true)) {
      const qiyamMode = settings.qiyamTimeMode || '10pm';
      const activeQiyamVoice = resolveQiyamVoiceById(
        settings.preferredQiyamSound,
      );
      let qiyamMs: number;
      let qiyamMsg: string;
      if (qiyamMode === 'before_fajr') {
        const fajrToday = schedule.find((s) => s.key === 'fajr');
        qiyamMs = fajrToday
          ? fajrToday.time.getTime() - 30 * 60 * 1000
          : computeQiyamAlLaylTime(
              location.latitude,
              location.longitude,
              now,
              settings.calculationMethod,
              settings.madhab,
              settings.prayerOffsets,
            ).lastThirdStart.getTime();
        qiyamMsg = 'تنبيه قيام الليل — قبل أذان الفجر بـ 30 دقيقة';
      } else if (qiyamMode === '2am') {
        const twoAmToday = new Date(now);
        twoAmToday.setHours(2, 0, 0, 0);
        qiyamMs = twoAmToday.getTime();
        qiyamMsg = 'الساعة 2:00 ليلاً — وقت قيام الليل واستجابة الدعاء';
      } else {
        const tenPmToday = new Date(now);
        tenPmToday.setHours(22, 0, 0, 0);
        qiyamMs = tenPmToday.getTime();
        qiyamMsg = 'الساعة ١٠:٠٠ مساءً — وقت قيام الليل واستجابة الدعاء';
      }
      const qiyamSec = Math.floor(qiyamMs / 1000);
      const qiyamKey = `qiyam-${todayStr}-${qiyamMode}`;
      if (
        isDueWithinWindow(qiyamSec, 300) &&
        !triggeredAlertsRef.current.has(qiyamKey)
      ) {
        markAlertHandled(qiyamKey);
        showSystemNotification(
          'قيام الليل — وقت السحر المبارك',
          qiyamMsg,
          qiyamKey,
        );
        launchModalGuarded({
          prayerNameAr: 'قيام الليل',
          voice: activeQiyamVoice,
          mode: 'qiyam',
        });
      }
    }

    const fajrTodayForExtras = schedule.find((s) => s.key === 'fajr');

    // Live Fajr Tawashih trigger (computed before Fajr)
    if (
      settings.adhanEnabled &&
      settings.fajrTawasihEnabled &&
      fajrTodayForExtras &&
      activeTawasihVoice
    ) {
      const tawasihMin = Math.max(
        5,
        Math.min(90, settings.fajrTawasihMinutesBeforeFajr ?? 30),
      );
      const tawasihSec = Math.floor(
        (fajrTodayForExtras.time.getTime() - tawasihMin * 60 * 1000) / 1000,
      );
      const tawasihKey = `tawasih-${todayStr}-${tawasihMin}`;
      if (
        isDueWithinWindow(tawasihSec, 300) &&
        !triggeredAlertsRef.current.has(tawasihKey)
      ) {
        markAlertHandled(tawasihKey);
        showSystemNotification(
          `تواشيح الفجر — ${activeTawasihVoice.reciterAr}`,
          `قبل أذان الفجر بـ ${tawasihMin} دقيقة — ${activeTawasihVoice.titleAr}`,
          tawasihKey,
        );
        setAdhanBanner({
          text: `تواشيح الفجر (${activeTawasihVoice.titleAr})`,
          actionLabel: 'استماع',
          onAction: () => playManagedAudio(activeTawasihVoice.url),
        });
        if (!getIsAdhanPlaying()) {
          playManagedAudio(activeTawasihVoice.url);
        }
      }
    }

    // Live Ramadan Suhoor trigger (ONLY during Ramadan, computed before Fajr)
    if (
      settings.adhanEnabled &&
      settings.suhoorEnabled &&
      hijri.month === 9 &&
      fajrTodayForExtras
    ) {
      const suhoorMin = Math.max(
        15,
        Math.min(120, settings.suhoorMinutesBeforeFajr ?? 45),
      );
      const suhoorSec = Math.floor(
        (fajrTodayForExtras.time.getTime() - suhoorMin * 60 * 1000) / 1000,
      );
      const suhoorKey = `suhoor-${todayStr}-${suhoorMin}`;
      if (
        isDueWithinWindow(suhoorSec, 300) &&
        !triggeredAlertsRef.current.has(suhoorKey)
      ) {
        markAlertHandled(suhoorKey);
        showSystemNotification(
          'تنبيه السحور — رمضان مبارك',
          `تبقى ${suhoorMin} دقيقة على أذان الفجر — تسحروا فإن في السحور بركة`,
          suhoorKey,
        );
        setAdhanBanner({
          text: `وقت السحور — متبقي ${suhoorMin} دقيقة على الفجر`,
          actionLabel: 'تنبيه صوتي',
          onAction: () => playManagedAudio('/audio/pre-istighfar.mp3'),
        });
        if (!getIsAdhanPlaying()) {
          playManagedAudio('/audio/pre-istighfar.mp3');
        }
      }
    }

    // Live Eid Takbeerat trigger (ONLY on actual Eid days)
    if (settings.adhanEnabled && settings.eidTakbeeratEnabled && activeEidVoice) {
      const eidStatus = getEidStatus(now);
      if (eidStatus.isEid && now.getHours() === 6 && now.getMinutes() >= 30) {
        const eidKey = `eid-${todayStr}`;
        if (!triggeredAlertsRef.current.has(eidKey)) {
          markAlertHandled(eidKey);
          showSystemNotification(
            `${eidStatus.labelAr} — تكبيرات العيد`,
            activeEidVoice.titleAr,
            eidKey,
          );
          setAdhanBanner({
            text: `${eidStatus.labelAr} — ${activeEidVoice.titleAr}`,
            actionLabel: 'استماع',
            onAction: () => playManagedAudio(activeEidVoice.url),
          });
          if (!getIsAdhanPlaying()) {
            playManagedAudio(activeEidVoice.url);
          }
        }
      }
    }

    if (settings.salawatReminderEnabled) {
      const intervalMin = Math.min(180, Math.max(1, Math.round(settings.salawatIntervalMinutes || 10)));
      const intervalMs = intervalMin * 60 * 1000;
      const anchorMs = getOrInitSalawatAnchor(intervalMin);
      const elapsedSinceAnchor = now.getTime() - anchorMs;
      if (elapsedSinceAnchor >= intervalMs) {
        const currentSlot = Math.floor(elapsedSinceAnchor / intervalMs);
        const slotSec = Math.floor((anchorMs + currentSlot * intervalMs) / 1000);
        const salawatKey = `salawat-${intervalMin}-${currentSlot}`;
        if (
          isDueWithinWindow(slotSec, 120) &&
          !triggeredAlertsRef.current.has(salawatKey)
        ) {
          markAlertHandled(salawatKey);
          // تشغيل صوت «صلي على النبي ﷺ» بدون إشعار وبشرط عدم تداخله مع الأذان/الإقامة/أي صوت أو مكالمة نشطة
          if (!getIsAdhanPlaying() && !AppAudioManager.getInstance().isPlaying) {
            void Promise.all([
              checkIsNativeAudioPlaying(),
              isNativeCallActive(),
            ]).then(([nativeBusy, callBusy]) => {
              if (
                !nativeBusy &&
                !callBusy &&
                !getIsAdhanPlaying() &&
                !AppAudioManager.getInstance().isPlaying
              ) {
                playManagedAudio(
                  resolveSalawatTrackById(settings.preferredSalawatTrack).url,
                );
              }
            });
          }
        }
      }
    }
  }, [
    showSplash,
    now,
    scheduleDateKey,
    dailyPrayerData,
    location.latitude,
    location.longitude,
    settings.adhanEnabled,
    settings.iqamahEnabled,
    settings.iqamahMinutes,
    settings.iqamahMinutesByPrayer,
    settings.postAdhanDuaEnabled,
    settings.preferredPostAdhanDua,
    settings.postAdhanDuaDelaySeconds,
    settings.qiyamEnabled,
    settings.enabledPrayers,
    settings.perPrayerAlertMode,
    settings.calculationMethod,
    settings.madhab,
    settings.prayerOffsets,
    settings.preferredIqamah,
    settings.perPrayerIqamah,
    settings.preferredPreAdhanSound,
    settings.preferredTawasih,
    settings.preferredEidTakbeer,
    settings.preAdhanEnabled,
    settings.preAdhanMinutes,
    settings.preferredAdhan,
    settings.perPrayerAdhan,
    settings.ramadanCannonEnabled,
    settings.suhoorEnabled,
    settings.suhoorMinutesBeforeFajr,
    settings.fajrTawasihEnabled,
    settings.fajrTawasihMinutesBeforeFajr,
    settings.eidTakbeeratEnabled,
    settings.postPrayerAzkarEnabled,
    settings.salawatReminderEnabled,
    settings.salawatIntervalMinutes,
    settings.preferredSalawatTrack,
    settings.prayerConfirmReminderEnabled,
    settings.adhanVolume,
    settings.qiyamTimeMode,
    settings.preferredQiyamSound,
    prayerLog,
    playManagedAudio,
    showSystemNotification,
  ]);

  const todayKey = getDateKey(now);
  const todayAzkarCounts = useMemo(
    () => (azkarLog.date === todayKey ? azkarLog.counts : {}),
    [azkarLog, todayKey],
  );

  // Active prayer waiting for "صليت ✓" confirmation
  const activeUnconfirmedPrayer = useMemo(() => {
    if (!settings.adhanEnabled || !(settings.prayerConfirmReminderEnabled ?? true)) {
      return null;
    }
    const nowMs = now.getTime();
    const passed = dailyPrayerData.schedule.filter(
      (item) =>
        item.key !== 'sunrise' &&
        (settings.enabledPrayers?.[item.key as TrackablePrayer] ?? true) &&
        item.time.getTime() <= nowMs &&
        nowMs - item.time.getTime() <= 2 * 60 * 60 * 1000,
    );
    if (passed.length === 0) return null;
    const latest = passed[passed.length - 1];
    const pKey = latest.key as TrackablePrayer;
    const status = prayerLog[todayKey]?.[pKey] || 'none';
    if (status === 'ontime' || status === 'late') return null;
    const elapsedMin = Math.floor((nowMs - latest.time.getTime()) / 60000);
    return {
      key: pKey,
      nameAr: latest.nameAr,
      elapsedMin,
    };
  }, [
    settings.adhanEnabled,
    settings.prayerConfirmReminderEnabled,
    settings.enabledPrayers,
    dailyPrayerData.schedule,
    now,
    prayerLog,
    todayKey,
  ]);

  const confirmPrayerAndStopReminders = useCallback(
    (dKey: string, pKey: TrackablePrayer) => {
      setPrayerLog((prev) => {
        const existingDay = prev[dKey] || {
          fajr: 'none',
          dhuhr: 'none',
          asr: 'none',
          maghrib: 'none',
          isha: 'none',
        };
        return {
          ...prev,
          [dKey]: {
            ...existingDay,
            [pKey]: 'ontime',
          },
        };
      });
      adhanAudioRef.current?.pause();
      void dismissNativePrayerReminder(dKey, pKey);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => {
            reg.active?.postMessage({
              type: 'DISMISS_PRAYER_REMINDER',
              dateKey: dKey,
              prayerKey: pKey,
            });
          })
          .catch(() => {});
      }
    },
    [setPrayerLog],
  );

  const handleActivateAllPermissions = useCallback(async () => {
    unlockAudioEngine();

    setGpsLoading(true);
    try {
      const saveGpsCoords = ({
        latitude,
        longitude,
      }: {
        latitude: number;
        longitude: number;
      }) => {
        const nearest = findNearestCity(latitude, longitude);
        setLocation({
          latitude,
          longitude,
          city: nearest.city,
          country: nearest.country,
          isGps: true,
        });
        setSettings((s) => ({
          ...s,
          calculationMethod: s.calculationMethod || 'UmmAlQura',
          autoLocationEnabled: true,
        }));
      };

      const snap = await requestAdhanCorePermissions({
        onGpsCoords: saveGpsCoords,
      });
      await captureLocationOnceIfNeeded(saveGpsCoords);

      const liveNotif: NotificationPermission | 'unsupported' =
        snap.notifications.status === 'granted'
          ? 'granted'
          : snap.notifications.status === 'denied'
            ? 'denied'
            : snap.notifications.status === 'unsupported'
              ? 'unsupported'
              : 'default';
      setNotifPermState(liveNotif);
    } finally {
      setGpsLoading(false);
    }

    setSettings((s) => ({
      ...s,
      adhanEnabled: true,
      calculationMethod: s.calculationMethod || 'UmmAlQura',
      enabledPrayers: {
        fajr: true,
        dhuhr: true,
        asr: true,
        maghrib: true,
        isha: true,
      },
      perPrayerAlertMode: {
        fajr: 'audio',
        sunrise: s.perPrayerAlertMode?.sunrise || 'silent',
        dhuhr: 'audio',
        asr: 'audio',
        maghrib: 'audio',
        isha: 'audio',
      },
      backgroundAlertsEnabled: true,
      lockScreenKeepAlive: true,
      postAdhanDuaEnabled: true,
      iqamahEnabled: true,
      prayerConfirmReminderEnabled: true,
      preAdhanMinutes:
        typeof s.preAdhanMinutes === 'number' &&
        s.preAdhanMinutes >= 0 &&
        s.preAdhanMinutes <= 60
          ? s.preAdhanMinutes
          : 10,
    }));
  }, [unlockAudioEngine, setLocation, setSettings]);

  const handleActivateSinglePermission = useCallback(
    async (key: AdhanSixPermissionKey) => {
      unlockAudioEngine();
      try {
        const snap = await openAdhanPermissionSystemPage(key, ({latitude, longitude}) => {
          markLocationSavedOnce();
          const nearest = findNearestCity(latitude, longitude);
          const nextLoc: UserLocation = {
            latitude,
            longitude,
            city: nearest.city,
            country: nearest.country,
            isGps: true,
          };
          setLocation(nextLoc);
          void saveNativeLocationPrefs({...nextLoc, savedOnce: true});
        });
        setAdhanPermSnapshot(snap);
        setAdhanPermChecked(true);
      } catch {
        // never crash if system settings activity is missing
      } finally {
        void syncAllRealPermissions();
      }
    },
    [unlockAudioEngine, setLocation, syncAllRealPermissions],
  );

  const handleRequestGps = useCallback(() => {
    setGpsLoading(true);
    setGpsError(null);
    void (async () => {
      try {
        try {
          await Geolocation.requestPermissions();
        } catch {
          // ignore on web
        }
        const ok = await refreshLiveGpsLocation();
        if (!ok) {
          setGpsError('تعذر الوصول إلى GPS — تأكد من تفعيل الموقع');
        } else {
          setSettings((s) => ({
            ...s,
            calculationMethod: s.calculationMethod || 'UmmAlQura',
            autoLocationEnabled: true,
          }));
        }
      } catch {
        setGpsError('تعذر الوصول إلى GPS — تأكد من تفعيل الموقع');
      } finally {
        setGpsLoading(false);
      }
    })();
  }, [refreshLiveGpsLocation, setSettings]);

  const handleToggleBookmark = useCallback(
    (bm: Omit<QuranBookmark, 'id' | 'createdAt'>) => {
      setBookmarks((prev) => {
        const exists = prev.find((item) => item.page === bm.page);
        if (exists) {
          return prev.filter((item) => item.page !== bm.page);
        }
        const created: QuranBookmark = {
          ...bm,
          id: `bm_${bm.page}_${Date.now()}`,
          createdAt: Date.now(),
        };
        return [created, ...prev];
      });
    },
    [setBookmarks],
  );

  const handleRemoveBookmark = useCallback(
    (id: string) => {
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    },
    [setBookmarks],
  );

  const handleSaveTestResult = useCallback(
    (res: MemorizationTestResult) => {
      setTestHistory((prev) => [res, ...prev].slice(0, 30));
    },
    [setTestHistory],
  );

  const handleUpdateLastRead = useCallback(
    (surahNumber: number, ayahNumber: number, page: number) => {
      setLastRead({
        surahNumber,
        ayahNumber,
        page,
        updatedAt: Date.now(),
      });
    },
    [setLastRead],
  );

  const handleIncrementAzkar = useCallback(
    (id: string, target: number) => {
      setAzkarLog((prev) => {
        const currentCounts = prev.date === todayKey ? prev.counts : {};
        const nextVal = Math.min(target, (currentCounts[id] || 0) + 1);
        return {
          date: todayKey,
          counts: {...currentCounts, [id]: nextVal},
        };
      });
    },
    [setAzkarLog, todayKey],
  );

  const handleResetAzkarCategory = useCallback(
    (catId: AzkarCategoryId) => {
      const cat = AZKAR_CATEGORIES.find((c) => c.id === catId);
      if (!cat) return;
      setAzkarLog((prev) => {
        const currentCounts = prev.date === todayKey ? {...prev.counts} : {};
        for (const item of cat.items) {
          delete currentCounts[item.id];
        }
        return {date: todayKey, counts: currentCounts};
      });
    },
    [setAzkarLog, todayKey],
  );

  const {azkarDoneToday, azkarTotalMorningEvening} = useMemo(() => {
    const mAndE = AZKAR_CATEGORIES.filter(
      (c) => c.id === 'morning' || c.id === 'evening',
    );
    let done = 0;
    let total = 0;
    for (const c of mAndE) {
      for (const item of c.items) {
        total++;
        if ((todayAzkarCounts[item.id] || 0) >= item.count) {
          done++;
        }
      }
    }
    return {azkarDoneToday: done, azkarTotalMorningEvening: total};
  }, [todayAzkarCounts]);

  const handleSetPrayerStatus = useCallback(
    (dateKey: string, prayer: TrackablePrayer, status: PrayerTrackStatus) => {
      setPrayerLog((prev) => {
        const existingDay = prev[dateKey] || {
          fajr: 'none',
          dhuhr: 'none',
          asr: 'none',
          maghrib: 'none',
          isha: 'none',
        };
        return {
          ...prev,
          [dateKey]: {
            ...existingDay,
            [prayer]: status,
          },
        };
      });
    },
    [setPrayerLog],
  );

  const headerNextPrayer = useMemo(() => {
    if (!isValidCoords(location.latitude, location.longitude)) {
      return {
        nameAr: 'تحديد الموقع',
        timeText: '--:--',
        countdown: '--:--:--',
      };
    }
    const nowMs = now.getTime();
    const nextItem = dailyPrayerData.schedule.find(
      (item) => item.time.getTime() > nowMs,
    );
    const targetName = nextItem ? nextItem.nameAr : 'الفجر';
    const targetTime = nextItem
      ? nextItem.time
      : new Date(
          dailyPrayerData.schedule[0].time.getTime() + 24 * 60 * 60 * 1000,
        );
    const remainingMs = Math.max(0, targetTime.getTime() - nowMs);
    return {
      nameAr: targetName,
      timeText: formatTime12(targetTime),
      countdown: formatCountdown(remainingMs),
    };
  }, [dailyPrayerData, now, location.latitude, location.longitude]);

  // Defer update prompt whenever Adhan modal is open or next prayer is within 10 minutes
  useEffect(() => {
    if (
      !availableUpdate?.updateAvailable ||
      availableUpdate.latestVersionCode <= availableUpdate.currentVersionCode ||
      updatePromptHandledThisLaunch ||
      updateModalOpen ||
      showSplash ||
      adhanGateOpen ||
      liveAdhanModal
    ) {
      return;
    }

    let isNextPrayerNear = false;
    if (
      isValidCoords(location.latitude, location.longitude) &&
      dailyPrayerData.schedule.length > 0
    ) {
      const nowMs = now.getTime();
      const nextItem = dailyPrayerData.schedule.find(
        (item) => item.time.getTime() > nowMs,
      );
      const targetMs = nextItem
        ? nextItem.time.getTime()
        : dailyPrayerData.schedule[0].time.getTime() + 24 * 60 * 60 * 1000;
      const remainingMs = targetMs - nowMs;
      isNextPrayerNear = remainingMs >= 0 && remainingMs < 10 * 60 * 1000;
    }

    if (isNextPrayerNear) {
      return;
    }

    updatePromptHandledThisLaunch = true;
    setUpdateModalOpen(true);
  }, [
    availableUpdate,
    updateModalOpen,
    showSplash,
    adhanGateOpen,
    liveAdhanModal,
    dailyPrayerData.schedule,
    now,
    location.latitude,
    location.longitude,
  ]);

  const handleTabSelect = (tab: TabId) => {
    if (
      tab === 'adhan' &&
      isNativeCapacitorAndroid() &&
      !areCore4AdhanPermissionsGranted(adhanPermSnapshot)
    ) {
      setAdhanGateOpen(true);
      return;
    }
    navigateForward({
      activeTab: tab,
      moreSubPage: tab === 'settings' ? 'settings' : 'menu',
      tag: `tab-${tab}`,
    });
  };

  const handleSelectMoreSubPage = (sub: MoreSubPageId) => {
    if (sub === 'settings') {
      navigateForward({
        activeTab: 'settings',
        moreSubPage: 'settings',
        tag: 'tab-settings',
      });
      return;
    }
    navigateForward({
      activeTab: 'more',
      moreSubPage: sub,
      tag: `sub-${sub}`,
    });
  };

  const handleOpenQuranResume = () => {
    setQuranDirective(null);
    navigateForward({
      activeTab: 'quran',
      moreSubPage: 'menu',
      tag: 'tab-quran-resume',
    });
  };

  const handleOpenQuranTest = () => {
    setDirectTestOpen(true);
    void loadOfflineJson<CompactSurah[]>('/data/quran.json')
      .then((loaded) => {
        if (Array.isArray(loaded) && loaded.length > 0) {
          setDirectTestSurahs(loaded);
        }
      })
      .catch(() => {});
  };

  const directTestEntries = useMemo(() => {
    const targetSurah =
      directTestSurahs.find((s) => s.n === lastRead.surahNumber) ||
      directTestSurahs[0];
    if (!targetSurah) return [];
    return targetSurah.ayahs.map((ayah) => ({surah: targetSurah, ayah}));
  }, [directTestSurahs, lastRead.surahNumber]);

  const handleOpenMoreSubPage = (
    sub: MoreSubPageId,
    storyCat?: StoryCategoryId,
  ) => {
    if (sub === 'settings') {
      navigateForward({
        activeTab: 'settings',
        moreSubPage: 'settings',
        tag: 'tab-settings',
      });
      return;
    }
    navigateForward({
      activeTab: 'more',
      moreSubPage: sub,
      storyCategory: storyCat,
      tag: `sub-${sub}`,
    });
  };

  const missingPermissionsList = useMemo(
    () =>
      adhanPermChecked
        ? getMissingAdhanPermissionsList(adhanPermSnapshot)
        : [],
    [adhanPermChecked, adhanPermSnapshot],
  );

  return (
    <div className="h-dvh w-full overflow-hidden bg-[#000000]">
      <div
        className={`relative flex h-dvh w-full flex-col overflow-hidden ${
          isForcedBlackGold ? 'bg-[#000000] text-white' : 'bg-white text-slate-900'
        }`}
      >
        {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

        {!showSplash && adhanGateOpen && (
          <AdhanPermissionGate
            onSaveLocation={(nextLoc) => {
              markLocationSavedOnce();
              setLocation(nextLoc);
              locationPrefsReadyRef.current = true;
              void saveNativeLocationPrefs({...nextLoc, savedOnce: true});
            }}
            onCompleted={() => {
              setAdhanGateOpen(false);
              if (!isValidCoords(location.latitude, location.longitude)) {
                void refreshLiveGpsLocation();
              }
              void syncAllRealPermissions();
              navigateForward({
                activeTab: 'adhan',
                moreSubPage: 'menu',
                tag: 'tab-adhan',
              });
            }}
            onCancel={() => setAdhanGateOpen(false)}
          />
        )}

        {showDeniedRecoveryDialog && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="الإشعارات محظورة — افتح الإعدادات واسمح"
            className="fixed inset-0 z-[9100] flex items-end justify-center bg-black/90 p-3 sm:items-center"
          >
            <div className="w-full max-w-md space-y-4 rounded-3xl border-2 border-red-500/70 bg-[#120707] p-5 text-white shadow-[0_0_48px_rgba(239,68,68,0.3)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-red-500/70 bg-red-500/15 text-red-300">
                    <BellRing className="h-5 w-5" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-sm font-extrabold text-red-200">
                      ممنوع — الإشعارات محظورة من المتصفح
                    </h2>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      النظام منع نافذة السماح التلقائية لأن الإذن مرفوض مسبقاً. اتبع الخطوات لفتحه يدوياً:
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDeniedRecoveryDialog(false)}
                  aria-label="إغلاق"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-black text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="space-y-1.5 rounded-2xl border border-red-500/35 bg-black/70 p-3 text-xs leading-relaxed text-zinc-200">
                {OPEN_SETTINGS_STEPS_AR.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void openNativeOrBrowserSettings();
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-red-500 px-3 text-xs font-extrabold text-white active:scale-95"
                >
                  <Settings className="h-4 w-4" />
                  <span>افتح الإعدادات واسمح</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeniedRecoveryDialog(false)}
                  className="flex min-h-[46px] items-center justify-center rounded-2xl border border-zinc-700 bg-black px-3 text-xs font-bold text-zinc-300 active:scale-95"
                >
                  حسناً
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Native Android Top AppBar (56px) with Live Prayer Time */}
        <header
          className={`z-40 shrink-0 border-b border-[#C9A227]/40 ${
            isForcedBlackGold
              ? 'bg-[#000000]/95 backdrop-blur-md'
              : 'bg-white/95 backdrop-blur-md'
          }`}
        >
          <div className="flex h-[56px] w-full items-center justify-between gap-2 px-3">
            <button
              type="button"
              onClick={() => handleTabSelect('home')}
              className="flex min-h-[44px] min-w-0 items-center gap-2 text-right transition-transform active:scale-[0.98]"
            >
              <img
                src="/pwa-192x192.png"
                alt="البرنامج الإسلامي الذهبي"
                className="h-9 w-9 shrink-0 rounded-xl border border-[#C9A227] object-cover"
              />
              <div className="min-w-0">
                <span className="font-quran block truncate text-[15px] font-bold leading-tight text-[#9A7415] dark:text-[#F3D56B]">
                  البرنامج الإسلامي الذهبي
                </span>
                <span className="block truncate text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
                  {location.city}
                </span>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleOpenMoreSubPage('tracker')}
                aria-label={`الصلاة القادمة ${headerNextPrayer.nameAr}`}
                className="flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-[#C9A227]/65 bg-[#120D03] px-2.5 py-1 text-right text-white transition active:scale-[0.97]"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0 text-[#C9A227]" />
                <div className="leading-tight">
                  <span className="block text-[10px] font-extrabold text-[#FCE38A]">
                    {headerNextPrayer.nameAr} · {headerNextPrayer.timeText}
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono-num block text-[10px] font-bold text-zinc-300"
                  >
                    باقي {headerNextPrayer.countdown}
                  </span>
                </div>
              </button>

              <PWAInstallButton compact />

              <button
                type="button"
                onClick={() =>
                  setSettings((s) => ({...s, darkMode: !s.darkMode}))
                }
                aria-label={
                  settings.darkMode
                    ? 'تغيير الخلفية إلى البيضاء'
                    : 'تغيير الخلفية إلى السوداء'
                }
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl border border-[#C9A227]/65 bg-black/40 text-[#C9A227] transition active:scale-[0.95]"
              >
                {settings.darkMode ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Active Prayer Confirmation / Adhan Alert / Update Toast / Download Progress Strip */}
        {(justUpdatedToast ||
          activeUnconfirmedPrayer ||
          adhanBanner ||
          offlineDl.status === 'downloading' ||
          offlineDl.status === 'paused' ||
          (offlineDl.status === 'completed' && offlineDoneBannerVisible)) && (
          <div className="shrink-0 space-y-2 border-b border-[#C9A227]/25 px-3 py-2">
            {justUpdatedToast && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-emerald-500/70 bg-emerald-950/85 px-3 py-2 text-white">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{justUpdatedToast}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setJustUpdatedToast(null)}
                  aria-label="إغلاق إشعار التحديث"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-400/40 text-emerald-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {activeUnconfirmedPrayer && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#FCE38A] bg-gradient-to-l from-[#1C1404] via-[#120D02] to-[#080601] px-3 py-2 text-white">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#FCE38A]">
                    <BellRing className="h-4 w-4 shrink-0 text-[#FCE38A]" />
                    <span>هل صليت {activeUnconfirmedPrayer.nameAr}؟</span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-300">
                    {activeUnconfirmedPrayer.elapsedMin > 0
                      ? `مرّ ${activeUnconfirmedPrayer.elapsedMin} دقيقة — اضغط صليت لإيقاف التذكير`
                      : 'حان وقت الصلاة — اضغط صليت عند الانتهاء'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    confirmPrayerAndStopReminders(
                      todayKey,
                      activeUnconfirmedPrayer.key,
                    )
                  }
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-gradient-to-b from-[#FCE38A] to-[#C9A227] px-3.5 text-xs font-extrabold text-black active:scale-95"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>صليت ✓</span>
                </button>
              </div>
            )}

            {adhanBanner && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#C9A227] bg-[#0D0A02] px-3 py-2 text-white">
                <div className="flex min-w-0 items-center gap-2 text-xs font-bold text-[#F3D56B]">
                  <BellRing className="h-4 w-4 shrink-0 text-[#C9A227]" />
                  <span className="truncate">{adhanBanner.text}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {adhanBanner.actionLabel && adhanBanner.onAction && (
                    <button
                      type="button"
                      onClick={adhanBanner.onAction}
                      className="min-h-[36px] rounded-xl bg-[#C9A227] px-2.5 py-1 text-[11px] font-bold text-black"
                    >
                      {adhanBanner.actionLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      adhanAudioRef.current?.pause();
                      setAdhanBanner(null);
                    }}
                    aria-label="إغلاق تنبيه الأذان"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/60 text-[#F3D56B]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {(offlineDl.status === 'downloading' ||
              offlineDl.status === 'paused' ||
              (offlineDl.status === 'completed' &&
                offlineDoneBannerVisible)) && (
              <div className="space-y-2 rounded-2xl border-2 border-[#C9A227] bg-[#0B0902] p-2.5 text-white shadow-[0_6px_22px_rgba(201,162,39,0.22)]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#FCE38A]" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-extrabold text-[#FCE38A]">
                        {offlineDl.status === 'completed'
                          ? 'تم تحميل المحتوى بالكامل ✓'
                          : offlineDl.status === 'paused'
                            ? `التحميل متوقف — باقي ${offlineDl.remainingMb} ميجا`
                            : offlineDl.mode === 'updating'
                              ? 'جاري تحميل تحديث المحتوى تلقائيًا...'
                              : 'جاري تحميل المحتوى المختار للعمل بدون نت'}
                      </p>
                      <p className="text-[11px] font-semibold text-zinc-300">
                        {offlineDl.status === 'completed'
                          ? `تم تحميل ${offlineDl.totalMb} ميجا من ${offlineDl.totalMb} ميجا — باقي 0 ميجا — 100%`
                          : offlineDl.status === 'paused' &&
                              offlineDl.pauseReason === 'offline'
                            ? `تم تحميل ${offlineDl.downloadedMb} من ${offlineDl.totalMb} ميجا (${offlineDl.percent}%) — سيكمل تلقائيًا فور عودة النت`
                            : `تم تحميل ${offlineDl.downloadedMb} من ${offlineDl.totalMb} ميجا — باقي ${offlineDl.remainingMb} ميجا — ${offlineDl.percent}%`}
                      </p>
                    </div>
                  </div>
                  {offlineDl.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => setOfflineDoneBannerVisible(false)}
                      aria-label="إغلاق إشعار اكتمال التحميل"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/60 text-[#FCE38A]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#C9A227]/45 bg-black">
                    <div
                      className="h-full bg-gradient-to-l from-[#FCE38A] to-[#C9A227] transition-all duration-300"
                      style={{
                        width: `${offlineDl.status === 'completed' ? 100 : Math.max(3, offlineDl.percent)}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono-num shrink-0 text-[11px] font-extrabold text-[#FCE38A]">
                    {offlineDl.status === 'completed' ? 100 : offlineDl.percent}%
                  </span>
                </div>

                {(offlineDl.status === 'downloading' ||
                  offlineDl.status === 'paused') && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={offlineDl.status !== 'downloading'}
                      onClick={() => void pauseFullOfflineBackgroundDownload()}
                      className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-3 text-[11px] font-extrabold ${
                        offlineDl.status === 'downloading'
                          ? 'border-[#C9A227] bg-black text-[#FCE38A]'
                          : 'border-zinc-700 bg-black/50 text-zinc-500'
                      }`}
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>إيقاف مؤقت</span>
                    </button>
                    <button
                      type="button"
                      disabled={offlineDl.status !== 'paused'}
                      onClick={() =>
                        void resumeFullOfflineBackgroundDownload(
                          settings.preferredReciter,
                        )
                      }
                      className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold ${
                        offlineDl.status === 'paused'
                          ? 'bg-[#C9A227] text-black'
                          : 'border border-zinc-700 bg-black/50 text-zinc-500'
                      }`}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>استئناف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void cancelFullOfflineBackgroundDownload()}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-500/60 bg-red-950/30 px-3 text-[11px] font-bold text-red-200"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>إلغاء</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Native Mobile Vertical Scroll Body (TikTok/WhatsApp-like smooth vertical feed) */}
        <main
          id="app-main-scroll"
          ref={mainScrollRef}
          className={`no-scrollbar w-full flex-1 overflow-y-auto overscroll-y-contain ${
            activeTab === 'quran'
              ? 'px-1 pt-1 pb-1'
              : 'px-3 pt-2.5 pb-6'
          }`}
        >
          {activeTab === 'home' && (
            <HomeView
              now={now}
              location={location}
              onSelectLocation={setLocation}
              onRequestGps={handleRequestGps}
              gpsLoading={gpsLoading}
              gpsError={gpsError}
              settings={settings}
              khatma={khatma}
              azkarDoneToday={azkarDoneToday}
              azkarTotalMorningEvening={azkarTotalMorningEvening}
              onNavigateTab={handleTabSelect}
              onOpenQuranResume={handleOpenQuranResume}
              lastReadPage={lastRead.page || khatma.currentPage || 1}
              onOpenQuranTest={handleOpenQuranTest}
              onOpenMoreSubPage={handleOpenMoreSubPage}
              missingPermissions={missingPermissionsList}
              onActivatePermission={(k) => void handleActivateSinglePermission(k)}
              onOpenAdhanPermissionsWizard={() => {
                handleTabSelect('adhan');
              }}
            />
          )}

          {activeTab === 'quran' && (
            <QuranView
              bookmarks={bookmarks}
              onToggleBookmark={handleToggleBookmark}
              onRemoveBookmark={handleRemoveBookmark}
              khatma={khatma}
              onUpdateKhatma={setKhatma}
              fontSize={settings.quranFontSize}
              onChangeFontSize={(size) =>
                setSettings((s) => ({...s, quranFontSize: size}))
              }
              preferredReciter={settings.preferredReciter}
              onChangePreferredReciter={(id: ReciterId) =>
                setSettings((s) => ({...s, preferredReciter: id}))
              }
              testHistory={testHistory}
              onSaveTestResult={handleSaveTestResult}
              lastRead={lastRead}
              onUpdateLastRead={handleUpdateLastRead}
              launchDirective={quranDirective}
              onConsumeLaunchDirective={() => setQuranDirective(null)}
            />
          )}

          {activeTab === 'adhan' && (
            <AdhanMuezzinView
              now={now}
              location={location}
              onSelectLocation={setLocation}
              onRequestGps={handleRequestGps}
              gpsLoading={gpsLoading}
              settings={settings}
              onUpdateSettings={setSettings}
              onActivateAdhanEngine={handleActivateAllPermissions}
              parentPermSnapshot={adhanPermSnapshot}
              onOpenPermissionsScreen={() => handleOpenMoreSubPage('permissions')}
            />
          )}

          {activeTab === 'azkar' && (
            <AzkarView
              counts={todayAzkarCounts}
              onIncrement={handleIncrementAzkar}
              onResetCategory={handleResetAzkarCategory}
            />
          )}

          {activeTab === 'qibla' && (
            <QiblaView
              location={location}
              onRequestGps={handleRequestGps}
              gpsLoading={gpsLoading}
            />
          )}

          {(activeTab === 'settings' || activeTab === 'more') && (
            <MoreView
              subPage={
                activeTab === 'settings' && moreSubPage === 'menu'
                  ? 'settings'
                  : moreSubPage
              }
              onSelectSubPage={handleSelectMoreSubPage}
              onBack={() => {
                navigateBackFromStack(false);
              }}
              storyCategory={storyCategory}
              now={now}
              location={location}
              onSelectLocation={setLocation}
              onRequestGps={handleRequestGps}
              gpsLoading={gpsLoading}
              settings={settings}
              onUpdateSettings={setSettings}
              prayerLog={prayerLog}
              onSetPrayerStatus={handleSetPrayerStatus}
              onActivateAdhanEngine={handleActivateAllPermissions}
              appVersionInfo={appVersionInfo}
              updateCheckLoading={updateCheckLoading}
              manualUpdateNotice={manualUpdateNotice}
              updateDownloadProgress={updateDownloadProgress}
              hasAvailableUpdate={Boolean(availableUpdate?.updateAvailable)}
              onCheckForUpdate={() => void handleManualCheckForUpdate()}
              onOpenUpdateDialog={() => {
                if (availableUpdate) setUpdateModalOpen(true);
              }}
              onSaveUpdateFeedUrl={handleSaveUpdateFeedUrl}
              onReRequestPermissions={() => setAdhanGateOpen(true)}
            />
          )}
        </main>

        {/* Native Android Bottom Navigation Bar (390px APK Tab Bar) */}
        <nav
          aria-label="شريط التنقل السفلي"
          className={`pb-safe z-40 shrink-0 border-t border-[#C9A227]/45 ${
            isForcedBlackGold
              ? 'bg-[#000000]/95 backdrop-blur-md'
              : 'bg-white/95 backdrop-blur-md'
          }`}
        >
          <div className="grid h-[60px] grid-cols-6 items-center px-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id ||
                (activeTab === 'more' && item.id === 'settings');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabSelect(item.id)}
                  className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-2xl transition-all active:scale-95 ${
                    isActive
                      ? 'text-[#C9A227]'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  <span
                    className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                      isActive ? 'bg-[#C9A227]/18' : ''
                    }`}
                  >
                    <Icon
                      className={`h-[19px] w-[19px] ${
                        isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'
                      }`}
                    />
                  </span>
                  <span className="whitespace-nowrap text-[10px] font-bold leading-none">
                    {item.labelAr}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {liveAdhanModal && (
          <AdhanLiveModal
            prayerNameAr={liveAdhanModal.prayerNameAr}
            prayerKey={liveAdhanModal.prayerKey}
            voice={liveAdhanModal.voice}
            cityAr={location.city}
            countryAr={location.country}
            now={now}
            schedule={dailyPrayerData.schedule}
            mode={liveAdhanModal.mode || 'adhan'}
            nativeManagedAudio={Boolean(liveAdhanModal.nativeManagedAudio)}
            postAdhanDuaEnabled={settings.postAdhanDuaEnabled ?? true}
            iqamahVoice={resolveIqamahVoiceById(
              liveAdhanModal.prayerKey
                ? settings.perPrayerIqamah?.[liveAdhanModal.prayerKey] ||
                    settings.preferredIqamah
                : settings.preferredIqamah,
            )}
            iqamahMinutes={
              liveAdhanModal.prayerKey
                ? settings.iqamahMinutesByPrayer?.[liveAdhanModal.prayerKey] ??
                  DEFAULT_IQAMAH_MINUTES_BY_PRAYER[liveAdhanModal.prayerKey]
                : settings.iqamahMinutes || 20
            }
            preAdhanVoice={resolvePreAdhanVoiceById(
              settings.preferredPreAdhanSound,
            )}
            preAdhanMinutes={settings.preAdhanMinutes}
            qiyamVoice={resolveQiyamVoiceById(settings.preferredQiyamSound)}
            qiyamTimeLabelAr={
              settings.qiyamTimeMode === '2am'
                ? '٢:٠٠ ليلاً'
                : settings.qiyamTimeMode === 'before_fajr'
                  ? 'قبل الفجر بـ ٣٠ دقيقة'
                  : '١٠:٠٠ مساءً'
            }
            adhanVolume={settings.adhanVolume ?? 100}
            iqamahVolume={settings.iqamahVolume ?? 100}
            postAdhanDuaVoice={resolvePostAdhanDuaVoiceById(
              settings.preferredPostAdhanDua,
            )}
            postAdhanDuaDelaySeconds={settings.postAdhanDuaDelaySeconds ?? 135}
            onConfirmPrayed={
              liveAdhanModal.prayerKey
                ? () =>
                    confirmPrayerAndStopReminders(
                      todayKey,
                      liveAdhanModal.prayerKey!,
                    )
                : undefined
            }
            isPrayerConfirmed={
              liveAdhanModal.prayerKey
                ? prayerLog[todayKey]?.[liveAdhanModal.prayerKey] ===
                    'ontime' ||
                  prayerLog[todayKey]?.[liveAdhanModal.prayerKey] === 'late'
                : false
            }
            onSnooze5Min={() => {
              const snoozeSnap = liveAdhanModal;
              setAdhanBanner({
                text: `تم تأجيل ${snoozeSnap.prayerNameAr} لمدة 5 دقائق`,
              });
              window.setTimeout(() => {
                setLiveAdhanModal({
                  prayerNameAr: snoozeSnap.prayerNameAr,
                  prayerKey: snoozeSnap.prayerKey,
                  voice: snoozeSnap.voice,
                  mode: 'adhan',
                });
              }, 5 * 60 * 1000);
            }}
            onClose={() => {
              void stopActiveNativeAdhan();
              setLiveAdhanModal(null);
            }}
            onPlayPostAzkar={
              settings.postPrayerAzkarEnabled ? playPostPrayerAzkar : undefined
            }
          />
        )}

        {directTestOpen && directTestEntries.length > 0 && (
          <QuranTestModal
            entries={directTestEntries}
            allSurahs={directTestSurahs}
            initialSurahNumber={lastRead.surahNumber || 1}
            initialAyahNumber={lastRead.ayahNumber || 1}
            currentPage={lastRead.page || khatma.currentPage || 1}
            lastRead={lastRead}
            onUpdateLastRead={handleUpdateLastRead}
            history={testHistory}
            preferredReciter={settings.preferredReciter}
            onSaveResult={handleSaveTestResult}
            onClose={() => setDirectTestOpen(false)}
          />
        )}

        {postPrayerDuaOpen && (
          <PostPrayerDuaScreen
            prayerNameAr={postPrayerDuaOpen.prayerNameAr}
            onClose={() => setPostPrayerDuaOpen(null)}
          />
        )}

        {updateModalOpen && availableUpdate && (
          <AppUpdateDialog
            update={availableUpdate}
            progress={updateDownloadProgress}
            errorMessage={updateError}
            onUpdateNow={() => void handleStartUpdateDownload()}
            onLater={() => {
              updatePromptHandledThisLaunch = true;
              setUpdateModalOpen(false);
              if (availableUpdate) {
                void dismissAppUpdate(availableUpdate.latestVersionCode);
              }
            }}
            onInstallNow={() => void handleInstallDownloadedUpdate()}
            onOpenInstallPermission={() => void handleOpenUnknownAppsPermission()}
          />
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [rawSettings, setSettings] = useLocalStorage<AppSettings>(
    'ana_muslim_settings_v2',
    DEFAULT_SETTINGS,
  );
  const settings: AppSettings = useMemo(
    () => ({
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      fajrTawasihEnabled: rawSettings?.fajrTawasihEnabled ?? false,
      fajrTawasihMinutesBeforeFajr:
        typeof rawSettings?.fajrTawasihMinutesBeforeFajr === 'number' &&
        rawSettings.fajrTawasihMinutesBeforeFajr >= 5 &&
        rawSettings.fajrTawasihMinutesBeforeFajr <= 90
          ? rawSettings.fajrTawasihMinutesBeforeFajr
          : 30,
      suhoorEnabled: rawSettings?.suhoorEnabled ?? false,
      suhoorMinutesBeforeFajr:
        typeof rawSettings?.suhoorMinutesBeforeFajr === 'number' &&
        rawSettings.suhoorMinutesBeforeFajr >= 15 &&
        rawSettings.suhoorMinutesBeforeFajr <= 120
          ? rawSettings.suhoorMinutesBeforeFajr
          : 45,
      eidTakbeeratEnabled: rawSettings?.eidTakbeeratEnabled ?? false,
      fridayKahfReminder: false,
      preferredPreAdhanSound:
        rawSettings?.preferredPreAdhanSound &&
        PRE_ADHAN_VOICES_10.some(
          (p) => p.id === rawSettings.preferredPreAdhanSound,
        )
          ? rawSettings.preferredPreAdhanSound
          : DEFAULT_SETTINGS.preferredPreAdhanSound,
      preAdhanMinutes:
        typeof rawSettings?.preAdhanMinutes === 'number' &&
        rawSettings.preAdhanMinutes >= 0 &&
        rawSettings.preAdhanMinutes <= 60
          ? rawSettings.preAdhanMinutes
          : 10,
      preferredIqamah: resolveIqamahVoiceById(rawSettings?.preferredIqamah).id,
      preferredTawasih:
        rawSettings?.preferredTawasih === 'tawasih-housaini'
          ? 'tawasih-naqshabandi-1'
          : rawSettings?.preferredTawasih || DEFAULT_SETTINGS.preferredTawasih,
      postAdhanDuaEnabled: rawSettings?.postAdhanDuaEnabled ?? true,
      preferredPostAdhanDua:
        rawSettings?.preferredPostAdhanDua &&
        POST_ADHAN_DUA_VOICES_10.some(
          (d) => d.id === rawSettings.preferredPostAdhanDua,
        )
          ? rawSettings.preferredPostAdhanDua
          : DEFAULT_SETTINGS.preferredPostAdhanDua,
      postAdhanDuaDelaySeconds:
        rawSettings?.postAdhanDuaDelaySeconds ??
        DEFAULT_SETTINGS.postAdhanDuaDelaySeconds,
      iqamahMinutes:
        rawSettings?.iqamahMinutes ?? DEFAULT_SETTINGS.iqamahMinutes,
      iqamahMinutesByPrayer: {
        ...DEFAULT_IQAMAH_MINUTES_BY_PRAYER,
        ...(rawSettings?.iqamahMinutesByPrayer || {}),
      },
      adhanVolume:
        rawSettings?.adhanVolume ?? DEFAULT_SETTINGS.adhanVolume,
      iqamahVolume:
        rawSettings?.iqamahVolume ?? DEFAULT_SETTINGS.iqamahVolume,
      qiyamTimeMode:
        rawSettings?.qiyamTimeMode || DEFAULT_SETTINGS.qiyamTimeMode,
      preferredQiyamSound: resolveQiyamVoiceById(
        rawSettings?.preferredQiyamSound,
      ).id,
      autoLocationEnabled:
        rawSettings?.autoLocationEnabled ?? DEFAULT_SETTINGS.autoLocationEnabled,
      qiyamEnabled: rawSettings?.qiyamEnabled ?? true,
      prayerConfirmReminderEnabled:
        rawSettings?.prayerConfirmReminderEnabled ?? true,
      salawatReminderEnabled: rawSettings?.salawatReminderEnabled ?? true,
      salawatIntervalMinutes:
        typeof rawSettings?.salawatIntervalMinutes === 'number' &&
        Number.isFinite(rawSettings.salawatIntervalMinutes)
          ? Math.min(180, Math.max(1, Math.round(rawSettings.salawatIntervalMinutes)))
          : DEFAULT_SETTINGS.salawatIntervalMinutes,
      preferredSalawatTrack:
        rawSettings?.preferredSalawatTrack &&
        SALAWAT_AUDIO_TRACKS.some(
          (s) => s.id === rawSettings.preferredSalawatTrack,
        )
          ? rawSettings.preferredSalawatTrack
          : DEFAULT_SETTINGS.preferredSalawatTrack,
      prayerOffsets: {
        ...DEFAULT_PRAYER_OFFSETS,
        ...(rawSettings?.prayerOffsets || {}),
      },
      perPrayerAdhan: {
        ...DEFAULT_SETTINGS.perPrayerAdhan,
        ...(rawSettings?.perPrayerAdhan || {}),
      },
      perPrayerIqamah: {
        ...DEFAULT_SETTINGS.perPrayerIqamah!,
        ...(rawSettings?.perPrayerIqamah || {}),
      },
      enabledPrayers: {
        ...DEFAULT_SETTINGS.enabledPrayers,
        ...(rawSettings?.enabledPrayers || {}),
      },
    }),
    [rawSettings],
  );

  const [khatma, setKhatma] = useLocalStorage<KhatmaPlan>('ana_muslim_khatma', {
    targetDays: 30,
    startDate: getDateKey(new Date()),
    currentPage: 1,
    completedPages: [],
  });

  return (
    <AppContent
      settings={settings}
      setSettings={setSettings}
      khatma={khatma}
      setKhatma={setKhatma}
    />
  );
}
