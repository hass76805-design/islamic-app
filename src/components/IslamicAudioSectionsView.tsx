import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  BellRing,
  BookOpen,
  Calendar,
  Check,
  Flame,
  Moon,
  Pause,
  Play,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  ADHAN_CATALOG,
  CatalogAudioEntry,
  EID_TAKBEERAT_CATALOG,
  FAJR_TAWASIH_CATALOG,
  FRIDAY_KAHF_CATALOG,
  IFTAR_CANNON_CATALOG,
  PRE_PRAYER_ALERTS_CATALOG,
  QIYAM_CATALOG,
} from '../data/audioCatalog';
import {AppSettings, TrackablePrayer} from '../types';
import {registerExclusiveAudio} from '../utils/audioFocus';
import {resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';

interface IslamicAudioSectionsViewProps {
  settings: AppSettings;
  onUpdateSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

type AudioSectionTab =
  | 'adhan'
  | 'iftar_cannon'
  | 'eid_takbeerat'
  | 'friday_kahf'
  | 'fajr_tawasih'
  | 'pre_prayer'
  | 'qiyam';

const SECTION_TABS: Array<{
  id: AudioSectionTab;
  labelAr: string;
  icon: React.ReactNode;
}> = [
  {id: 'adhan', labelAr: 'أصوات الأذان', icon: <Volume2 className="h-4 w-4" />},
  {id: 'iftar_cannon', labelAr: 'مدفع الإفطار', icon: <Flame className="h-4 w-4" />},
  {id: 'eid_takbeerat', labelAr: 'تكبيرات العيد', icon: <Sparkles className="h-4 w-4" />},
  {id: 'friday_kahf', labelAr: 'سورة الكهف', icon: <BookOpen className="h-4 w-4" />},
  {id: 'fajr_tawasih', labelAr: 'تواشيح الفجر', icon: <Moon className="h-4 w-4" />},
  {id: 'pre_prayer', labelAr: 'تنبيهات قبل الصلاة', icon: <BellRing className="h-4 w-4" />},
  {id: 'qiyam', labelAr: 'قيام الليل', icon: <Moon className="h-4 w-4" />},
];

const PRAYER_TOGGLE_KEY = 'alzahabi_pre_prayer_toggles_v1';

const FIVE_PRAYERS_AR: Array<{key: TrackablePrayer; labelAr: string}> = [
  {key: 'fajr', labelAr: 'الفجر'},
  {key: 'dhuhr', labelAr: 'الظهر'},
  {key: 'asr', labelAr: 'العصر'},
  {key: 'maghrib', labelAr: 'المغرب'},
  {key: 'isha', labelAr: 'العشاء'},
];

function loadPerPrayerPreToggles(): Record<TrackablePrayer, boolean> {
  const defaults: Record<TrackablePrayer, boolean> = {
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(PRAYER_TOGGLE_KEY);
    if (!raw) return defaults;
    return {...defaults, ...(JSON.parse(raw) as Partial<Record<TrackablePrayer, boolean>>)};
  } catch {
    return defaults;
  }
}

export const IslamicAudioSectionsView: React.FC<
  IslamicAudioSectionsViewProps
> = ({settings, onUpdateSettings}) => {
  const [activeTab, setActiveTab] = useState<AudioSectionTab>('adhan');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playErr, setPlayErr] = useState<string | null>(null);
  const [perPrayerPreEnabled, setPerPrayerPreEnabled] = useState<
    Record<TrackablePrayer, boolean>
  >(() => loadPerPrayerPreToggles());

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const togglePlayEntry = (entry: CatalogAudioEntry) => {
    setPlayErr(null);
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;

    if (playingId === entry.id && isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    registerExclusiveAudio(audio, () => setIsPlaying(false));
    setPlayingId(entry.id);
    setIsPlaying(true);

    audio.onended = () => setIsPlaying(false);
    audio.onerror = () => {
      setIsPlaying(false);
      setPlayErr(`تعذر تشغيل الملف الصوتي (${entry.titleAr}).`);
    };

    void resolveOfflinePlayableUrl(entry.url).then((resolved) => {
      audio.src = resolved;
      audio.load();
      audio.play().catch(() => {
        setIsPlaying(false);
        setPlayErr(`تعذر تشغيل الملف الصوتي (${entry.titleAr}).`);
      });
    });
  };

  const togglePrePrayerSwitch = (prayer: TrackablePrayer) => {
    setPerPrayerPreEnabled((prev) => {
      const next = {...prev, [prayer]: !prev[prayer]};
      try {
        window.localStorage.setItem(PRAYER_TOGGLE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const isRamadan = IFTAR_CANNON_CATALOG.isRamadanNow(new Date());

  const renderEntryCard = (
    entry: CatalogAudioEntry,
    selected: boolean,
    onSelectPreferred?: () => void,
    preferredLabel?: string,
  ) => {
    const active = playingId === entry.id && isPlaying;
    return (
      <div
        key={entry.id}
        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
          selected
            ? 'border-[#C9A227] bg-[#141004]'
            : 'border-[#C9A227]/35 bg-[#070707]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {entry.portraitUrl ? (
            <img
              src={entry.portraitUrl}
              alt={entry.reciterAr}
              className="h-11 w-11 shrink-0 rounded-full border-2 border-[#C9A227] object-cover"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#C9A227]/70 bg-[#1B1505] text-xs font-extrabold text-[#FCE38A]">
              {entry.reciterAr.replace(/الشيخ|د\./g, '').trim().slice(0, 2) || 'ص'}
            </div>
          )}

          <div className="min-w-0">
            <h4 className="truncate text-sm font-extrabold text-white">
              {entry.titleAr}
            </h4>
            <p className="truncate text-[11px] font-bold text-[#C9A227]">
              {entry.reciterAr}
            </p>
            <p className="truncate text-[10px] text-zinc-400">
              {entry.subtitleAr}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onSelectPreferred && (
            <button
              type="button"
              onClick={onSelectPreferred}
              className={`min-h-[36px] rounded-xl border px-2.5 text-[11px] font-extrabold active:scale-95 ${
                selected
                  ? 'border-[#C9A227] bg-[#C9A227] text-black'
                  : 'border-[#C9A227]/50 bg-black text-[#FCE38A]'
              }`}
            >
              {selected ? (
                <span className="inline-flex items-center gap-1">
                  <Check className="h-3.5 w-3.5" />
                  <span>{preferredLabel || 'مختار'}</span>
                </span>
              ) : (
                'اختيار'
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => togglePlayEntry(entry)}
            aria-label={active ? 'إيقاف' : 'تشغيل'}
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition active:scale-95 ${
              active
                ? 'bg-[#C9A227] text-black'
                : 'border border-[#C9A227] bg-black text-[#FCE38A]'
            }`}
          >
            {active ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div dir="rtl" className="space-y-3 text-white">
      <div className="rounded-3xl border-2 border-[#C9A227] bg-[#060606] p-4">
        <h3 className="text-base font-extrabold text-[#FCE38A]">
          الأقسام الصوتية الإسلامية (أوفلاين موثقة)
        </h3>
        <p className="mt-1 text-[11px] text-zinc-400">
          جميع المقاطع المعروضة هنا ملفات صوتية حقيقية محفوظة داخل التطبيق وتعمل بدون إنترنت.
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {SECTION_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition active:scale-95 ${
                activeTab === tab.id
                  ? 'border-[#C9A227] bg-[#C9A227] text-black'
                  : 'border-[#C9A227]/40 bg-black text-[#FCE38A]'
              }`}
            >
              {tab.icon}
              <span>{tab.labelAr}</span>
            </button>
          ))}
        </div>
      </div>

      {playErr && (
        <div className="rounded-2xl border border-rose-500/50 bg-rose-950/35 px-4 py-2.5 text-xs font-bold text-rose-200">
          {playErr}
        </div>
      )}

      {activeTab === 'adhan' && (
        <div className="space-y-2.5">
          {ADHAN_CATALOG.map((entry) =>
            renderEntryCard(
              entry,
              settings.preferredAdhan === entry.id,
              () =>
                onUpdateSettings((s) => ({
                  ...s,
                  preferredAdhan: entry.id,
                })),
              'المؤذن الافتراضي',
            ),
          )}
        </div>
      )}

      {activeTab === 'iftar_cannon' && (
        <div className="space-y-3 rounded-3xl border border-[#C9A227]/60 bg-[#070707] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#C9A227]" />
              <h4 className="text-sm font-extrabold text-[#FCE38A]">
                حالة شهر رمضان المبارك
              </h4>
            </div>
            <span
              className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold ${
                isRamadan
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {isRamadan ? 'نحن في رمضان 🌙' : 'خارج شهر رمضان'}
            </span>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/45 bg-amber-950/25 p-3.5 text-xs leading-relaxed text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-extrabold">تنبيه مدفع الإفطار غير مرفق أوفلاين حالياً</p>
              <p className="mt-1 text-[11px] text-amber-100/90">
                {IFTAR_CANNON_CATALOG.missingNoteAr}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#C9A227]/30 bg-black/60 px-3.5 py-2.5">
            <span className="text-xs font-bold text-zinc-200">
              تفعيل تنبيه مدفع الإفطار في رمضان عند التوفر
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings((s) => ({
                  ...s,
                  ramadanCannonEnabled: !s.ramadanCannonEnabled,
                }))
              }
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                settings.ramadanCannonEnabled
                  ? 'bg-[#C9A227] text-black'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-300'
              }`}
            >
              {settings.ramadanCannonEnabled ? 'مفعل ✓' : 'معطل'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'eid_takbeerat' && (
        <div className="space-y-2.5">
          {EID_TAKBEERAT_CATALOG.map((entry) =>
            renderEntryCard(
              entry,
              settings.preferredEidTakbeer === entry.id,
              () =>
                onUpdateSettings((s) => ({
                  ...s,
                  preferredEidTakbeer: entry.id,
                  eidTakbeeratEnabled: true,
                })),
              'التكبير المفضل',
            ),
          )}
        </div>
      )}

      {activeTab === 'friday_kahf' && (
        <div className="space-y-2.5">
          {FRIDAY_KAHF_CATALOG.map((entry) =>
            renderEntryCard(
              entry,
              settings.preferredFridayKahf === entry.id,
              () =>
                onUpdateSettings((s) => ({
                  ...s,
                  preferredFridayKahf: entry.id,
                  fridayKahfReminder: true,
                })),
              'المختار للجمعة',
            ),
          )}
        </div>
      )}

      {activeTab === 'fajr_tawasih' && (
        <div className="space-y-2.5">
          {FAJR_TAWASIH_CATALOG.map((entry) =>
            renderEntryCard(
              entry,
              settings.preferredTawasih === entry.id,
              () =>
                onUpdateSettings((s) => ({
                  ...s,
                  preferredTawasih: entry.id,
                  fajrTawasihEnabled: true,
                })),
              'التواشيح المختارة',
            ),
          )}
        </div>
      )}

      {activeTab === 'pre_prayer' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#C9A227]/45 bg-[#080703] p-3.5">
            <p className="mb-2 text-xs font-extrabold text-[#FCE38A]">
              تفعيل التنبيه المسبق لكل صلاة:
            </p>
            <div className="flex flex-wrap gap-2">
              {FIVE_PRAYERS_AR.map((p) => {
                const enabled = perPrayerPreEnabled[p.key];
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => togglePrePrayerSwitch(p.key)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold active:scale-95 ${
                      enabled
                        ? 'border-[#C9A227] bg-[#C9A227] text-black'
                        : 'border-zinc-700 bg-black text-zinc-400'
                    }`}
                  >
                    {p.labelAr} {enabled ? '✓' : '✕'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            {PRE_PRAYER_ALERTS_CATALOG.map((entry) =>
              renderEntryCard(
                entry,
                settings.preferredPreAdhanSound === entry.id,
                () =>
                  onUpdateSettings((s) => ({
                    ...s,
                    preferredPreAdhanSound: entry.id,
                    preAdhanEnabled: true,
                  })),
                'صوت التنبيه المسبق',
              ),
            )}
          </div>
        </div>
      )}

      {activeTab === 'qiyam' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/20 p-3 text-xs leading-relaxed text-amber-200">
            {QIYAM_CATALOG.missingAudioNoteAr}
          </div>
          {QIYAM_CATALOG.entries.map((entry) =>
            renderEntryCard(
              entry,
              settings.preferredQiyamSound === entry.id || true,
              () =>
                onUpdateSettings((s) => ({
                  ...s,
                  preferredQiyamSound: entry.id,
                  qiyamEnabled: true,
                })),
              'صوت قيام الليل',
            ),
          )}
        </div>
      )}
    </div>
  );
};
