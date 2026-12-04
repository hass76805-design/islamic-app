import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BookOpenText,
  Check,
  ChevronLeft,
  Copy,
  Download,
  Loader2,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import {
  getProphetNarrations,
  StorySheikhId,
} from '../data/prophetNarrations';
import {ISLAMIC_STORIES} from '../data/storiesData';
import {useLocalStorage} from '../hooks/useLocalStorage';
import {useSectionScrollResume} from '../hooks/useSectionResume';
import {StoryCategoryId, StoryEntry} from '../types';
import {useHardwareBack} from '../utils/backNavigation';
import {
  cacheAudioUrl,
  isAudioCached,
  resolveOfflinePlayableUrl,
} from '../utils/offlineAudioCache';

interface StoriesViewProps {
  initialCategory?: StoryCategoryId;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function stripProphetPrefix(title: string): string {
  return title.replace(/^\d+\.\s*/, '');
}

export const StoriesView: React.FC<StoriesViewProps> = ({
  initialCategory,
}) => {
  const [savedCat, setSavedCat] = useLocalStorage<StoryCategoryId>(
    'alzahabi_stories_cat_v1',
    'prophets',
  );
  const [activeCat, setActiveCat] = useState<StoryCategoryId>(
    initialCategory || savedCat || 'prophets',
  );
  const [search, setSearch] = useState('');
  const [openedProphetId, setOpenedProphetId] = useState<string | null>(null);
  const [expandedOtherId, setExpandedOtherId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fontSize, setFontSize] = useLocalStorage<number>(
    'alzahabi_story_font_size_v1',
    18,
  );

  // Storyteller Sheikh Audio State (for Prophets narration — real storytellers)
  const [preferredSheikhId, setPreferredSheikhId] =
    useLocalStorage<StorySheikhId>(
      'alzahabi_prophet_narrator_sheikh_v2',
      'alawadi',
    );
  const [activeEpisodeIndex, setActiveEpisodeIndex] = useState(0);
  const [playingProphetId, setPlayingProphetId] = useState<string | null>(null);
  const [playingSheikhId, setPlayingSheikhId] =
    useState<StorySheikhId | null>(null);
  const [playingEpIndex, setPlayingEpIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [isCachingEp, setIsCachingEp] = useState(false);
  const [isEpCached, setIsEpCached] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionRef = useRef(0);
  const storyBodyRef = useRef<HTMLDivElement | null>(null);

  useSectionScrollResume(`alzahabi_stories_scroll_${activeCat}_v1`);

  useEffect(() => {
    if (initialCategory) {
      setActiveCat(initialCategory);
      setSavedCat(initialCategory);
      setOpenedProphetId(null);
    }
  }, [initialCategory, setSavedCat]);

  const stopNarration = useCallback(() => {
    sessionRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setPlayingProphetId(null);
    setPlayingSheikhId(null);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      audioRef.current?.pause();
    };
  }, []);

  useHardwareBack(Boolean(openedProphetId), () => {
    setOpenedProphetId(null);
  });

  const prophetStories = useMemo(
    () => ISLAMIC_STORIES.filter((s) => s.category === 'prophets'),
    [],
  );

  const openedProphetIndex = useMemo(() => {
    if (!openedProphetId) return -1;
    return prophetStories.findIndex((p) => p.id === openedProphetId);
  }, [openedProphetId, prophetStories]);

  const openedProphet: StoryEntry | null = useMemo(() => {
    if (openedProphetIndex < 0) return null;
    return prophetStories[openedProphetIndex] || null;
  }, [openedProphetIndex, prophetStories]);

  const availableNarrations = useMemo(() => {
    if (!openedProphet) return [];
    return getProphetNarrations(openedProphet.id);
  }, [openedProphet]);

  const activeNarrationGroup = useMemo(() => {
    if (availableNarrations.length === 0) return null;
    return (
      availableNarrations.find((g) => g.sheikh.id === preferredSheikhId) ||
      availableNarrations[0]
    );
  }, [availableNarrations, preferredSheikhId]);

  const activeEpisode = useMemo(() => {
    if (!activeNarrationGroup) return null;
    return (
      activeNarrationGroup.episodes[activeEpisodeIndex] ||
      activeNarrationGroup.episodes[0] ||
      null
    );
  }, [activeNarrationGroup, activeEpisodeIndex]);

  useEffect(() => {
    let mounted = true;
    if (!activeEpisode?.url) {
      setIsEpCached(false);
      return;
    }
    void isAudioCached(activeEpisode.url).then((cached) => {
      if (mounted) setIsEpCached(cached);
    });
    return () => {
      mounted = false;
    };
  }, [activeEpisode?.url]);

  const playNarrationEpisode = useCallback(
    (
      prophetId: string,
      sheikhId: StorySheikhId,
      episodes: Array<{titleAr: string; url: string}>,
      epIdx: number,
      rate: 1 | 1.25 | 1.5,
    ) => {
      const episode = episodes[epIdx];
      if (!episode) return;

      const session = ++sessionRef.current;
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();

      setAudioError(null);
      setIsLoadingAudio(true);
      setPlayingProphetId(prophetId);
      setPlayingSheikhId(sheikhId);
      setPlayingEpIndex(epIdx);
      setActiveEpisodeIndex(epIdx);
      setCurrentTime(0);
      setDuration(0);

      void resolveOfflinePlayableUrl(episode.url).then((playableUrl) => {
        if (session !== sessionRef.current) return;
        audio.src = playableUrl;
        audio.playbackRate = rate;

        audio.ontimeupdate = () => {
          if (session !== sessionRef.current) return;
          setCurrentTime(audio.currentTime || 0);
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setDuration(audio.duration);
          }
        };

        audio.onloadedmetadata = () => {
          if (session !== sessionRef.current) return;
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            setDuration(audio.duration);
          }
        };

        audio.onended = () => {
          if (session !== sessionRef.current) return;
          if (epIdx + 1 < episodes.length) {
            playNarrationEpisode(prophetId, sheikhId, episodes, epIdx + 1, rate);
          } else {
            setIsPlaying(false);
            setIsLoadingAudio(false);
          }
        };

        audio.onerror = () => {
          if (session !== sessionRef.current) return;
          setIsPlaying(false);
          setIsLoadingAudio(false);
          setAudioError(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'أنت غير متصل بالإنترنت، اضغط «حفظ أوفلاين» عند توفر الشبكة للاستماع دون نت.'
              : 'تعذر تشغيل المقطع الصوتي حاليًا، يمكنك اختيار شيخ آخر أو المحاولة مجددًا.',
          );
        };

        audio
          .play()
          .then(() => {
            if (session !== sessionRef.current) return;
            setIsLoadingAudio(false);
            setIsPlaying(true);
          })
          .catch(() => {
            if (session !== sessionRef.current) return;
            setIsLoadingAudio(false);
            setIsPlaying(false);
          });
      });
    },
    [],
  );

  const handleTogglePlayCurrent = () => {
    if (!openedProphet || !activeNarrationGroup) return;
    const sheikhId = activeNarrationGroup.sheikh.id;
    const isSameTrack =
      playingProphetId === openedProphet.id &&
      playingSheikhId === sheikhId &&
      playingEpIndex === activeEpisodeIndex;

    if (isSameTrack && audioRef.current?.src) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.playbackRate = playbackRate;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() =>
            playNarrationEpisode(
              openedProphet.id,
              sheikhId,
              activeNarrationGroup.episodes,
              activeEpisodeIndex,
              playbackRate,
            ),
          );
      }
      return;
    }

    playNarrationEpisode(
      openedProphet.id,
      sheikhId,
      activeNarrationGroup.episodes,
      activeEpisodeIndex,
      playbackRate,
    );
  };

  const handleSelectSheikh = (nextSheikh: StorySheikhId) => {
    setPreferredSheikhId(nextSheikh);
    setActiveEpisodeIndex(0);
    setAudioError(null);
    if (openedProphet && (isPlaying || playingProphetId === openedProphet.id)) {
      const nextGroup = availableNarrations.find(
        (g) => g.sheikh.id === nextSheikh,
      );
      if (nextGroup && nextGroup.episodes.length > 0) {
        playNarrationEpisode(
          openedProphet.id,
          nextSheikh,
          nextGroup.episodes,
          0,
          playbackRate,
        );
      } else {
        stopNarration();
      }
    }
  };

  const handleOpenProphet = (prophet: StoryEntry) => {
    setOpenedProphetId(prophet.id);
    setActiveEpisodeIndex(0);
    setAudioError(null);
    if (playingProphetId !== prophet.id) {
      stopNarration();
    }
    window.setTimeout(() => {
      if (storyBodyRef.current) storyBodyRef.current.scrollTop = 0;
    }, 10);
  };

  const handleCacheEpisode = async () => {
    if (!activeEpisode?.url || isCachingEp) return;
    setIsCachingEp(true);
    try {
      const ok = await cacheAudioUrl(activeEpisode.url);
      if (ok) setIsEpCached(true);
    } finally {
      setIsCachingEp(false);
    }
  };

  const handleCopy = async (id: string, title: string, text: string) => {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${text}`);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSwitchCategory = (cat: StoryCategoryId) => {
    setSearch('');
    setActiveCat(cat);
    setSavedCat(cat);
    setExpandedOtherId(null);
  };

  const countsByCat = useMemo(
    () => ({
      prophets: prophetStories.length,
      quran: ISLAMIC_STORIES.filter((s) => s.category === 'quran').length,
      sahaba: ISLAMIC_STORIES.filter((s) => s.category === 'sahaba').length,
      lessons: ISLAMIC_STORIES.filter((s) => s.category === 'lessons').length,
      repentance: ISLAMIC_STORIES.filter((s) => s.category === 'repentance')
        .length,
    }),
    [prophetStories.length],
  );

  const STORY_TABS: Array<{id: StoryCategoryId; labelAr: string; count: number}> =
    [
      {id: 'prophets', labelAr: 'قصص الأنبياء', count: countsByCat.prophets},
      {id: 'quran', labelAr: 'قصص القرآن', count: countsByCat.quran},
      {id: 'sahaba', labelAr: 'قصص الصحابة', count: countsByCat.sahaba},
      {id: 'lessons', labelAr: 'قصص وعبر', count: countsByCat.lessons},
      {id: 'repentance', labelAr: 'الغفران والتوبة', count: countsByCat.repentance},
    ];

  const filteredProphets = useMemo(() => {
    const q = search.trim();
    if (!q) return prophetStories;
    return prophetStories.filter(
      (s) =>
        s.titleAr.includes(q) ||
        s.eraOrPersonAr.includes(q) ||
        s.summaryAr.includes(q),
    );
  }, [prophetStories, search]);

  const otherItems = useMemo(() => {
    if (activeCat === 'prophets') return [];
    const q = search.trim();
    return ISLAMIC_STORIES.filter((s) => {
      if (s.category !== activeCat) return false;
      if (!q) return true;
      return (
        s.titleAr.includes(q) ||
        s.summaryAr.includes(q) ||
        s.storyTextAr.includes(q) ||
        s.lessonAr.includes(q)
      );
    });
  }, [activeCat, search]);

  const isCurrentActivePlaying =
    Boolean(openedProphet) &&
    Boolean(activeNarrationGroup) &&
    playingProphetId === openedProphet?.id &&
    playingSheikhId === activeNarrationGroup?.sheikh.id &&
    playingEpIndex === activeEpisodeIndex &&
    isPlaying;

  const isCurrentActiveLoading =
    Boolean(openedProphet) &&
    Boolean(activeNarrationGroup) &&
    playingProphetId === openedProphet?.id &&
    playingSheikhId === activeNarrationGroup?.sheikh.id &&
    playingEpIndex === activeEpisodeIndex &&
    isLoadingAudio;

  return (
    <div className="space-y-4">
      {/* Header & Category Tabs */}
      <div className="rounded-3xl border border-[#C9A227]/70 bg-white p-4 dark:bg-[#050505]">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
            <BookOpenText className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              موسوعة القصص الإسلامية
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">
              {activeCat === 'prophets'
                ? 'اضغط على أي نبي لفتح قصته الكاملة من المولد للوفاة والاستماع بصوت المشايخ'
                : 'سير كاملة بالتفصيل من القرآن والسنة والعبر'}
            </p>
          </div>
        </div>

        <div className="relative mt-3.5 w-full">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeCat === 'prophets'
                ? 'ابحث باسم النبي (آدم، يوسف، موسى...)'
                : 'ابحث في القصص...'
            }
            className="min-h-[44px] w-full rounded-xl border border-[#C9A227]/60 bg-slate-50 py-2.5 pr-9 pl-4 text-sm text-slate-900 outline-none focus:border-[#C9A227] dark:bg-[#0D0D0D] dark:text-white"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {STORY_TABS.map((tab) => {
            const active = activeCat === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchCategory(tab.id)}
                className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#C9A227] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/35 text-slate-700 hover:border-[#C9A227] dark:text-zinc-200'
                }`}
              >
                {tab.labelAr} · {tab.count}
              </button>
            );
          })}
        </div>
      </div>

      {/* PROPHETS TAB: Ordered Vertical List of All 25 Prophets */}
      {activeCat === 'prophets' && (
        <div className="overflow-hidden rounded-3xl border border-[#C9A227]/70 bg-white divide-y divide-[#C9A227]/20 dark:bg-[#050505]">
          {filteredProphets.map((prophet) => {
            const orderNum =
              prophetStories.findIndex((p) => p.id === prophet.id) + 1;
            const narratorsCount = getProphetNarrations(prophet.id).length;

            return (
              <button
                key={prophet.id}
                type="button"
                onClick={() => handleOpenProphet(prophet)}
                className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-right transition-colors hover:bg-[#C9A227]/8 active:bg-[#C9A227]/15"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="font-mono-num flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/50 bg-[#C9A227]/12 text-sm font-extrabold text-[#9A7415] dark:text-[#FCE38A]">
                    {orderNum}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                      {stripProphetPrefix(prophet.titleAr)}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-zinc-400">
                      {prophet.eraOrPersonAr} · {narratorsCount} شيوخ يروون القصة
                    </p>
                  </div>
                </div>

                <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-[#9A7415] dark:text-[#C9A227]">
                  <span>اقرأ القصة</span>
                  <ChevronLeft className="h-4 w-4" />
                </span>
              </button>
            );
          })}

          {filteredProphets.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              لا توجد نتائج مطابقة لبحثك
            </div>
          )}
        </div>
      )}

      {/* OTHER STORY CATEGORIES (Quran, Sahaba, Lessons, Repentance) */}
      {activeCat !== 'prophets' && (
        <div className="space-y-3">
          {otherItems.map((story, idx) => {
            const isExpanded = expandedOtherId === story.id;
            return (
              <div
                key={story.id}
                className="rounded-3xl border border-[#C9A227]/65 bg-white p-4 dark:bg-[#050505]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="font-mono-num text-xs font-bold text-[#9A7415] dark:text-[#C9A227]">
                      {String(idx + 1).padStart(2, '0')} · {story.eraOrPersonAr}
                    </span>
                    <h3 className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
                      {story.titleAr}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                      {story.summaryAr}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedOtherId(isExpanded ? null : story.id)
                    }
                    className="min-h-[44px] shrink-0 rounded-xl border border-[#C9A227]/60 px-3.5 py-2 text-xs font-bold text-[#9A7415] dark:text-[#FCE38A]"
                  >
                    {isExpanded ? 'طيّ القصة' : 'اقرأ القصة كاملة'}
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-4 space-y-3.5 border-t border-[#C9A227]/25 pt-4">
                    <div className="space-y-3 text-base leading-[2] text-slate-800 dark:text-zinc-100">
                      {story.storyTextAr.split('\n\n').map((para, pIdx) => (
                        <p key={pIdx}>{para}</p>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#C9A227]/20 pt-3">
                      <div className="flex items-start gap-2 text-xs font-bold text-[#7A590C] dark:text-[#F3D56B]">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" />
                        <span>العِبرة: {story.lessonAr}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(story.id, story.titleAr, story.storyTextAr)
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 px-3 text-xs font-bold text-slate-700 dark:text-white"
                      >
                        {copiedId === story.id ? (
                          <Check className="h-4 w-4 text-[#C9A227]" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        <span>{copiedId === story.id ? 'نُسخت' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* FULL-SCREEN PROPHET BIOGRAPHY + STORYTELLING SHEIKHS PLAYER */}
      {openedProphet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={openedProphet.titleAr}
          className="fixed inset-0 z-50 flex h-dvh w-screen flex-col bg-white text-slate-900 dark:bg-[#050505] dark:text-white"
        >
          {/* Sticky Top Navigation Bar */}
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#C9A227]/35 bg-white px-3 py-2.5 dark:bg-[#050505]">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setOpenedProphetId(null)}
                aria-label="العودة لقائمة الأنبياء"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#C9A227]/60 px-3 text-xs font-bold text-[#9A7415] dark:text-[#FCE38A]"
              >
                <ArrowRight className="h-4 w-4" />
                <span>الأنبياء</span>
              </button>
              <div className="min-w-0">
                <p className="font-mono-num text-[11px] font-bold text-[#9A7415] dark:text-[#C9A227]">
                  النبي {openedProphetIndex + 1} من {prophetStories.length}
                </p>
                <h2 className="truncate text-sm font-extrabold">
                  {stripProphetPrefix(openedProphet.titleAr)}
                </h2>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="تصغير الخط"
                onClick={() => setFontSize((f) => Math.max(15, f - 2))}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C9A227]/40 text-xs font-extrabold"
              >
                أ-
              </button>
              <button
                type="button"
                aria-label="تكبير الخط"
                onClick={() => setFontSize((f) => Math.min(26, f + 2))}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C9A227]/40 text-xs font-extrabold"
              >
                أ+
              </button>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setOpenedProphetId(null)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C9A227]/40 text-slate-600 dark:text-zinc-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Scrollable Story Content + Real Storyteller Sheikhs Player */}
          <div
            ref={storyBodyRef}
            className="flex-1 overflow-y-auto px-4 py-4 sm:px-6"
          >
            <div className="mx-auto max-w-3xl space-y-5 pb-8">
              {/* Hero Summary Block */}
              <div className="border-b border-[#C9A227]/25 pb-4">
                <p className="text-xs font-bold text-[#9A7415] dark:text-[#C9A227]">
                  {openedProphet.eraOrPersonAr}
                </p>
                <h1 className="mt-1 text-xl font-extrabold leading-snug sm:text-2xl">
                  {stripProphetPrefix(openedProphet.titleAr)}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
                  {openedProphet.summaryAr}
                </p>
              </div>

              {/* Real Storyteller Sheikh Audio Player (NOT Quran recitation) */}
              {availableNarrations.length > 0 && activeNarrationGroup && (
                <section className="rounded-3xl border border-[#C9A227] bg-slate-50/80 p-4 dark:bg-[#0B0903]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Volume2 className="h-5 w-5 text-[#C9A227]" />
                      <h3 className="text-sm font-extrabold text-[#7A590C] dark:text-[#FCE38A]">
                        استمع لقصة {stripProphetPrefix(openedProphet.titleAr).split('—')[0].trim()} بصوت المشايخ
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPlaybackRate((prev) =>
                          prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1,
                        )
                      }
                      className="font-mono-num min-h-[38px] rounded-lg border border-[#C9A227]/50 px-2.5 text-xs font-bold text-[#9A7415] dark:text-[#FCE38A]"
                    >
                      {playbackRate}x
                    </button>
                  </div>

                  {/* Storyteller Sheikhs Selection */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {availableNarrations.map(({sheikh, episodes}) => {
                      const selected =
                        sheikh.id === activeNarrationGroup.sheikh.id;
                      return (
                        <button
                          key={sheikh.id}
                          type="button"
                          onClick={() => handleSelectSheikh(sheikh.id)}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                            selected
                              ? 'border-[#C9A227] bg-[#C9A227] text-black'
                              : 'border-[#C9A227]/40 bg-white text-slate-800 dark:bg-[#050505] dark:text-zinc-200'
                          }`}
                        >
                          <UserCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {sheikh.shortNameAr} · {episodes.length}{' '}
                            {episodes.length === 1 ? 'مقطع' : 'مقاطع'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Episode Picker if Sheikh has Multiple Parts */}
                  {activeNarrationGroup.episodes.length > 1 && (
                    <div className="mt-3">
                      <select
                        aria-label="اختيار جزء القصة"
                        value={activeEpisodeIndex}
                        onChange={(e) => {
                          const nextIdx = Number(e.target.value);
                          setActiveEpisodeIndex(nextIdx);
                          if (
                            isPlaying &&
                            playingProphetId === openedProphet.id
                          ) {
                            playNarrationEpisode(
                              openedProphet.id,
                              activeNarrationGroup.sheikh.id,
                              activeNarrationGroup.episodes,
                              nextIdx,
                              playbackRate,
                            );
                          }
                        }}
                        className="min-h-[44px] w-full rounded-xl border border-[#C9A227]/50 bg-white px-3 text-xs font-bold text-slate-900 outline-none dark:bg-[#050505] dark:text-white"
                      >
                        {activeNarrationGroup.episodes.map((ep, idx) => (
                          <option key={ep.url} value={idx}>
                            {idx + 1}. {ep.titleAr}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Active Episode Controls & Scrubber */}
                  <div className="mt-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate font-bold text-slate-800 dark:text-zinc-100">
                        {activeEpisode?.titleAr}
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-[#9A7415] dark:text-[#C9A227]">
                        {activeNarrationGroup.sheikh.nameAr}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono-num w-11 text-[11px] text-slate-600 dark:text-zinc-400">
                        {formatTime(currentTime)}
                      </span>
                      <input
                        type="range"
                        aria-label="التحكم في موضع الصوت"
                        min={0}
                        max={duration > 0 ? Math.floor(duration) : 100}
                        value={
                          duration > 0 ? Math.floor(currentTime) : 0
                        }
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (audioRef.current && duration > 0) {
                            audioRef.current.currentTime = val;
                            setCurrentTime(val);
                          }
                        }}
                        className="h-2 flex-1 accent-[#C9A227]"
                      />
                      <span className="font-mono-num w-11 text-left text-[11px] text-slate-600 dark:text-zinc-400">
                        {formatTime(duration)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="المقطع السابق"
                          disabled={activeEpisodeIndex <= 0}
                          onClick={() => {
                            const prevIdx = Math.max(0, activeEpisodeIndex - 1);
                            playNarrationEpisode(
                              openedProphet.id,
                              activeNarrationGroup.sheikh.id,
                              activeNarrationGroup.episodes,
                              prevIdx,
                              playbackRate,
                            );
                          }}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#9A7415] disabled:opacity-35 dark:text-[#FCE38A]"
                        >
                          <SkipForward className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={handleTogglePlayCurrent}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#C9A227] px-4 text-xs font-extrabold text-black"
                        >
                          {isCurrentActiveLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : isCurrentActivePlaying ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4 fill-current" />
                          )}
                          <span>
                            {isCurrentActiveLoading
                              ? 'جاري التحميل...'
                              : isCurrentActivePlaying
                                ? 'إيقاف مؤقت'
                                : 'استمع للقصة'}
                          </span>
                        </button>

                        <button
                          type="button"
                          aria-label="المقطع التالي"
                          disabled={
                            activeEpisodeIndex >=
                            activeNarrationGroup.episodes.length - 1
                          }
                          onClick={() => {
                            const nextIdx = Math.min(
                              activeNarrationGroup.episodes.length - 1,
                              activeEpisodeIndex + 1,
                            );
                            playNarrationEpisode(
                              openedProphet.id,
                              activeNarrationGroup.sheikh.id,
                              activeNarrationGroup.episodes,
                              nextIdx,
                              playbackRate,
                            );
                          }}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#9A7415] disabled:opacity-35 dark:text-[#FCE38A]"
                        >
                          <SkipBack className="h-4 w-4" />
                        </button>

                        {(isPlaying || playingProphetId) && (
                          <button
                            type="button"
                            aria-label="إيقاف كامل"
                            onClick={stopNarration}
                            className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-500/50 text-rose-500"
                          >
                            <Square className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleCacheEpisode}
                        disabled={isCachingEp || isEpCached}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 px-3 text-xs font-bold text-[#9A7415] disabled:opacity-70 dark:text-[#FCE38A]"
                      >
                        {isCachingEp ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : isEpCached ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        <span>{isEpCached ? 'محفوظ أوفلاين' : 'حفظ أوفلاين'}</span>
                      </button>
                    </div>

                    {audioError && (
                      <p className="text-xs font-bold text-rose-500">
                        {audioError}
                      </p>
                    )}
                  </div>
                </section>
              )}

              {/* Full Unabbreviated Story from Birth to Death */}
              <article
                className="space-y-5 leading-[2.05]"
                style={{fontSize: `${fontSize}px`}}
              >
                {openedProphet.storyTextAr.split('\n\n').map((para, pIdx) => {
                  const lines = para.split('\n');
                  const firstLine = lines[0]?.trim() || '';
                  const isSectionHeader =
                    firstLine.startsWith('【') && firstLine.endsWith('】');

                  if (isSectionHeader && lines.length > 1) {
                    return (
                      <section key={pIdx} className="space-y-2 pt-1">
                        <h3 className="text-base font-extrabold text-[#9A7415] dark:text-[#FCE38A]">
                          {firstLine.slice(1, -1)}
                        </h3>
                        <p className="text-slate-800 dark:text-zinc-100">
                          {lines.slice(1).join('\n')}
                        </p>
                      </section>
                    );
                  }
                  return (
                    <p key={pIdx} className="text-slate-800 dark:text-zinc-100">
                      {para}
                    </p>
                  );
                })}
              </article>

              {/* Lesson + Copy */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#C9A227]/30 pt-4">
                <div className="flex items-start gap-2 text-sm font-bold text-[#7A590C] dark:text-[#F3D56B]">
                  <Sparkles className="mt-1 h-4 w-4 shrink-0 text-[#C9A227]" />
                  <span>العِبرة المستفادة: {openedProphet.lessonAr}</span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      openedProphet.id,
                      openedProphet.titleAr,
                      openedProphet.storyTextAr,
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A227]/60 px-4 text-xs font-bold text-slate-800 dark:text-white"
                >
                  {copiedId === openedProphet.id ? (
                    <Check className="h-4 w-4 text-[#C9A227]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>
                    {copiedId === openedProphet.id ? 'نُسخت القصة' : 'نسخ القصة'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Prev / Next Prophet Footer */}
          <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[#C9A227]/35 bg-white px-4 py-2.5 dark:bg-[#050505]">
            <button
              type="button"
              disabled={openedProphetIndex <= 0}
              onClick={() => {
                const prev = prophetStories[openedProphetIndex - 1];
                if (prev) handleOpenProphet(prev);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 px-3.5 text-xs font-bold text-[#9A7415] disabled:opacity-35 dark:text-[#FCE38A]"
            >
              <ArrowRight className="h-4 w-4" />
              <span>النبي السابق</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenedProphetId(null)}
              className="min-h-[44px] rounded-xl px-4 text-xs font-bold text-slate-600 dark:text-zinc-300"
            >
              قائمة الأنبياء (٢٥)
            </button>

            <button
              type="button"
              disabled={openedProphetIndex >= prophetStories.length - 1}
              onClick={() => {
                const next = prophetStories[openedProphetIndex + 1];
                if (next) handleOpenProphet(next);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 px-3.5 text-xs font-bold text-[#9A7415] disabled:opacity-35 dark:text-[#FCE38A]"
            >
              <span>النبي التالي</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </footer>
        </div>
      )}
    </div>
  );
};
