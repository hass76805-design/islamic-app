import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BookOpenText,
  Check,
  Copy,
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
} from 'lucide-react';
import {getAyahAudioUrl, getReciterById, RECITERS_30} from '../data/reciters';
import {ISLAMIC_STORIES} from '../data/storiesData';
import {useLocalStorage} from '../hooks/useLocalStorage';
import {useSectionScrollResume} from '../hooks/useSectionResume';
import {ReciterId, StoryCategoryId, StoryEntry} from '../types';
import {useHardwareBack} from '../utils/backNavigation';
import {
  cacheAudioUrl,
  resolveOfflinePlayableUrl,
} from '../utils/offlineAudioCache';

interface StoriesViewProps {
  initialCategory?: StoryCategoryId;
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
  const [selectedMap, setSelectedMap] = useLocalStorage<
    Partial<Record<StoryCategoryId, string | null>>
  >('alzahabi_stories_selected_map_v1', {});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // User-selected Sheikh for Prophets audio playback
  const [selectedSheikhId, setSelectedSheikhId] = useLocalStorage<ReciterId>(
    'alzahabi_stories_sheikh_v1',
    'minshawi',
  );
  const [audioRate, setAudioRate] = useState<1 | 1.25>(1);
  const [playingStoryId, setPlayingStoryId] = useState<string | null>(null);
  const [playingAyah, setPlayingAyah] = useState<number | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionRef = useRef<number>(0);

  const selectedId =
    selectedMap[activeCat] !== undefined ? selectedMap[activeCat]! : null;

  const setSelectedId = (val: string | null) => {
    setSelectedMap((prev) => ({...prev, [activeCat]: val}));
  };

  useSectionScrollResume(`alzahabi_stories_scroll_${activeCat}_v1`);

  useEffect(() => {
    if (initialCategory) {
      setActiveCat(initialCategory);
      setSavedCat(initialCategory);
    }
  }, [initialCategory, setSavedCat]);

  const stopStoryAudio = useCallback(() => {
    sessionRef.current++;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsAudioPlaying(false);
    setIsAudioLoading(false);
    setPlayingStoryId(null);
    setPlayingAyah(null);
  }, []);

  useEffect(() => {
    return () => {
      sessionRef.current++;
      audioRef.current?.pause();
    };
  }, []);

