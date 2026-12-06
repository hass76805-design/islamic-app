import React, {useEffect, useMemo, useState} from 'react';
import {
  AudioLines,
  Award,
  BellRing,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleDot,
  Clock,
  Compass,
  Copy,
  Download,
  Headphones,
  Heart,
  HeartHandshake,
  HelpCircle,
  Loader2,
  MapPin,
  Mic,
  Moon,
  MoonStar,
  Navigation,
  Play,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import {PRESET_CITIES} from '../data/cities';
import {
  AppSettings,
  KhatmaPlan,
  MoreSubPageId,
  PrayerKey,
  StoryCategoryId,
  TabId,
  UserLocation,
} from '../types';
import {useHardwareBack} from '../utils/backNavigation';
import {formatGregorianAr, getDateKey, getHijriParts} from '../utils/hijri';
import {
  computeDailyPrayerData,
  DEFAULT_PRAYER_OFFSETS,
  formatClock12,
  formatClock24,
  formatCountdown,
  formatTime12,
} from '../utils/prayerTimes';
import {
  BackgroundOfflineProgress,
  estimateOfflineSelection,
  getAllOfflineSectionIds,
  getAvailableOfflineSections,
  getCurrentOfflineProgress,
  getDownloadedOfflineSections,
  OfflineSectionId,
  resumeFullOfflineBackgroundDownload,
  startFullOfflineBackgroundDownload,
  subscribeDownloadedSections,
  subscribeOfflineDownloadState,
} from '../utils/offlineAudioCache';

import {
  OPEN_SETTINGS_STEPS_AR,
  openNativeOrBrowserSettings,
} from '../utils/permissions';

interface HomeViewProps {
  now: Date;
  location: UserLocation;
  onSelectLocation: (loc: UserLocation) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  gpsError: string | null;
  settings: AppSettings;
  khatma: KhatmaPlan;
  azkarDoneToday: number;
  azkarTotalMorningEvening: number;
  onNavigateTab: (tab: TabId) => void;
  onOpenQuranResume: () => void;
  lastReadPage?: number;
  onOpenQuranTest: () => void;
  onOpenMoreSubPage: (sub: MoreSubPageId, storyCat?: StoryCategoryId) => void;
  showPermBanner?: boolean;
  notifPermGranted?: boolean;
  notifPermStatus?: NotificationPermission | 'unsupported';
  onActivateAllPermissions?: () => Promise<void> | void;
  onDismissPermBanner?: () => void;
}

const PRAYER_ICON: Record<PrayerKey, React.ReactNode> = {
  fajr: <Sunrise className="h-4 w-4 text-[#C9A227]" />,
  sunrise: <Sun className="h-4 w-4 text-[#C9A227]" />,
  dhuhr: <Sun className="h-4 w-4 text-[#C9A227]" />,
  asr: <Sun className="h-4 w-4 text-[#C9A227]" />,
  maghrib: <Sunset className="h-4 w-4 text-[#C9A227]" />,
  isha: <Moon className="h-4 w-4 text-[#C9A227]" />,
};

export const HomeView: React.FC<HomeViewProps> = ({
  now,
  location,
  onSelectLocation,
  onRequestGps,
  gpsLoading,
  gpsError,
  settings,
  khatma,
  azkarDoneToday,
  azkarTotalMorningEvening,
  onNavigateTab,
  onOpenQuranResume,
  lastReadPage = 1,
  onOpenQuranTest,
  onOpenMoreSubPage,
  showPermBanner = false,
  notifPermGranted = false,
  notifPermStatus = 'default',
  onActivateAllPermissions,
  onDismissPermBanner,
}) => {
  const [showPermGuide, setShowPermGuide] = useState(false);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [offlineChecklistOpen, setOfflineChecklistOpen] = useState(false);
  const [offlineSummaryOpen, setOfflineSummaryOpen] = useState(false);
  const [selectedSections, setSelectedSections] = useState<OfflineSectionId[]>(
    () => getDownloadedOfflineSections(),
  );
  const [downloadedSections, setDownloadedSections] = useState<
    OfflineSectionId[]
  >(() => getDownloadedOfflineSections());
  const [selectionWarning, setSelectionWarning] = useState(false);
  const [offlineDownloadState, setOfflineDownloadState] =
    useState<BackgroundOfflineProgress>(() => getCurrentOfflineProgress());
  const [timeFormat, setTimeFormat] = useState<'12' | '24'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('alzahabi_time_format');
      if (saved === '12' || saved === '24') return saved;
    }
    return '12';
  });

  useHardwareBack(cityPickerOpen, () => setCityPickerOpen(false));
  useHardwareBack(shareModalOpen, () => setShareModalOpen(false));
  useHardwareBack(offlineChecklistOpen, () => setOfflineChecklistOpen(false));
  useHardwareBack(offlineSummaryOpen, () => setOfflineSummaryOpen(false));

  useEffect(() => {
    const unsubProgress = subscribeOfflineDownloadState((next) => {
      setOfflineDownloadState(next);
      const fromMeta = next.sections || [];
      if (fromMeta.length > 0) {
        setSelectedSections((prev) =>
          prev.length === 0 ? fromMeta : Array.from(new Set([...prev, ...fromMeta])),
        );
      }
    });
    const unsubSections = subscribeDownloadedSections(setDownloadedSections);
    return () => {
      unsubProgress();
      unsubSections();
    };
  }, []);

  const availableSections = useMemo(() => getAvailableOfflineSections(), []);
  const allSectionIds = useMemo(() => getAllOfflineSectionIds(), []);
  const allSectionsEstimate = useMemo(
    () => estimateOfflineSelection(allSectionIds),
    [allSectionIds],
  );
  const isAllSelected =
    allSectionIds.length > 0 &&
    allSectionIds.every((id) => selectedSections.includes(id));
  const selectionEstimate = useMemo(
    () => estimateOfflineSelection(selectedSections),
    [selectedSections],
  );

  const toggleSectionOption = (id: OfflineSectionId) => {
    setSelectionWarning(false);
    setSelectedSections((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAllSections = () => {
    setSelectionWarning(false);
    setSelectedSections((prev) =>
      allSectionIds.every((id) => prev.includes(id)) ? [] : [...allSectionIds],
    );
  };

  const handleConfirmChecklist = () => {
    if (selectedSections.length === 0) {
      setSelectionWarning(true);
      return;
    }
    setSelectionWarning(false);
    setOfflineChecklistOpen(false);
    setOfflineSummaryOpen(true);
  };

  const handleConfirmStartFullDownload = () => {
    const chosen =
      selectedSections.length > 0 ? selectedSections : allSectionIds;
    setOfflineSummaryOpen(false);
    void startFullOfflineBackgroundDownload(settings.preferredReciter, chosen);
  };

  const toggleTimeFormat = () => {
    setTimeFormat((prev) => {
      const next = prev === '12' ? '24' : '12';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('alzahabi_time_format', next);
      }
      return next;
    });
  };

  const dateKey = getDateKey(now);
  const hijri = useMemo(
    () => getHijriParts(now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dateKey],
  );
  const gregorianStr = useMemo(
    () => formatGregorianAr(now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dateKey],
  );
  const clock24 = formatClock24(now);
  const clock12 = formatClock12(now);

  const dailyData = useMemo(
    () =>
      computeDailyPrayerData(
        location.latitude,
        location.longitude,
        new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0),
        settings.calculationMethod,
        settings.madhab,
        settings.prayerOffsets || DEFAULT_PRAYER_OFFSETS,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      location.latitude,
      location.longitude,
      dateKey,
      settings.calculationMethod,
      settings.madhab,
      settings.prayerOffsets,
    ],
  );

  const nowMs = now.getTime();
  const {schedule, nextPrayer} = useMemo(() => {
    const items = dailyData.schedule;
    const nextIdx = items.findIndex((item) => item.time.getTime() > nowMs);
    const computedSchedule = items.map((item, idx) => ({
      ...item,
      isNext: nextIdx >= 0 ? idx === nextIdx : idx === 0,
      isPassed: item.time.getTime() <= nowMs,
    }));

    const targetItem = nextIdx >= 0 ? items[nextIdx] : null;
    const prevIdx = nextIdx > 0 ? nextIdx - 1 : items.length - 1;
    const nextNameAr = targetItem ? targetItem.nameAr : 'الفجر';
    const nextTime = targetItem
      ? targetItem.time
      : new Date(items[0].time.getTime() + 24 * 60 * 60 * 1000);
    const prevTime = targetItem
      ? nextIdx > 0
        ? items[prevIdx].time
        : new Date(items[items.length - 1].time.getTime() - 24 * 60 * 60 * 1000)
      : items[items.length - 1].time;

    const span = Math.max(1, nextTime.getTime() - prevTime.getTime());
    const elapsed = Math.max(0, nowMs - prevTime.getTime());
    const progressPercent = Math.min(100, Math.max(0, (elapsed / span) * 100));
    const remainingMs = Math.max(0, nextTime.getTime() - nowMs);

    return {
      schedule: computedSchedule,
      nextPrayer: {
        ...dailyData.nextPrayer,
        nextNameAr,
        nextTime,
        remainingMs,
        remainingFormatted: formatCountdown(remainingMs),
        progressPercent,
      },
    };
  }, [dailyData, nowMs]);

  const filteredCities = useMemo(() => {
    const q = citySearch.trim();
    if (!q) return PRESET_CITIES;
    return PRESET_CITIES.filter(
      (c) => c.city.includes(q) || c.country.includes(q),
    );
  }, [citySearch]);

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (nextPrayer.progressPercent / 100) * circumference;

  const gridModules: Array<{
    id: string;
    titleAr: string;
    subtitleAr: string;
    badgeAr: string;
    icon: React.ReactNode;
    accent?: 'gold' | 'primary';
    onClick: () => void;
  }> = [
    {
      id: 'quran',
      titleAr: 'القرآن الكريم',
      subtitleAr: 'مصحف المدينة والتفسير',
      badgeAr: `ص ${lastReadPage} · ${khatma.completedPages.length}/604`,
      icon: <BookOpen className="h-5 w-5" />,
      onClick: onOpenQuranResume,
    },
    {
      id: 'adhan',
      titleAr: 'المؤذن الإلكتروني',
      subtitleAr: 'الأذان التلقائي · الخلفية · معاينة الفيديو',
      badgeAr: '30 صوتًا',
      icon: <BellRing className="h-5 w-5" />,
      accent: 'gold',
      onClick: () => onNavigateTab('adhan'),
    },
    {
      id: 'quran_audio',
      titleAr: 'القرآن بصوت',
      subtitleAr: '50 شيخًا · 114 سورة MP3',
      badgeAr: '50 شيخًا',
      icon: <Headphones className="h-5 w-5" />,
      accent: 'gold',
      onClick: () => onOpenMoreSubPage('quran_audio'),
    },
    {
      id: 'hifz_test',
      titleAr: 'اختبر حفظك',
      subtitleAr: 'آية بآية وتصحيح الشيخ',
      badgeAr: 'تصحيح صوتي',
      icon: <Award className="h-5 w-5" />,
      accent: 'gold',
      onClick: onOpenQuranTest,
    },
    {
      id: 'electronic_rug',
      titleAr: 'المصلية الإلكترونية',
      subtitleAr: 'الإمام الحقيقي والخطبة',
      badgeAr: 'صوت وصورة',
      icon: <Sparkles className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('electronic_rug'),
    },
    {
      id: 'azkar',
      titleAr: 'الأذكار اليومية',
      subtitleAr: 'الصباح والمساء والنوم',
      badgeAr: `${azkarDoneToday}/${azkarTotalMorningEvening}`,
      icon: <HeartHandshake className="h-5 w-5" />,
      onClick: () => onNavigateTab('azkar'),
    },
    {
      id: 'books',
      titleAr: 'صحيح البخاري',
      subtitleAr: 'والأربعون النووية ورياض الصالحين',
      badgeAr: 'الكتب الإسلامية',
      icon: <BookOpenText className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('books'),
    },
    {
      id: 'seerah',
      titleAr: 'السيرة النبوية ﷺ',
      subtitleAr: 'من المولد إلى الوفاة صوت ونص',
      badgeAr: 'كاملة',
      icon: <ScrollText className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('seerah'),
    },
    {
      id: 'rafiqi',
      titleAr: 'رفيقي',
      subtitleAr: 'حوار صوتي و30 آية مخصصة',
      badgeAr: 'صوت الشيخ',
      icon: <Mic className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('rafiqi'),
    },
    {
      id: 'salawat',
      titleAr: 'صلِّ على النبي ﷺ',
      subtitleAr: 'مسبحة وتذكير دوري تلقائي',
      badgeAr: 'كل ساعة',
      icon: <Heart className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('salawat'),
    },
    {
      id: 'voice_test',
      titleAr: 'سجل القران بصوتي',
      subtitleAr: 'سجل قراءتك للقرآن واحفظها في مصحفي',
      badgeAr: 'مصحفي الصوتي',
      icon: <AudioLines className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('voice_test'),
    },
    {
      id: 'prayer_guide',
      titleAr: 'تعليم الوضوء والصلاة',
      subtitleAr: 'خطوات مصورة وشرح تفصيلي',
      badgeAr: 'خطوة بخطوة',
      icon: <BookOpen className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('prayer_guide'),
    },
    {
      id: 'fiqh',
      titleAr: 'الفقه + مسابقة الفقه',
      subtitleAr: 'مسائل شاملة واختبار بدرجة',
      badgeAr: 'سؤال وجواب',
      icon: <HelpCircle className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('fiqh'),
    },
    {
      id: 'qibla',
      titleAr: 'القبلة',
      subtitleAr: 'اتجاه الكعبة بالبوصلة بدقة',
      badgeAr: 'بوصلة GPS',
      icon: <Compass className="h-5 w-5" />,
      onClick: () => onNavigateTab('qibla'),
    },
    {
      id: 'tasbih',
      titleAr: 'السبحة الإلكترونية',
      subtitleAr: 'عداد تسبيح ذكي وحفظ الأذكار',
      badgeAr: 'بدون نت',
      icon: <CircleDot className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('tasbih'),
    },
    {
      id: 'dreams',
      titleAr: 'تفسير الأحلام',
      subtitleAr: 'قاموس شامل مع بحث فوري',
      badgeAr: 'تعبير الرؤى',
      icon: <MoonStar className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('dreams'),
    },
    {
      id: 'prophets',
      titleAr: 'قصص الأنبياء 25',
      subtitleAr: 'سير الأنبياء كاملة بالعبرة',
      badgeAr: '25 قصة',
      icon: <BookOpenText className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('stories', 'prophets'),
    },
    {
      id: 'quran_stories',
      titleAr: 'قصص القرآن 15',
      subtitleAr: 'الكهف وذو القرنين والفيل',
      badgeAr: '15 قصة',
      icon: <BookOpenText className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('stories', 'quran'),
    },
    {
      id: 'sahaba',
      titleAr: 'قصص الصحابة 100',
      subtitleAr: 'موسوعة الصحابة والصحابيات',
      badgeAr: '100 قصة',
      icon: <BookOpenText className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('stories', 'sahaba'),
    },
    {
      id: 'lessons',
      titleAr: 'قصص وعبر 30',
      subtitleAr: 'مواعظ مؤثرة في الصدق والأمانة',
      badgeAr: '30 قصة',
      icon: <BookOpenText className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('stories', 'lessons'),
    },
    {
      id: 'repentance',
      titleAr: 'قصص القرآن والسنة 20',
      subtitleAr: 'سعة رحمة الله والغفران والتوبة',
      badgeAr: '20 قصة',
      icon: <Sparkles className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('stories', 'repentance'),
    },
    {
      id: 'who_is_allah',
      titleAr: 'من هو الله',
      subtitleAr: 'التعريف بالله وأسمائه الحسنى',
      badgeAr: '99 اسمًا',
      icon: <Sparkles className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('who_is_allah'),
    },
    {
      id: 'scholars',
      titleAr: 'محادثة ومحاضرات 30 شيخًا',
      subtitleAr: '300 درس ومحاضرة لـ 30 شيخًا',
      badgeAr: '30 شيخًا',
      icon: <Mic className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('scholars'),
    },
    {
      id: 'duas',
      titleAr: 'الأسئلة الشائعة والأدعية',
      subtitleAr: 'أدعية قرآنية ونبوية مأثورة',
      badgeAr: 'شامل',
      icon: <HeartHandshake className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('duas'),
    },
    {
      id: 'calendar',
      titleAr: 'التقويم الهجري',
      subtitleAr: 'الميلادي والهجري والمناسبات',
      badgeAr: 'تاريخ ومحوّل',
      icon: <CalendarDays className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('calendar'),
    },
    {
      id: 'tracker',
      titleAr: 'سجل الصلوات',
      subtitleAr: 'متابعة الصلوات الخمس يوميًا',
      badgeAr: 'التزام يومي',
      icon: <CheckCircle2 className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('tracker'),
    },
    {
      id: 'permissions',
      titleAr: 'أذونات النظام والخلفية',
      subtitleAr: 'الإشعارات والبطارية والأذان',
      badgeAr: 'النظام',
      icon: <ShieldCheck className="h-5 w-5" />,
      onClick: () => onOpenMoreSubPage('permissions'),
    },
    {
      id: 'settings',
      titleAr: 'الإعدادات والحفظ المحلي',
      subtitleAr: 'النسخ الاحتياطي والقراء والمظهر',
      badgeAr: 'حفظ محلي',
      icon: <Sparkles className="h-5 w-5" />,
      onClick: () => onNavigateTab('settings'),
    },
  ];

  return (
    <div className="space-y-3">
      {/* One-Tap Real Background Adhan & Permissions Card */}
      {showPermBanner && onActivateAllPermissions && (
        <section className="space-y-2.5 rounded-3xl border-2 border-[#C9A227] bg-[#0B0802] p-3.5 text-white">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227]/60 bg-[#C9A227]/15 text-[#FCE38A]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#FCE38A]">
                  تفعيل الأذان التلقائي والعمل في الخلفية
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] leading-snug text-zinc-300">
                  <span>
                    {location.isGps ? `GPS: ${location.city}` : location.city}
                  </span>
                  <span>·</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                      notifPermGranted
                        ? 'bg-emerald-950/70 text-emerald-300'
                        : 'bg-rose-950/80 text-rose-300'
                    }`}
                  >
                    {notifPermGranted
                      ? 'الإشعارات: مفعل ✓'
                      : 'الإشعارات: غير مفعل - اضغط للتفعيل'}
                  </span>
                </p>
              </div>
            </div>
            {onDismissPermBanner && (
              <button
                type="button"
                onClick={onDismissPermBanner}
                aria-label="إخفاء"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/40 text-zinc-400 active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {notifPermStatus === 'denied' ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={async () => {
                  const opened = await openNativeOrBrowserSettings();
                  if (!opened) setShowPermGuide((v) => !v);
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-400 bg-rose-600 px-4 text-xs font-extrabold text-white active:scale-[0.98]"
              >
                <span>افتح الإعدادات واسمح بالإشعارات والموقع</span>
              </button>
              {showPermGuide && (
                <div className="space-y-1 rounded-2xl border border-rose-500/40 bg-rose-950/40 p-2.5 text-[11px] leading-relaxed text-rose-100">
                  {OPEN_SETTINGS_STEPS_AR.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void onActivateAllPermissions()}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-4 text-xs font-extrabold text-black active:scale-[0.98]"
            >
              <Check className="h-4 w-4" />
              <span>تفعيل الموقع والإشعارات والأذان بالخلفية</span>
            </button>
          )}
        </section>
      )}

      {/* Native Android Hero Card: Clock + Countdown Ring + 6 Prayers Grid */}
      <section className="rounded-3xl border-2 border-[#C9A227] bg-white p-3.5 dark:bg-[#050505]">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-[#9A7415] dark:text-[#FCE38A]">
                {hijri.weekdayAr} · {hijri.day} {hijri.monthNameAr} {hijri.year} هـ
              </p>
              <p className="truncate text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                {gregorianStr} · {location.city}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              aria-label="مشاركة التطبيق"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-2xl border border-[#C9A227] bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-3 text-xs font-extrabold text-black active:scale-95"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>مشاركة</span>
            </button>
          </div>

          {/* Clock + Quick Controls + Next Prayer Countdown Ring */}
          <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#C9A227]/45 bg-[#080602] p-3 text-white">
            <div className="min-w-0 space-y-2">
              <div className="flex items-baseline gap-1.5">
                <span
                  dir="ltr"
                  className="font-mono-num text-[26px] font-extrabold leading-none tracking-wider text-[#FCE38A]"
                >
                  {timeFormat === '12' ? clock12.time : clock24}
                </span>
                {timeFormat === '12' && (
                  <span className="text-xs font-extrabold text-[#C9A227]">
                    {clock12.periodAr}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleTimeFormat}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C9A227]/80 bg-[#C9A227]/15 px-2.5 text-[11px] font-bold text-[#FCE38A] active:scale-95"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>{timeFormat === '12' ? '12س' : '24س'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCityPickerOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C9A227]/60 px-2.5 text-[11px] font-bold text-white active:scale-95"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#C9A227]" />
                  <span>{location.city}</span>
                </button>

                <button
                  type="button"
                  onClick={onRequestGps}
                  disabled={gpsLoading}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C9A227]/60 px-2.5 text-[11px] font-bold text-[#F3D56B] active:scale-95"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>{gpsLoading ? '...' : 'GPS'}</span>
                </button>
              </div>
              {gpsError && <p className="text-[11px] text-rose-400">{gpsError}</p>}
            </div>

            <button
              type="button"
              onClick={() => onOpenMoreSubPage('tracker')}
              aria-label={`سجل الصلوات - ${nextPrayer.nextNameAr}`}
              className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full active:scale-95"
            >
              <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="rgba(201,162,39,0.22)"
                  strokeWidth="8"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#C9A227"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-bold text-[#C9A227]">
                  {nextPrayer.nextNameAr}
                </span>
                <span
                  dir="ltr"
                  className="font-mono-num text-xs font-extrabold text-white"
                >
                  {nextPrayer.remainingFormatted}
                </span>
              </div>
            </button>
          </div>

          {/* 6 Prayers Tap Grid */}
          <div className="grid grid-cols-3 gap-2">
            {schedule.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onOpenMoreSubPage('tracker')}
                className={`flex min-h-[68px] w-full min-w-0 flex-col items-center justify-center overflow-hidden rounded-2xl border px-1.5 py-2 text-center transition active:scale-95 ${
                  item.isNext
                    ? 'border-2 border-[#C9A227] bg-[#C9A227]/15'
                    : 'border-[#C9A227]/35 bg-transparent'
                }`}
              >
                {PRAYER_ICON[item.key]}
                <span className="mt-1 w-full truncate text-[11px] font-bold text-slate-900 dark:text-white">
                  {item.nameAr}
                </span>
                <span
                  dir="ltr"
                  className="font-mono-num text-xs font-extrabold text-[#9A7415] dark:text-[#F3D56B]"
                >
                  {timeFormat === '12'
                    ? formatTime12(item.time)
                    : item.formatted24}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Unified 2x2 Grid Squares for ALL Islamic App Modules */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-[#FCE38A]">
            جميع أقسام التطبيق ({gridModules.length} قسمًا)
          </h3>
          <button
            type="button"
            onClick={() => onOpenMoreSubPage('menu')}
            className="min-h-[32px] text-xs font-bold text-[#C9A227] active:opacity-75"
          >
            عرض الكل
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {gridModules.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={tile.onClick}
              className="flex min-h-[124px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-white p-3 text-right transition active:scale-[0.97] dark:bg-[#050505]"
            >
              <div className="flex w-full min-w-0 items-center justify-between gap-1.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                    tile.accent === 'gold'
                      ? 'bg-[#C9A227] text-black'
                      : 'border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]'
                  }`}
                >
                  {tile.icon}
                </span>
                <span className="font-mono-num min-w-0 flex-1 truncate text-left text-[10px] font-extrabold text-[#9A7415] dark:text-[#C9A227]">
                  {tile.badgeAr}
                </span>
              </div>
              <div className="w-full min-w-0 overflow-hidden pt-2">
                <h3 className="line-clamp-2 break-words text-[13.5px] font-extrabold leading-snug text-slate-900 dark:text-white">
                  {tile.titleAr}
                </h3>
                <p className="mt-0.5 line-clamp-2 break-words text-[10.5px] leading-snug text-slate-600 dark:text-zinc-400">
                  {tile.subtitleAr}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* City Picker Modal */}
      {cityPickerOpen && (
        <div className="fixed inset-0 z-50 flex w-full items-end justify-center bg-black/90 p-0 sm:items-center sm:p-3">
          <div className="flex max-h-[85vh] w-full flex-col rounded-3xl border-2 border-[#C9A227] bg-[#050505] text-white">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 px-4 py-3.5">
              <h3 className="text-sm font-bold text-[#F3D56B]">
                اختيار المدينة لحساب المواقيت
              </h3>
              <button
                type="button"
                onClick={() => setCityPickerOpen(false)}
                aria-label="إغلاق"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#F3D56B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
                <input
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="ابحث عن مدينة أو دولة..."
                  className="w-full rounded-xl border border-[#C9A227]/60 bg-[#0B0B0B] py-2.5 pr-10 pl-4 text-sm text-white outline-none focus:border-[#C9A227]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  onRequestGps();
                  setCityPickerOpen(false);
                }}
                className="mt-2.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#C9A227] py-2 text-xs font-bold text-black"
              >
                <Navigation className="h-4 w-4" />
                <span>تحديد موقعي الحالي (GPS)</span>
              </button>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto px-3.5 pb-4">
              {filteredCities.map((c) => (
                <button
                  key={`${c.city}-${c.country}`}
                  type="button"
                  onClick={() => {
                    onSelectLocation(c);
                    setCityPickerOpen(false);
                  }}
                  className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-[#C9A227]/25 px-3 py-2 text-right hover:border-[#C9A227] hover:bg-[#C9A227]/12"
                >
                  <div>
                    <p className="text-sm font-bold text-white">{c.city}</p>
                    <p className="text-xs text-zinc-400">{c.country}</p>
                  </div>
                  <span className="font-mono-num text-xs text-[#C9A227]">
                    {c.latitude.toFixed(2)}°, {c.longitude.toFixed(2)}°
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {shareModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="مشاركة التطبيق"
          className="fixed inset-0 z-50 flex w-full items-end justify-center bg-black/80 p-3 sm:items-center"
        >
          <div className="w-full space-y-3 rounded-3xl border-2 border-[#C9A227] bg-[#050505] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 pb-2.5">
              <div className="flex items-center gap-2">
                <Share2 className="h-5 w-5 text-[#FCE38A]" />
                <h3 className="text-base font-bold text-[#FCE38A]">
                  مشاركة البرنامج الإسلامي الذهبي
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#FCE38A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-zinc-300">
              شارك التطبيق مع أهلك وأصدقائك عبر واتساب أو فيسبوك واكسب أجر الدالّ على الخير:
            </p>

            {(() => {
              const appUrl =
                typeof window !== 'undefined' &&
                window.location.hostname !== 'localhost' &&
                window.location.hostname !== '127.0.0.1'
                  ? window.location.origin
                  : 'https://ais-pre-6b23y7rzn4nr6hdpkn6nkk-744432451530.europe-west1.run.app';
              const shareText = `البرنامج الإسلامي الذهبي — القرآن كامل بدون نت، المؤذن الإلكتروني، الأذكار، السيرة النبوية، صحيح البخاري، وصلِّ على النبي ﷺ\n${appUrl}`;
              const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
              const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(appUrl)}&quote=${encodeURIComponent(shareText)}`;

              return (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-emerald-500/60 bg-emerald-600/20 px-3 text-xs font-extrabold text-emerald-300"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>مشاركة واتساب</span>
                    </a>

                    <a
                      href={facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-blue-500/60 bg-blue-600/20 px-3 text-xs font-extrabold text-blue-300"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>مشاركة فيسبوك</span>
                    </a>
                  </div>

                  {typeof navigator !== 'undefined' &&
                    typeof navigator.share === 'function' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator
                            .share({
                              title: 'البرنامج الإسلامي الذهبي',
                              text: 'البرنامج الإسلامي الذهبي — القرآن بدون نت، المؤذن الإلكتروني، الأذكار وصلِّ على النبي ﷺ',
                              url: appUrl,
                            })
                            .catch(() => {});
                        }}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] text-xs font-extrabold text-black"
                      >
                        <Share2 className="h-4 w-4" />
                        <span>مشاركة عبر تطبيقات الهاتف</span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(appUrl);
                        setShareCopied(true);
                        window.setTimeout(() => setShareCopied(false), 2000);
                      } catch {
                        // ignore clipboard failure
                      }
                    }}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl border border-[#C9A227]/60 bg-black text-xs font-bold text-[#FCE38A]"
                  >
                    {shareCopied ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" />
                        <span className="text-emerald-300">
                          تم نسخ رابط التطبيق بنجاح
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>نسخ رابط التطبيق</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Step 1: Dynamic All-Sections Checklist Modal */}
      {offlineChecklistOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار أقسام التحميل بدون نت"
          className="fixed inset-0 z-50 flex w-full items-end justify-center bg-black/85 p-0 sm:items-center sm:p-3"
        >
          <div className="flex max-h-[85vh] w-full flex-col space-y-3 rounded-3xl border-2 border-[#C9A227] bg-[#050505] p-5 text-white shadow-[0_0_40px_rgba(201,162,39,0.3)]">
            <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/30 pb-2.5">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-[#FCE38A]" />
                <div>
                  <h3 className="text-base font-extrabold text-[#FCE38A]">
                    تحميل محتوى التطبيق
                  </h3>
                  <p className="text-[10px] font-semibold text-[#C9A227]">
                    اختر الأقسام التي تريد حفظها للعمل أوفلاين ({availableSections.length} قسمًا)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOfflineChecklistOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#FCE38A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={toggleAllSections}
              className={`flex min-h-[48px] w-full shrink-0 items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-2 text-right transition ${
                isAllSelected
                  ? 'border-[#FCE38A] bg-[#C9A227]/20 text-[#FCE38A]'
                  : 'border-[#C9A227]/55 bg-[#0A0904] text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    isAllSelected
                      ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                      : 'border-[#C9A227]/70 bg-black text-transparent'
                  }`}
                >
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
                <span className="text-sm font-extrabold">
                  كل الأقسام ({availableSections.length})
                </span>
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#FCE38A]">
                {allSectionsEstimate.totalMb} ميجا
              </span>
            </button>

            <div className="flex-1 space-y-2 overflow-y-auto pl-1">
              {availableSections.map((opt) => {
                const checked = selectedSections.includes(opt.id);
                const alreadyDownloaded = downloadedSections.includes(opt.id);
                return (
                  <div
                    key={opt.id}
                    className={`flex min-h-[54px] w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-right transition ${
                      alreadyDownloaded
                        ? 'border-emerald-500/60 bg-emerald-950/20 text-emerald-100'
                        : checked
                          ? 'border-[#FCE38A] bg-[#141004] text-[#FCE38A]'
                          : 'border-[#C9A227]/35 bg-black text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSectionOption(opt.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          checked
                            ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                            : 'border-[#C9A227]/60 bg-black text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold">
                            {opt.labelAr}
                          </p>
                          {alreadyDownloaded && (
                            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                              تم التحميل ✓
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[10px] text-zinc-400">
                          {opt.descAr}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 flex-col items-end">
                      <span className="font-mono-num text-[11px] font-bold text-[#C9A227]">
                        {opt.estimatedMb} ميجا
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {selectionWarning && (
              <p className="shrink-0 text-center text-xs font-bold text-rose-400">
                اختر قسمًا واحدًا على الأقل للمتابعة
              </p>
            )}

            <div className="grid shrink-0 grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleConfirmChecklist}
                className="min-h-[46px] rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] text-sm font-extrabold text-black"
              >
                تم ({selectedSections.length})
              </button>
              <button
                type="button"
                onClick={() => setOfflineChecklistOpen(false)}
                className="min-h-[46px] rounded-2xl border border-[#C9A227]/60 bg-black text-sm font-bold text-[#FCE38A]"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Size & Estimated Time Summary Dialog */}
      {offlineSummaryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تفاصيل حجم ووقت التحميل"
          className="fixed inset-0 z-50 flex w-full items-end justify-center bg-black/85 p-0 sm:items-center sm:p-3"
        >
          <div className="w-full space-y-3.5 rounded-3xl border-2 border-[#C9A227] bg-[#050505] p-5 text-white shadow-[0_0_40px_rgba(201,162,39,0.3)]">
            <div className="flex items-center justify-between border-b border-[#C9A227]/30 pb-2.5">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-[#FCE38A]" />
                <h3 className="text-base font-extrabold text-[#FCE38A]">
                  ملخص التحميل بدون نت
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOfflineSummaryOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#FCE38A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 rounded-2xl border border-[#C9A227]/45 bg-[#120E04] p-4 text-sm text-[#FCE38A]">
              <div className="flex items-center justify-between border-b border-[#C9A227]/25 pb-2">
                <span className="text-xs text-zinc-300">المساحة المطلوبة:</span>
                <span className="font-mono-num text-base font-extrabold text-[#FCE38A]">
                  {selectionEstimate.totalMb} ميجا تقريبًا
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-[#C9A227]/25 pb-2">
                <span className="text-xs text-zinc-300">الوقت المتوقع:</span>
                <span className="font-mono-num text-sm font-extrabold text-[#FCE38A]">
                  حوالي {selectionEstimate.estimatedMinutes} دقيقة
                </span>
              </div>
              <div className="pt-0.5 text-xs text-zinc-300">
                <p className="font-bold text-[#FCE38A]">الأقسام المختارة:</p>
                <p className="mt-1 leading-relaxed text-zinc-200">
                  {selectionEstimate.selectedOptions
                    .map((o) => o.labelAr)
                    .join(' · ')}
                </p>
                <p className="mt-2 text-[11px] text-emerald-300">
                  سيتم حفظ كل الملفات محليًا (IndexedDB و Cache Storage) لتعمل بدون إنترنت تمامًا، مع أزرار إيقاف مؤقت واستئناف وإلغاء.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleConfirmStartFullDownload}
                className="min-h-[46px] rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] text-sm font-extrabold text-black"
              >
                بدء التحميل
              </button>
              <button
                type="button"
                onClick={() => {
                  setOfflineSummaryOpen(false);
                  setOfflineChecklistOpen(true);
                }}
                className="min-h-[46px] rounded-2xl border border-[#C9A227]/60 bg-black text-sm font-bold text-[#FCE38A]"
              >
                تعديل الاختيارات
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
