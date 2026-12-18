import React, {useEffect, useState} from 'react';
import {
  ArrowRight,
  AudioLines,
  BellRing,
  BookMarked,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleDot,
  Download,
  HardDrive,
  Heart,
  HelpCircle,
  MapPin,
  Mic,
  Moon,
  MoonStar,
  Navigation,
  Radio,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import {AppSectionIconKey, getMoreMenuSections} from '../data/appSections';
import {
  exportAllLocalStorageBackup,
  getRuntimePlatformLabelAr,
  importAllLocalStorageBackup,
} from '../utils/nativeBridge';
import {RECITERS_50} from '../data/reciters';
import {
  AppSettings,
  DailyPrayerLog,
  MoreSubPageId,
  PrayerTrackStatus,
  ReciterId,
  StoryCategoryId,
  TrackablePrayer,
  UserLocation,
} from '../types';
import {
  AppPermissionKey,
  OPEN_SETTINGS_STEPS_AR,
  openNativeBootAutostartSettings,
  openNativeOrBrowserSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestPermissionByKey,
  subscribePermissionChanges,
} from '../utils/permissions';
import {CALCULATION_METHODS} from '../utils/prayerTimes';
import {AdhanMuezzinView} from './AdhanMuezzinView';
import {BooksView} from './BooksView';
import {DreamsView} from './DreamsView';
import {DuasView} from './DuasView';
import {FiqhView} from './FiqhView';
import {HijriCalendarView} from './HijriCalendarView';
import {OfflineDownloadsView} from './OfflineDownloadsView';
import {PrayerEducationView} from './PrayerEducationView';
import {PrayerTrackerView} from './PrayerTrackerView';
import {PWAInstallButton} from './PWAInstallButton';
import {RafiqiView} from './RafiqiView';
import {SalawatView} from './SalawatView';
import {ScholarsView} from './ScholarsView';
import {SeerahView} from './SeerahView';
import {StoriesView} from './StoriesView';
import {TasbihView} from './TasbihView';
import {VoiceTestView} from './VoiceTestView';
import {WhoIsAllahView} from './WhoIsAllahView';
import {PermissionsView} from './PermissionsView';
import {ElectronicRugView} from './ElectronicRugView';
import {QuranAudioView} from './QuranAudioView';
import {IslamicAudioSectionsView} from './IslamicAudioSectionsView';
import {AppVersionInfo, UpdateDownloadProgress} from '../services/appUpdater';

interface MoreViewProps {
  subPage: MoreSubPageId;
  onSelectSubPage: (sub: MoreSubPageId) => void;
  onBack: () => void;
  storyCategory?: StoryCategoryId;
  now: Date;
  location: UserLocation;
  onSelectLocation: (loc: UserLocation) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  settings: AppSettings;
  onUpdateSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  prayerLog: DailyPrayerLog;
  onSetPrayerStatus: (
    dateKey: string,
    prayer: TrackablePrayer,
    status: PrayerTrackStatus,
  ) => void;
  onActivateAdhanEngine?: () => Promise<void> | void;
  appVersionInfo?: AppVersionInfo;
  updateCheckLoading?: boolean;
  manualUpdateNotice?: string | null;
  updateDownloadProgress?: UpdateDownloadProgress | null;
  hasAvailableUpdate?: boolean;
  onCheckForUpdate?: () => void;
  onOpenUpdateDialog?: () => void;
  onSaveUpdateFeedUrl?: (url: string) => Promise<void> | void;
  onReRequestPermissions?: () => void;
}

function renderSectionIcon(iconKey: AppSectionIconKey): React.ReactNode {
  switch (iconKey) {
    case 'bell_ring':
      return <BellRing className="h-5 w-5" />;
    case 'book_open_text':
      return <BookOpenText className="h-5 w-5" />;
    case 'mic':
      return <Mic className="h-5 w-5" />;
    case 'heart':
      return <Heart className="h-5 w-5" />;
    case 'scroll_text':
      return <ScrollText className="h-5 w-5" />;
    case 'audio_lines':
      return <AudioLines className="h-5 w-5" />;
    case 'book_open':
      return <BookOpen className="h-5 w-5" />;
    case 'help_circle':
      return <HelpCircle className="h-5 w-5" />;
    case 'moon_star':
      return <MoonStar className="h-5 w-5" />;
    case 'sparkles':
      return <Sparkles className="h-5 w-5" />;
    case 'radio':
      return <Radio className="h-5 w-5" />;
    case 'book_marked':
      return <BookMarked className="h-5 w-5" />;
    case 'circle_dot':
      return <CircleDot className="h-5 w-5" />;
    case 'calendar_days':
      return <CalendarDays className="h-5 w-5" />;
    case 'check_circle_2':
      return <CheckCircle2 className="h-5 w-5" />;
    case 'download':
      return <Download className="h-5 w-5" />;
    default:
      return <Sparkles className="h-5 w-5" />;
  }
}

const SUB_ITEMS: Array<{
  id: Exclude<MoreSubPageId, 'menu'>;
  titleAr: string;
  descAr: string;
  icon: React.ReactNode;
}> = [
  ...getMoreMenuSections().map((sec) => ({
    id: sec.id as Exclude<MoreSubPageId, 'menu'>,
    titleAr: sec.labelAr,
    descAr: sec.moreDescAr || sec.descAr,
    icon: renderSectionIcon(sec.iconKey),
  })),
  {
    id: 'permissions',
    titleAr: 'فعّل الأذان صح (أذونات النظام)',
    descAr: 'الإشعارات، المنبه الدقيق، شاشة القفل، البطارية، الخلفية، حالة المكالمات، والموقع',
    icon: <ShieldCheck className="h-5 w-5" />,
  },
  {
    id: 'settings',
    titleAr: 'الإعدادات والحفظ المحلي',
    descAr: 'الحفظ التلقائي على الجهاز، النسخ الاحتياطي، القراء الخمسون، والمظهر',
    icon: <Settings className="h-5 w-5" />,
  },
];

export const MoreView: React.FC<MoreViewProps> = ({
  subPage,
  onSelectSubPage,
  onBack,
  storyCategory,
  now,
  location,
  onSelectLocation,
  onRequestGps,
  gpsLoading,
  settings,
  onUpdateSettings,
  prayerLog,
  onSetPrayerStatus,
  onActivateAdhanEngine,
  appVersionInfo,
  updateCheckLoading,
  manualUpdateNotice,
  updateDownloadProgress,
  hasAvailableUpdate,
  onCheckForUpdate,
  onOpenUpdateDialog,
  onSaveUpdateFeedUrl,
  onReRequestPermissions,
}) => {
  const [permSnap, setPermSnap] = useState<RealPermissionSnapshot | null>(null);
  const [showPermSteps, setShowPermSteps] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [showCustomUpdateUrl, setShowCustomUpdateUrl] = useState(false);
  const [customUpdateUrlInput, setCustomUpdateUrlInput] = useState(
    appVersionInfo?.defaultUpdateUrl || '',
  );

  useEffect(() => {
    if (appVersionInfo?.defaultUpdateUrl) {
      setCustomUpdateUrlInput(appVersionInfo.defaultUpdateUrl);
    }
  }, [appVersionInfo?.defaultUpdateUrl]);

  useEffect(() => {
    let active = true;
    const loadSnap = async () => {
      const next = await readRealPermissionsSnapshot();
      if (active) setPermSnap(next);
    };
    void loadSnap();
    const unsub = subscribePermissionChanges(() => {
      void loadSnap();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  if (subPage === 'electronic_rug') {
    return (
      <ElectronicRugView
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onBack={onBack}
      />
    );
  }

  if (subPage !== 'menu') {
    const activeItem = SUB_ITEMS.find((i) => i.id === subPage);
    const forceBlackGold =
      subPage === 'prayer_guide' ||
      subPage === 'books' ||
      subPage === 'rafiqi' ||
      subPage === 'salawat' ||
      subPage === 'seerah' ||
      subPage === 'voice_test' ||
      subPage === 'permissions';
    return (
      <div className="space-y-3">
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border-2 border-[#C9A227] px-3 py-2 ${
            forceBlackGold
              ? 'bg-[#050505] text-white'
              : 'bg-white dark:bg-[#050505]'
          }`}
        >
          <button
            type="button"
            onClick={() =>
              subPage === 'settings' ? onSelectSubPage('menu') : onBack()
            }
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#C9A227] px-3 text-xs font-bold active:scale-95 ${
              forceBlackGold
                ? 'bg-black text-[#F3D56B]'
                : 'text-[#9A7415] dark:text-[#F3D56B]'
            }`}
          >
            {subPage === 'settings' ? (
              <>
                <Sparkles className="h-4 w-4" />
                <span>كل الأقسام</span>
              </>
            ) : (
              <>
                <ArrowRight className="h-4 w-4" />
                <span>العودة</span>
              </>
            )}
          </button>
          <h2
            className={`truncate text-sm font-extrabold ${
              forceBlackGold
                ? 'text-[#F3D56B]'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {activeItem?.titleAr}
          </h2>
        </div>

        {subPage === 'adhan' && (
          <AdhanMuezzinView
            now={now}
            location={location}
            onSelectLocation={onSelectLocation}
            onRequestGps={onRequestGps}
            gpsLoading={gpsLoading}
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onActivateAdhanEngine={onActivateAdhanEngine}
          />
        )}
        {subPage === 'quran_audio' && (
          <QuranAudioView preferredReciter={settings.preferredReciter} />
        )}
        {subPage === 'audio_sections' && (
          <IslamicAudioSectionsView
            settings={settings}
            onUpdateSettings={onUpdateSettings}
          />
        )}
        {subPage === 'books' && <BooksView />}
        {subPage === 'rafiqi' && (
          <RafiqiView preferredReciter={settings.preferredReciter} />
        )}
        {subPage === 'salawat' && (
          <SalawatView
            settings={settings}
            onUpdateSettings={onUpdateSettings}
          />
        )}
        {subPage === 'seerah' && <SeerahView />}
        {subPage === 'voice_test' && (
          <VoiceTestView preferredReciter={settings.preferredReciter} />
        )}
        {subPage === 'prayer_guide' && <PrayerEducationView />}
        {subPage === 'fiqh' && <FiqhView />}
        {subPage === 'dreams' && <DreamsView />}
        {subPage === 'stories' && <StoriesView initialCategory={storyCategory} />}
        {subPage === 'who_is_allah' && <WhoIsAllahView />}
        {subPage === 'scholars' && <ScholarsView />}
        {subPage === 'duas' && <DuasView />}
        {subPage === 'tasbih' && <TasbihView />}
        {subPage === 'calendar' && <HijriCalendarView />}
        {subPage === 'tracker' && (
          <PrayerTrackerView log={prayerLog} onSetStatus={onSetPrayerStatus} />
        )}
        {subPage === 'downloads' && <OfflineDownloadsView />}
        {subPage === 'permissions' && (
          <PermissionsView
            onBack={() => onSelectSubPage('settings')}
            onRequestGps={onRequestGps}
            onSaveLocation={onSelectLocation}
            onActivateAdhanEngine={onActivateAdhanEngine}
          />
        )}
        {subPage === 'settings' && (
          <div className="space-y-3">
            {/* Compact System Permissions & Auto-Start Card */}
            <div className="space-y-2 rounded-3xl border-2 border-[#C9A227] bg-white p-3.5 dark:bg-[#050505]">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-[#FCE38A]">
                أذونات الأذان والتشغيل التلقائي
              </h3>

              {permSnap && (
                <div className="space-y-1.5 text-xs font-bold">
                  {(
                    [
                      'notifications',
                      'location',
                      'exactAlarm',
                      'fullScreenIntent',
                      'overlay',
                      'battery',
                      'backgroundActivity',
                      'phoneState',
                    ] as AppPermissionKey[]
                  ).map((key) => {
                    const st = permSnap[key];
                    const isGranted = Boolean(st?.granted);
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/30 bg-black/75 px-3 py-1.5 text-right"
                      >
                        <span className="truncate text-xs font-bold text-white">
                          {st?.nameAr || key}{' '}
                          {isGranted ? '· تم السماح ✅' : '❌'}
                        </span>
                        {!isGranted && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (key === 'location') {
                                onRequestGps();
                              }
                              const res = await requestPermissionByKey(key);
                              if (
                                res === 'granted' &&
                                key === 'notifications' &&
                                onActivateAdhanEngine
                              ) {
                                await onActivateAdhanEngine();
                              }
                              if (res === 'denied') {
                                setShowPermSteps(true);
                              }
                              setPermSnap(await readRealPermissionsSnapshot());
                            }}
                            className="min-h-[30px] shrink-0 rounded-lg bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95"
                          >
                            فعّل
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onReRequestPermissions?.()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#C9A227] bg-black px-4 text-xs font-extrabold text-[#FCE38A] active:scale-[0.98]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>إعادة طلب الأذونات</span>
                </button>

                <button
                  type="button"
                  onClick={() => void openNativeBootAutostartSettings()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C9A227] px-4 text-xs font-extrabold text-black active:scale-[0.98]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>فعّل التشغيل التلقائي</span>
                </button>
              </div>

              {permSnap &&
                Object.values(permSnap).some((v) => v.status === 'denied') && (
                  <button
                    type="button"
                    onClick={async () => {
                      const opened = await openNativeOrBrowserSettings();
                      if (!opened) setShowPermSteps((v) => !v);
                    }}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-500/70 bg-rose-950/30 px-3 text-xs font-extrabold text-rose-500 dark:text-rose-300"
                  >
                    <Settings className="h-4 w-4" />
                    <span>افتح إعدادات التطبيق</span>
                  </button>
                )}

              {showPermSteps && (
                <div className="space-y-1.5 rounded-2xl border border-rose-500/40 bg-rose-950/20 p-3 text-[11px] leading-relaxed text-slate-700 dark:text-zinc-200">
                  {OPEN_SETTINGS_STEPS_AR.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              )}
            </div>

            {/* App Auto-Updater Card */}
            <div className="space-y-2.5 rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
                    <RefreshCw
                      className={`h-5 w-5 ${updateCheckLoading ? 'animate-spin' : ''}`}
                    />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      التحديث التلقائي للتطبيق
                    </h3>
                    <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                      الإصدار الحالي: v{appVersionInfo?.versionName || '1.3'} (كود{' '}
                      {appVersionInfo?.versionCode ?? 4}) ·{' '}
                      {appVersionInfo?.packageName || 'com.alzahabi.adhan.app'}
                    </p>
                  </div>
                </div>
              </div>

              {updateDownloadProgress &&
                (updateDownloadProgress.status === 'running' ||
                  updateDownloadProgress.status === 'pending' ||
                  updateDownloadProgress.status === 'paused') && (
                  <div className="space-y-1 rounded-2xl border border-[#C9A227]/50 bg-[#0A0904] p-2.5 text-[11px] font-bold text-[#FCE38A]">
                    <div className="flex items-center justify-between">
                      <span>
                        {updateDownloadProgress.status === 'paused'
                          ? 'في انتظار الإنترنت للاستكمال...'
                          : 'جاري تحميل التحديث في الخلفية...'}
                      </span>
                      <span className="tabular-nums">
                        {updateDownloadProgress.progress}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-[#C9A227] transition-all"
                        style={{width: `${updateDownloadProgress.progress}%`}}
                      />
                    </div>
                  </div>
                )}

              {manualUpdateNotice && (
                <p className="rounded-2xl border border-[#C9A227]/40 bg-[#0A0904] px-3 py-2 text-[11px] font-bold text-[#FCE38A]">
                  {manualUpdateNotice}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={Boolean(updateCheckLoading)}
                  onClick={() => onCheckForUpdate?.()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#C9A227] px-4 text-xs font-extrabold text-black active:scale-95 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${updateCheckLoading ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {updateCheckLoading
                      ? 'جاري التحقق...'
                      : 'التحقق من وجود تحديث'}
                  </span>
                </button>

                {hasAvailableUpdate && onOpenUpdateDialog && (
                  <button
                    type="button"
                    onClick={onOpenUpdateDialog}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-[#C9A227] bg-black px-3.5 text-xs font-extrabold text-[#FCE38A] active:scale-95"
                  >
                    <Download className="h-4 w-4" />
                    <span>عرض التحديث</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowCustomUpdateUrl((v) => !v)}
                className="text-[11px] font-bold text-[#9A7415] underline dark:text-[#C9A227]"
              >
                {showCustomUpdateUrl
                  ? 'إخفاء رابط update.json'
                  : 'تعديل رابط update.json (اختياري)'}
              </button>

              {showCustomUpdateUrl && (
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    dir="ltr"
                    value={customUpdateUrlInput}
                    onChange={(e) => setCustomUpdateUrlInput(e.target.value)}
                    placeholder="https://raw.githubusercontent.com/.../main/update.json"
                    className="min-h-[40px] flex-1 rounded-xl border border-[#C9A227]/50 bg-slate-50 px-3 text-[11px] text-slate-900 outline-none dark:bg-[#0B0B0B] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveUpdateFeedUrl?.(customUpdateUrlInput)
                    }
                    className="min-h-[40px] shrink-0 rounded-xl bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95"
                  >
                    حفظ
                  </button>
                </div>
              )}
            </div>

            {/* Saved Location & Explicit Manual Update Button */}
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
                    <MapPin className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      الموقع الجغرافي لمواقيت الصلاة
                    </h3>
                    <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                      {gpsLoading
                        ? 'جاري تحديد الموقع عبر GPS...'
                        : `${location.city}، ${location.country} (${location.isGps ? 'GPS تلقائي' : 'محفوظ'})`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={() => onRequestGps()}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#C9A227] px-3.5 text-xs font-extrabold text-black active:scale-95 disabled:opacity-60"
                >
                  <Navigation className="h-4 w-4" />
                  <span>تحديث الموقع</span>
                </button>
              </div>
            </div>

            {/* Pure Local Storage & Auto-Resume Persistence Card (No Account / No Cloud) */}
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
                  <HardDrive className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    الحفظ المحلي التلقائي على الجهاز (بدون حساب)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {getRuntimePlatformLabelAr()} · محفوظ في ذاكرة الجهاز الدائمة
                  </p>
                </div>
              </div>

              <p className="mt-2.5 rounded-2xl border border-[#C9A227]/45 bg-[#0A0904] px-3 py-2 text-[11px] font-semibold leading-relaxed text-[#FCE38A]">
                يتذكر التطبيق تلقائيًا آخر صفحة في القرآن، القصص، السيرة النبوية، الفقه، وصحيح البخاري والكتب ويفتح عليها مباشرة دون تسجيل دخول. (الأذكار تبدأ دائمًا من جديد).
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const json = exportAllLocalStorageBackup();
                      const blob = new Blob([json], {
                        type: 'application/json;charset=utf-8',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `islamic-golden-backup-${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                      setBackupNotice('تم تصدير النسخة الاحتياطية المحلية بنجاح ✓');
                    } catch {
                      setBackupNotice('تعذر تصدير النسخة الاحتياطية');
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95"
                >
                  <Download className="h-4 w-4" />
                  <span>حفظ نسخة محلية</span>
                </button>

                <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#C9A227] px-3 text-xs font-extrabold text-[#9A7415] dark:text-[#FCE38A] active:scale-95">
                  <Upload className="h-4 w-4" />
                  <span>استعادة نسخة</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const text = await file.text();
                        const count = importAllLocalStorageBackup(text);
                        setBackupNotice(
                          `تمت استعادة ${count} سجلًا بنجاح — أعد فتح القسم للمتابعة`,
                        );
                      } catch {
                        setBackupNotice('ملف النسخة الاحتياطية غير صالح');
                      }
                    }}
                  />
                </label>
              </div>

              {backupNotice && (
                <p className="mt-2 text-xs font-bold text-emerald-500">
                  {backupNotice}
                </p>
              )}
            </div>

            {/* 50 Reciters Selector */}
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  القراء الخمسون الكاملون للقرآن (50 شيخًا)
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  القارئ المفضل للتلاوة والمصحف والتصحيح ورفيقي
                </p>
              </div>

              <div className="mt-3 grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pl-1">
                {RECITERS_50.map((r) => {
                  const isPref = settings.preferredReciter === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings((s) => ({
                          ...s,
                          preferredReciter: r.id as ReciterId,
                        }))
                      }
                      className={`flex min-h-[48px] items-center justify-between rounded-2xl border-2 px-3.5 py-2 text-right transition active:scale-[0.99] ${
                        isPref
                          ? 'border-[#C9A227] bg-[#C9A227]/15 text-slate-900 dark:text-white'
                          : 'border-[#C9A227]/40 bg-slate-50/70 dark:bg-[#0B0B0B] dark:text-white'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold">{r.nameAr}</p>
                        <p className="text-[11px] text-[#9A7415] dark:text-[#C9A227]">
                          {r.styleAr}
                        </p>
                      </div>
                      {isPref && <Check className="h-5 w-5 text-[#C9A227]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 30 Reciters Selector */}

            {/* Background Theme */}
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                المظهر الليلي والنهاري
              </h3>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((s) => ({...s, darkMode: !s.darkMode}))
                }
                className="mt-2.5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C9A227] px-4 text-xs font-extrabold text-black active:scale-[0.98]"
              >
                {settings.darkMode ? (
                  <>
                    <Sun className="h-4 w-4" />
                    <span>تغيير إلى الخلفية البيضاء</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4" />
                    <span>تغيير إلى الخلفية السوداء الذهبية</span>
                  </>
                )}
              </button>
            </div>

            {/* Prayer Calculation */}
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                طريقة حساب مواقيت الصلاة
              </h3>
              <div className="mt-2.5 space-y-2.5">
                <select
                  aria-label="طريقة الحساب الفلكية"
                  value={settings.calculationMethod}
                  onChange={(e) =>
                    onUpdateSettings((s) => ({
                      ...s,
                      calculationMethod:
                        e.target.value as AppSettings['calculationMethod'],
                    }))
                  }
                  className="min-h-[46px] w-full rounded-2xl border border-[#C9A227]/60 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 outline-none dark:bg-[#0B0B0B] dark:text-white"
                >
                  {CALCULATION_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.labelAr}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings((s) => ({...s, madhab: 'Shafi'}))
                    }
                    className={`min-h-[44px] rounded-2xl border py-2 text-xs font-bold active:scale-95 ${
                      settings.madhab === 'Shafi'
                        ? 'border-[#C9A227] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/40 text-slate-700 dark:text-white'
                    }`}
                  >
                    الجمهور (الشافعي)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings((s) => ({...s, madhab: 'Hanafi'}))
                    }
                    className={`min-h-[44px] rounded-2xl border py-2 text-xs font-bold active:scale-95 ${
                      settings.madhab === 'Hanafi'
                        ? 'border-[#C9A227] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/40 text-slate-700 dark:text-white'
                    }`}
                  >
                    المذهب الحنفي
                  </button>
                </div>
              </div>
            </div>

            {/* App Installation */}
            <div className="space-y-2.5 rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                تثبيت التطبيق والعمل بدون إنترنت
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                يمكنك اختيار الأقسام التي تريد حفظها للعمل أوفلاين من زر «تحميل محتوى التطبيق» في الصفحة الرئيسية.
              </p>
              <PWAInstallButton />
            </div>

            {/* Quick Open All Islamic Sections */}
            <button
              type="button"
              onClick={() => onSelectSubPage('menu')}
              className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-3xl border-2 border-[#C9A227] bg-[#0B0903] px-4 py-3 text-right text-[#FCE38A] active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-[#C9A227]" />
                <span className="text-sm font-extrabold">
                  فتح جميع الأقسام الإسلامية ({SUB_ITEMS.length - 1} قسمًا)
                </span>
              </div>
              <ChevronLeft className="h-4 w-4 shrink-0 text-[#C9A227]" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            الأقسام الإسلامية الشاملة
          </h2>
          <p className="mt-0.5 text-[11px] text-[#9A7415] dark:text-[#C9A227]">
            الكتب · التعليم · الفقه · القصص · الإعدادات
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectSubPage('settings')}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95"
        >
          <Settings className="h-4 w-4" />
          <span>الإعدادات</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {SUB_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectSubPage(item.id)}
            className="flex min-h-[124px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-white p-3 text-right transition active:scale-[0.97] dark:bg-[#050505]"
          >
            <div className="flex w-full min-w-0 items-center justify-between gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
                {item.icon}
              </div>
              <ChevronLeft className="h-4 w-4 shrink-0 text-[#C9A227]" />
            </div>
            <div className="w-full min-w-0 overflow-hidden pt-2">
              <h3 className="line-clamp-2 break-words text-[13.5px] font-extrabold leading-snug text-slate-900 dark:text-white">
                {item.titleAr}
              </h3>
              <p className="mt-0.5 line-clamp-2 break-words text-[10.5px] leading-snug text-slate-500 dark:text-zinc-400">
                {item.descAr}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