  const playProphetVerse = useCallback(
    (
      story: StoryEntry,
      ayahNum: number,
      sheikhId: ReciterId,
      rate: number,
      session: number,
    ) => {
      if (
        !story.audioSurahNumber ||
        !story.audioAyahStart ||
        !story.audioAyahEnd ||
        session !== sessionRef.current
      ) {
        return;
      }
      if (ayahNum > story.audioAyahEnd) {
        setIsAudioPlaying(false);
        setIsAudioLoading(false);
        setPlayingStoryId(null);
        setPlayingAyah(null);
        return;
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      const rawUrl = getAyahAudioUrl(sheikhId, story.audioSurahNumber, ayahNum);

      setAudioError(null);
      setIsAudioLoading(true);
      setPlayingStoryId(story.id);
      setPlayingAyah(ayahNum);

      void resolveOfflinePlayableUrl(rawUrl).then((playableUrl) => {
        if (session !== sessionRef.current) return;
        audio.src = playableUrl;
        audio.playbackRate = rate;

        audio.onended = () => {
          if (session !== sessionRef.current) return;
          playProphetVerse(story, ayahNum + 1, sheikhId, rate, session);
        };

        audio.onerror = () => {
          if (session !== sessionRef.current) return;
          setIsAudioPlaying(false);
          setIsAudioLoading(false);
          setAudioError(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'يرجى الاتصال بالإنترنت أو تحميل المقاطع مسبقًا للاستماع بصوت الشيخ'
              : 'تعذر تشغيل صوت الشيخ المختار حاليًا، جرب شيخًا آخر أو أعد المحاولة',
          );
        };

        audio
          .play()
          .then(() => {
            if (session !== sessionRef.current) return;
            setIsAudioLoading(false);
            setIsAudioPlaying(true);
            void cacheAudioUrl(rawUrl);
          })
          .catch(() => {
            if (session !== sessionRef.current) return;
            setIsAudioLoading(false);
            setIsAudioPlaying(false);
          });
      });
    },
    [],
  );

  const toggleStoryAudio = (story: StoryEntry) => {
    if (!story.audioSurahNumber || !story.audioAyahStart) return;
    if (playingStoryId === story.id) {
      if (isAudioPlaying) {
        audioRef.current?.pause();
        setIsAudioPlaying(false);
        return;
      }
      if (audioRef.current && audioRef.current.src) {
        audioRef.current.playbackRate = audioRate;
        audioRef.current
          .play()
          .then(() => setIsAudioPlaying(true))
          .catch(() => {
            const s = ++sessionRef.current;
            playProphetVerse(
              story,
              playingAyah || story.audioAyahStart!,
              selectedSheikhId,
              audioRate,
              s,
            );
          });
        return;
      }
    }
    const s = ++sessionRef.current;
    playProphetVerse(
      story,
      story.audioAyahStart,
      selectedSheikhId,
      audioRate,
      s,
    );
  };

  const handleSheikhChange = (nextSheikh: ReciterId) => {
    setSelectedSheikhId(nextSheikh);
    if (playingStoryId && playingAyah !== null) {
      const currentStory = ISLAMIC_STORIES.find((x) => x.id === playingStoryId);
      if (currentStory) {
        const s = ++sessionRef.current;
        playProphetVerse(currentStory, playingAyah, nextSheikh, audioRate, s);
      }
    }
  };

  const handleSwitchCategory = (cat: StoryCategoryId) => {
    setSearch('');
    setActiveCat(cat);
    setSavedCat(cat);
  };

  useHardwareBack(
    Boolean(selectedId && selectedId !== '__collapsed__'),
    () => setSelectedId('__collapsed__'),
  );

  const countsByCat = useMemo(() => {
    return {
      prophets: ISLAMIC_STORIES.filter((s) => s.category === 'prophets').length,
      quran: ISLAMIC_STORIES.filter((s) => s.category === 'quran').length,
      sahaba: ISLAMIC_STORIES.filter((s) => s.category === 'sahaba').length,
      lessons: ISLAMIC_STORIES.filter((s) => s.category === 'lessons').length,
      repentance: ISLAMIC_STORIES.filter((s) => s.category === 'repentance').length,
    };
  }, []);

  const STORY_TABS: Array<{id: StoryCategoryId; labelAr: string; count: number}> = [
    {id: 'prophets', labelAr: 'قصص الأنبياء', count: countsByCat.prophets},
    {id: 'quran', labelAr: 'قصص القرآن', count: countsByCat.quran},
    {id: 'sahaba', labelAr: 'قصص الصحابة', count: countsByCat.sahaba},
    {id: 'lessons', labelAr: 'قصص وعبر ومواعظ', count: countsByCat.lessons},
    {id: 'repentance', labelAr: 'قصص الغفران والتوبة', count: countsByCat.repentance},
  ];

  const items = useMemo(() => {
    const q = search.trim();
    return ISLAMIC_STORIES.filter((s) => {
      if (!q && s.category !== activeCat) return false;
      if (!q) return true;
      return (
        s.titleAr.includes(q) ||
        s.summaryAr.includes(q) ||
        s.storyTextAr.includes(q) ||
        s.lessonAr.includes(q)
      );
    });
  }, [activeCat, search]);

  const handleCopy = async (id: string, title: string, text: string) => {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${text}`);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const activeSheikh = getReciterById(selectedSheikhId);
  const activePlayingStory = useMemo(
    () => ISLAMIC_STORIES.find((s) => s.id === playingStoryId) || null,
    [playingStoryId],
  );

  return (
    <div className="space-y-5">
      {/* Header & Category Tabs */}
      <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-5 dark:bg-[#050505]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
              <BookOpenText className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                موسوعة القصص الإسلامية الكاملة + استماع بصوت الشيخ
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">
                سير الـ 25 نبيًا كاملةً من المولد للوفاة · 15 قصة من القرآن · 100 للصحابة · 30 وعبرة · 20 في التوبة
              </p>
            </div>
          </div>

          <div className="relative w-full">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث في القصص..."
              className="w-full rounded-xl border border-[#C9A227]/60 bg-slate-50 py-2.5 pr-9 pl-4 text-sm text-slate-900 outline-none focus:border-[#C9A227] dark:bg-[#0D0D0D] dark:text-white"
            />
          </div>
        </div>

        {/* User Sheikh Picker for Listening to Prophets Stories */}
        <div className="mt-4 rounded-2xl border border-[#C9A227]/60 bg-[#C9A227]/10 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#7A590C] dark:text-[#FCE38A]">
              <UserCheck className="h-4 w-4 text-[#C9A227]" />
              <span>اختر الشيخ للاستماع إلى قصص الأنبياء:</span>
            </div>
            <span className="text-[11px] font-bold text-[#9A7415] dark:text-[#C9A227]">
              المختار: الشيخ {activeSheikh.nameAr}
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <select
              aria-label="اختيار الشيخ للاستماع لقصص الأنبياء"
              value={selectedSheikhId}
              onChange={(e) => handleSheikhChange(e.target.value as ReciterId)}
              className="min-h-[42px] min-w-[200px] flex-1 rounded-xl border border-[#C9A227]/70 bg-white px-3 text-xs font-bold text-slate-900 outline-none dark:bg-[#0B0B0B] dark:text-white"
            >
              {RECITERS_30.map((r) => (
                <option key={r.id} value={r.id}>
                  الشيخ {r.nameAr} ({r.styleAr})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const next = audioRate === 1 ? 1.25 : 1;
                setAudioRate(next);
                if (audioRef.current) audioRef.current.playbackRate = next;
              }}
              className="font-mono-num min-h-[42px] rounded-xl border border-[#C9A227]/70 bg-white px-3 text-xs font-extrabold text-[#9A7415] dark:bg-[#0B0B0B] dark:text-[#FCE38A]"
            >
              السرعة {audioRate}x
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {STORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchCategory(tab.id)}
                className={`min-h-[42px] rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
                  activeCat === tab.id && !search.trim()
                    ? 'border-[#C9A227] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 text-slate-700 hover:border-[#C9A227] dark:text-zinc-200'
                }`}
              >
                {tab.labelAr} ({tab.count})
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setSelectedId(selectedId === '__collapsed__' ? null : '__collapsed__')
            }
            className="min-h-[38px] rounded-xl border border-[#C9A227]/50 px-3 py-1.5 text-xs font-bold text-[#9A7415] hover:border-[#C9A227] dark:text-[#F3D56B]"
          >
            {selectedId === '__collapsed__'
              ? 'عرض كل القصص كاملة'
              : 'فهرس العناوين فقط'}
          </button>
        </div>
      </div>

      {/* Active Floating/Inline Sheikh Story Audio Player Bar */}
      {activePlayingStory && (
        <div className="sticky top-2 z-20 rounded-2xl border-2 border-[#C9A227] bg-black/95 p-3.5 text-white shadow-[0_8px_28px_rgba(201,162,39,0.28)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[#FCE38A]">
                {activePlayingStory.titleAr}
              </p>
              <p className="text-[11px] text-zinc-300">
                بصوت الشيخ {activeSheikh.nameAr} · {activePlayingStory.audioReferenceAr}
                {playingAyah !== null ? ` · الآية ${playingAyah}` : ''}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="الآية السابقة"
                disabled={
                  playingAyah === null ||
                  !activePlayingStory.audioAyahStart ||
                  playingAyah <= activePlayingStory.audioAyahStart
                }
                onClick={() => {
                  if (playingAyah && activePlayingStory.audioAyahStart) {
                    const s = ++sessionRef.current;
                    playProphetVerse(
                      activePlayingStory,
                      Math.max(activePlayingStory.audioAyahStart, playingAyah - 1),
                      selectedSheikhId,
                      audioRate,
                      s,
                    );
                  }
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/60 text-[#FCE38A] disabled:opacity-40"
              >
                <SkipForward className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label={isAudioPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                onClick={() => toggleStoryAudio(activePlayingStory)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C9A227] text-black"
              >
                {isAudioLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isAudioPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                aria-label="الآية التالية"
                disabled={
                  playingAyah === null ||
                  !activePlayingStory.audioAyahEnd ||
                  playingAyah >= activePlayingStory.audioAyahEnd
                }
                onClick={() => {
                  if (playingAyah && activePlayingStory.audioAyahEnd) {
                    const s = ++sessionRef.current;
                    playProphetVerse(
                      activePlayingStory,
                      Math.min(activePlayingStory.audioAyahEnd, playingAyah + 1),
                      selectedSheikhId,
                      audioRate,
                      s,
                    );
                  }
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/60 text-[#FCE38A] disabled:opacity-40"
              >
                <SkipBack className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label="إيقاف التلاوة"
                onClick={stopStoryAudio}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/60 text-rose-400"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {audioError && (
            <p className="mt-2 text-xs font-bold text-rose-400">{audioError}</p>
          )}
        </div>
      )}

      {/* Stories Reading & Listening Cards */}
      <div className="space-y-4">
        {items.map((story, idx) => {
          const isExpanded = selectedId === story.id || selectedId === null;
          const isThisPlaying = playingStoryId === story.id;
          const hasSheikhAudio = Boolean(
            story.audioSurahNumber && story.audioAyahStart && story.audioAyahEnd,
          );

          return (
            <div
              key={story.id}
              className="rounded-3xl border-2 border-[#C9A227] bg-white p-5 dark:bg-[#050505]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="font-mono-num text-xs font-bold text-[#9A7415] dark:text-[#C9A227]">
                    {String(idx + 1).padStart(2, '0')} · {story.eraOrPersonAr}
                  </span>
                  <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                    {story.titleAr}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                    {story.summaryAr}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasSheikhAudio && (
                    <button
                      type="button"
                      onClick={() => toggleStoryAudio(story)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                        isThisPlaying && isAudioPlaying
                          ? 'border-2 border-[#FCE38A] bg-[#C9A227] text-black'
                          : 'bg-[#C9A227] text-black hover:opacity-90'
                      }`}
                    >
                      {isThisPlaying && isAudioLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isThisPlaying && isAudioPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                      <span>
                        {isThisPlaying && isAudioPlaying
                          ? `إيقاف (${activeSheikh.shortNameAr})`
                          : `استمع بصوت ${activeSheikh.shortNameAr}`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedId(selectedId === story.id ? '__collapsed__' : story.id)
                    }
                    className="min-h-[40px] rounded-xl border border-[#C9A227]/50 px-3.5 py-1.5 text-xs font-bold text-[#9A7415] hover:border-[#C9A227] dark:text-[#C9A227]"
                  >
                    {isExpanded ? 'إخفاء أو تركيز' : 'اقرأ القصة كاملة'}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="mt-4 space-y-3 border-t border-[#C9A227]/25 pt-4">
                  {story.audioReferenceAr && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C9A227]/40 bg-[#C9A227]/10 px-3.5 py-2 text-xs">
                      <span className="font-bold text-[#7A590C] dark:text-[#FCE38A]">
                        المقطع القرآني للقصة: {story.audioReferenceAr}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                        القارئ المختار: الشيخ {activeSheikh.nameAr}
                      </span>
                    </div>
                  )}

                  <div className="space-y-3.5 text-base leading-[2.05] text-slate-800 dark:text-zinc-100">
                    {story.storyTextAr.split('\n\n').map((para, pIdx) => {
                      const lines = para.split('\n');
                      const firstLine = lines[0]?.trim() || '';
                      const isSectionHeader =
                        firstLine.startsWith('【') && firstLine.endsWith('】');
                      if (isSectionHeader && lines.length > 1) {
                        return (
                          <div
                            key={pIdx}
                            className="rounded-2xl border border-[#C9A227]/25 bg-slate-50/70 p-4 dark:bg-[#0A0904]"
                          >
                            <h4 className="mb-2 text-sm font-extrabold text-[#9A7415] dark:text-[#FCE38A]">
                              {firstLine}
                            </h4>
                            <p>{lines.slice(1).join('\n')}</p>
                          </div>
                        );
                      }
                      return <p key={pIdx}>{para}</p>;
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C9A227]/50 bg-[#C9A227]/10 p-3.5">
                    <div className="flex items-start gap-2 text-xs font-bold text-[#7A590C] dark:text-[#F3D56B]">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" />
                      <span>العِبرة المستفادة: {story.lessonAr}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(story.id, story.titleAr, story.storyTextAr)
                      }
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C9A227]/50 px-3 py-1 text-xs font-bold text-slate-700 dark:text-white"
                    >
                      {copiedId === story.id ? (
                        <Check className="h-3.5 w-3.5 text-[#C9A227]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedId === story.id ? 'نُسخت' : 'نسخ القصة'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
