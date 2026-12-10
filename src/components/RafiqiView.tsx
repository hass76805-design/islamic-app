import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  BookOpenText,
  ExternalLink,
  HeartHandshake,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Scale,
  ScrollText,
  Search,
  Sparkles,
  UserCheck,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  matchRafiqiWordFromSpeech,
  RAFIQI_WORDS_30,
  RafiqiWordEntry,
} from '../data/rafiqiData';
import {
  getAyahAudioUrl,
  getReciterById,
  RECITERS_30,
} from '../data/reciters';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {ReciterId} from '../types';
import {resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';
import {
  generatePersonalizedSheikhReply,
  RafiqiSearchCategory,
  RafiqiSearchResult,
  readCachedRafiqiSearches,
  resolveSheikhHumanVoiceUrl,
  searchRafiqiIslamicKnowledge,
} from '../utils/rafiqiVoice';
import {
  startTarteelMic,
  type TarteelMicController,
} from '../utils/tarteelMic';

interface RafiqiViewProps {
  preferredReciter: ReciterId;
}

const SEARCH_CATEGORIES: Array<{
  id: RafiqiSearchCategory;
  labelAr: string;
  icon: typeof Search;
}> = [
  {id: 'all', labelAr: 'الكل', icon: Search},
  {id: 'hadith', labelAr: 'حديث وتخريج', icon: ScrollText},
  {id: 'fatwa', labelAr: 'فتوى شرعية', icon: Scale},
  {id: 'quran', labelAr: 'تفسير آية', icon: BookOpenText},
  {id: 'video', labelAr: 'فيديو وشرح', icon: Video},
];

function toArabicDigits(num: number | string): string {
  return String(num).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

export const RafiqiView: React.FC<RafiqiViewProps> = ({preferredReciter}) => {
  const isOnline = useOnlineStatus();
  const [selectedReciter, setSelectedReciter] =
    useState<ReciterId>(preferredReciter);
  const [searchCategory, setSearchCategory] =
    useState<RafiqiSearchCategory>('all');
  const [userMessage, setUserMessage] = useState('');
  const [heardSpeech, setHeardSpeech] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<RafiqiSearchResult | null>(
    null,
  );
  const [recentSearches, setRecentSearches] = useState<RafiqiSearchResult[]>(
    () => readCachedRafiqiSearches(),
  );
  const [activeWord, setActiveWord] = useState<RafiqiWordEntry>(
    RAFIQI_WORDS_30[0],
  );
  const [activeReplyText, setActiveReplyText] = useState<string>(
    RAFIQI_WORDS_30[0].replyAr,
  );
  const [listening, setListening] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [isPlayingAyah, setIsPlayingAyah] = useState(false);
  const [isPlayingSheikhReply, setIsPlayingSheikhReply] = useState(false);
  const [isPreparingSheikhVoice, setIsPreparingSheikhVoice] = useState(false);
  const [audioNote, setAudioNote] = useState<string | null>(null);

  const ayahAudioRef = useRef<HTMLAudioElement | null>(null);
  const sheikhAudioRef = useRef<HTMLAudioElement | null>(null);
  const micControllerRef = useRef<TarteelMicController | null>(null);
  const playbackTokenRef = useRef<number>(0);

  const activeSheikh = useMemo(
    () => getReciterById(selectedReciter),
    [selectedReciter],
  );

  const stopAllRafiqiAudio = () => {
    playbackTokenRef.current += 1;
    if (ayahAudioRef.current) {
      ayahAudioRef.current.onended = null;
      ayahAudioRef.current.onerror = null;
      ayahAudioRef.current.pause();
      ayahAudioRef.current.currentTime = 0;
    }
    if (sheikhAudioRef.current) {
      sheikhAudioRef.current.onended = null;
      sheikhAudioRef.current.onerror = null;
      sheikhAudioRef.current.pause();
      sheikhAudioRef.current.currentTime = 0;
    }
    setIsPlayingAyah(false);
    setIsPlayingSheikhReply(false);
    setIsPreparingSheikhVoice(false);
  };

  useEffect(() => {
    return () => {
      stopAllRafiqiAudio();
      micControllerRef.current?.stop();
      micControllerRef.current = null;
    };
  }, []);

  const playAyahAndWait = async (
    entry: RafiqiWordEntry,
    reciterId: ReciterId,
    token: number,
  ): Promise<boolean> => {
    if (token !== playbackTokenRef.current) return false;
    setAudioNote(null);

    if (sheikhAudioRef.current) {
      sheikhAudioRef.current.onended = null;
      sheikhAudioRef.current.onerror = null;
      sheikhAudioRef.current.pause();
    }
    setIsPlayingSheikhReply(false);

    if (!ayahAudioRef.current) {
      ayahAudioRef.current = new Audio();
    }
    const audio = ayahAudioRef.current;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();

    const rawUrl = getAyahAudioUrl(
      reciterId,
      entry.surahNumber,
      entry.ayahNumber,
    );
    const playableUrl = await resolveOfflinePlayableUrl(rawUrl);
    if (token !== playbackTokenRef.current) return false;

    return new Promise<boolean>((resolve) => {
      setIsPlayingAyah(true);
      audio.src = playableUrl;
      audio.onended = () => {
        setIsPlayingAyah(false);
        resolve(token === playbackTokenRef.current);
      };
      audio.onerror = () => {
        setIsPlayingAyah(false);
        setAudioNote(
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'يرجى الاتصال بالإنترنت لسماع التلاوة (أو حمّل قسم رفيقي للعمل بدون نت)'
            : 'تعذر تشغيل التلاوة حاليًا',
        );
        resolve(false);
      };
      audio.play().catch(() => {
        setIsPlayingAyah(false);
        resolve(false);
      });
    });
  };

  const playSheikhHumanVoiceAndWait = async (
    textToSpeak: string,
    token: number,
    preloadedUrlPromise?: Promise<string | null>,
    fallbackAyahReplyText?: string,
  ): Promise<boolean> => {
    if (!voiceReplyEnabled || token !== playbackTokenRef.current) return false;

    if (ayahAudioRef.current) {
      ayahAudioRef.current.onended = null;
      ayahAudioRef.current.onerror = null;
      ayahAudioRef.current.pause();
    }
    setIsPlayingAyah(false);
    setIsPreparingSheikhVoice(true);

    let wavUrl = await (preloadedUrlPromise ||
      resolveSheikhHumanVoiceUrl(
        textToSpeak,
        selectedReciter,
        activeSheikh.nameAr,
      ));

    if (
      !wavUrl &&
      fallbackAyahReplyText &&
      fallbackAyahReplyText.trim() !== textToSpeak.trim()
    ) {
      const fallbackUrl = await resolveSheikhHumanVoiceUrl(
        fallbackAyahReplyText,
        selectedReciter,
        activeSheikh.nameAr,
      );
      if (fallbackUrl && token === playbackTokenRef.current) {
        wavUrl = fallbackUrl;
      }
    }

    setIsPreparingSheikhVoice(false);

    if (token !== playbackTokenRef.current) return false;
    if (!wavUrl) {
      setAudioNote(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'أنت بدون إنترنت — لم يُحفظ صوت الشيخ لهذه النتيجة بعد، يمكنك قراءة النص أعلاه'
          : 'تعذر تحميل صوت الشيخ الآن — حاول مرة أخرى',
      );
      return false;
    }

    if (!sheikhAudioRef.current) {
      sheikhAudioRef.current = new Audio();
    }
    const sheikhAudio = sheikhAudioRef.current;
    sheikhAudio.onended = null;
    sheikhAudio.onerror = null;
    sheikhAudio.pause();

    return new Promise<boolean>((resolve) => {
      setIsPlayingSheikhReply(true);
      sheikhAudio.src = wavUrl;
      sheikhAudio.onended = () => {
        setIsPlayingSheikhReply(false);
        resolve(token === playbackTokenRef.current);
      };
      sheikhAudio.onerror = () => {
        setIsPlayingSheikhReply(false);
        setAudioNote('تعذر تشغيل صوت الشيخ حاليًا');
        resolve(false);
      };
      sheikhAudio.play().catch(() => {
        setIsPlayingSheikhReply(false);
        resolve(false);
      });
    });
  };

  const playAyahThenSheikh = async (
    entry: RafiqiWordEntry,
    reciterId: ReciterId,
    replyText: string,
    fallbackReplyText: string,
  ): Promise<void> => {
    stopAllRafiqiAudio();
    const token = playbackTokenRef.current;

    const sheikh = getReciterById(reciterId);
    const preloadPromise = voiceReplyEnabled
      ? resolveSheikhHumanVoiceUrl(replyText, reciterId, sheikh.nameAr)
      : undefined;

    await playAyahAndWait(entry, reciterId, token);
    if (token !== playbackTokenRef.current || !voiceReplyEnabled) return;

    await new Promise<void>((r) => window.setTimeout(r, 320));
    if (token !== playbackTokenRef.current || !voiceReplyEnabled) return;

    await playSheikhHumanVoiceAndWait(
      replyText,
      token,
      preloadPromise,
      fallbackReplyText,
    );
  };

  const playSheikhReplyOnly = (textToSpeak: string) => {
    if (isPlayingSheikhReply) {
      stopAllRafiqiAudio();
      return;
    }
    stopAllRafiqiAudio();
    const token = playbackTokenRef.current;
    void playSheikhHumanVoiceAndWait(
      textToSpeak,
      token,
      undefined,
      activeWord.replyAr,
    );
  };

  const handleSelectWord = (entry: RafiqiWordEntry) => {
    setActiveWord(entry);
    setActiveReplyText(entry.replyAr);
    setAudioNote(null);
    void playAyahThenSheikh(entry, selectedReciter, entry.replyAr, entry.replyAr);
  };

  const togglePlayPauseAyah = () => {
    if (isPlayingAyah || isPlayingSheikhReply || isPreparingSheikhVoice) {
      stopAllRafiqiAudio();
      return;
    }
    void playAyahThenSheikh(
      activeWord,
      selectedReciter,
      activeReplyText,
      activeWord.replyAr,
    );
  };

  /**
   * Instant comprehensive Islamic Search (Hadith, Fatwa, Quran Tafsir, Video links)
   * with calm human Sheikh TTS voice playback. Falls back cleanly to curated Ayah + Sheikh if offline & uncached.
   */
  const runInstantIslamicSearch = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;

    stopAllRafiqiAudio();
    const token = playbackTokenRef.current;
    setHeardSpeech(trimmed);
    setAudioNote(null);
    setSearching(true);

    const matched = matchRafiqiWordFromSpeech(trimmed);
    setActiveWord(matched);
    setActiveReplyText(matched.replyAr);

    const searchRes = await searchRafiqiIslamicKnowledge(trimmed, searchCategory);
    if (token !== playbackTokenRef.current) {
      setSearching(false);
      return;
    }
    setSearching(false);

    if (searchRes) {
      setSearchResult(searchRes);
      setRecentSearches(readCachedRafiqiSearches());
      if (voiceReplyEnabled) {
        await playSheikhHumanVoiceAndWait(
          searchRes.spokenSummaryAr || searchRes.answerAr.slice(0, 700),
          token,
        );
      }
      return;
    }

    // Offline or search service unavailable fallback: use Ayah + personalized Sheikh offline reply
    const fallbackReply = await generatePersonalizedSheikhReply(trimmed, matched);
    if (token !== playbackTokenRef.current) return;
    setActiveReplyText(fallbackReply);
    await playAyahThenSheikh(matched, selectedReciter, fallbackReply, matched.replyAr);
  };

  const handleToggleMic = async () => {
    if (listening) {
      micControllerRef.current?.stop();
      micControllerRef.current = null;
      setListening(false);
      return;
    }

    stopAllRafiqiAudio();
    setHeardSpeech('');
    let capturedSpeech = '';

    const controller = await startTarteelMic({
      onTranscript: (text) => {
        if (!text.trim()) return;
        capturedSpeech = `${capturedSpeech ? `${capturedSpeech} ` : ''}${text}`.trim();
        setHeardSpeech(capturedSpeech);
        controller.stop();
        micControllerRef.current = null;
        setListening(false);
        void runInstantIslamicSearch(capturedSpeech);
      },
      onStateChange: (active) => {
        setListening(active);
      },
      onError: (_kind, msg) => {
        setListening(false);
        setAudioNote(msg);
      },
    });
    micControllerRef.current = controller;
  };

  return (
    <div className="space-y-4 pb-4">
      {/* Header + Comprehensive Islamic Search + Sheikh Voice Controls */}
      <section className="rounded-3xl border-2 border-[#C9A227] bg-[#050505] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
              <HeartHandshake className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#FCE38A]">
                رفيقي — البحث الديني الفوري وصوت الشيخ
              </h2>
              <p className="text-[11px] text-zinc-300">
                اسأل عن أي حديث، فتوى، تفسير آية، أو فيديو ديني — نص وصوت شيخ حقيقي في ثوانٍ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (voiceReplyEnabled) {
                stopAllRafiqiAudio();
              }
              setVoiceReplyEnabled((v) => !v);
            }}
            aria-label={voiceReplyEnabled ? 'كتم صوت الشيخ' : 'تفعيل صوت الشيخ'}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              voiceReplyEnabled
                ? 'border-[#C9A227] bg-[#C9A227]/20 text-[#FCE38A]'
                : 'border-zinc-700 bg-black text-zinc-400'
            }`}
          >
            {voiceReplyEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>
        </div>

        {!isOnline && (
          <div className="mt-3 rounded-2xl border border-[#C9A227]/60 bg-[#120E04] px-3 py-2 text-[11px] font-bold leading-relaxed text-[#FCE38A]">
            أنت بدون إنترنت الآن: نتائج البحث السابقة والـ 30 كلمة الذهبية وقراءة الآيات المحفوظة تعمل معك أوفلاين — وعند توفر النت يُجلب كل جديد فورًا.
          </div>
        )}

        {/* Category Filter Tabs */}
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {SEARCH_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = searchCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSearchCategory(cat.id)}
                className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[10px] font-bold transition ${
                  active
                    ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 bg-[#0A0904] text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{cat.labelAr}</span>
              </button>
            );
          })}
        </div>

        {/* Search + Voice Mic Bar */}
        <div className="mt-3 flex flex-col items-center rounded-2xl border border-[#C9A227]/45 bg-[#0A0904] p-3.5 text-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (userMessage.trim()) {
                const msg = userMessage;
                setUserMessage('');
                void runInstantIslamicSearch(msg);
              }
            }}
            className="flex w-full items-center gap-2"
          >
            <input
              type="text"
              value={userMessage}
              onChange={(e) => setUserMessage(e.target.value)}
              placeholder="اكتب أي حديث أو فتوى أو سؤال ديني أو فيديو..."
              className="min-h-[44px] flex-1 rounded-xl border border-[#C9A227]/60 bg-black px-3 text-xs text-white outline-none focus:border-[#FCE38A]"
            />
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={listening ? 'إيقاف المايك' : 'اسأل بصوتك'}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                listening
                  ? 'animate-pulse border-emerald-400 bg-emerald-500 text-black'
                  : 'border-[#C9A227]/70 bg-[#141004] text-[#FCE38A]'
              }`}
            >
              {listening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
            <button
              type="submit"
              disabled={searching}
              aria-label="بحث فوري في رفيقي"
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-[#FCE38A] to-[#C9A227] px-3.5 text-xs font-extrabold text-black disabled:opacity-60"
            >
              {searching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span>ابحث</span>
            </button>
          </form>

          {heardSpeech && (
            <p className="mt-2.5 rounded-xl border border-[#C9A227]/40 bg-black px-3 py-1.5 text-xs font-semibold text-[#F3D56B]">
              سؤالك: «{heardSpeech}»
            </p>
          )}
        </div>

        {/* Human Sheikh Voice Selector */}
        <div className="mt-3 space-y-2 rounded-2xl border border-[#C9A227]/45 bg-[#0A0904] p-3">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 shrink-0 text-[#C9A227]" />
            <label
              htmlFor="rafiqi-reciter-select"
              className="text-xs font-bold text-[#FCE38A]"
            >
              صوت الشيخ للرد والقراءة:
            </label>
          </div>
          <select
            id="rafiqi-reciter-select"
            value={selectedReciter}
            onChange={(e) => {
              const nextReciter = e.target.value as ReciterId;
              setSelectedReciter(nextReciter);
            }}
            className="min-h-[40px] w-full rounded-xl border border-[#C9A227]/60 bg-black px-3 text-xs font-bold text-white outline-none"
          >
            {RECITERS_30.map((r) => (
              <option key={r.id} value={r.id}>
                الشيخ {r.nameAr} — {r.styleAr}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Live Instant Search Result Card */}
      {(searching || searchResult) && (
        <section className="space-y-3 rounded-3xl border-2 border-[#FCE38A] bg-[#070501] p-4 text-white">
          {searching ? (
            <div className="flex items-center justify-center gap-2.5 py-6 text-xs font-bold text-[#FCE38A]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري البحث في المصادر الإسلامية الموثوقة...</span>
            </div>
          ) : (
            searchResult && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A227] px-3 py-1 text-xs font-extrabold text-black">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{searchResult.categoryAr}</span>
                  </span>

                  <button
                    type="button"
                    disabled={isPreparingSheikhVoice}
                    onClick={() =>
                      playSheikhReplyOnly(
                        searchResult.spokenSummaryAr ||
                          searchResult.answerAr.slice(0, 700),
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FCE38A] bg-[#141004] px-3 text-xs font-extrabold text-[#FCE38A]"
                  >
                    {isPreparingSheikhVoice ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isPlayingSheikhReply ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                    <span>
                      {isPreparingSheikhVoice
                        ? 'جاري تجهيز صوت الشيخ...'
                        : isPlayingSheikhReply
                          ? 'إيقاف الصوت'
                          : `اسمع بصوت ${activeSheikh.shortNameAr}`}
                    </span>
                  </button>
                </div>

                <h3 className="text-base font-extrabold text-[#FCE38A]">
                  {searchResult.titleAr}
                </h3>

                {searchResult.referenceTextAr && (
                  <div className="rounded-2xl border border-[#C9A227]/60 bg-black p-3.5 text-center">
                    <p className="font-quran text-base leading-[2] font-bold text-[#FCE38A]">
                      {searchResult.referenceTextAr}
                    </p>
                    {searchResult.referenceSourceAr && (
                      <p className="mt-1.5 text-[11px] font-bold text-[#C9A227]">
                        المصدر: {searchResult.referenceSourceAr}
                      </p>
                    )}
                  </div>
                )}

                <div className="rounded-2xl border border-[#C9A227]/35 bg-[#0D0A02] p-3.5 text-xs leading-loose text-zinc-100 whitespace-pre-line">
                  {searchResult.answerAr}
                </div>

                {searchResult.videoLinks.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#FCE38A]">
                      <Video className="h-4 w-4 text-[#C9A227]" />
                      <span>شروحات وفيديوهات مرئية:</span>
                    </h4>
                    <div className="space-y-1.5">
                      {searchResult.videoLinks.map((vid) => (
                        <a
                          key={vid.url}
                          href={vid.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/45 bg-black px-3 py-2 text-xs font-bold text-[#FCE38A] hover:border-[#FCE38A]"
                        >
                          <span className="truncate">{vid.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {searchResult.sourceLinks.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#C9A227]">
                      <BookOpenText className="h-4 w-4" />
                      <span>مصادر ومراجع موثوقة:</span>
                    </h4>
                    <div className="space-y-1.5">
                      {searchResult.sourceLinks.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#0A0904] px-3 py-2 text-[11px] font-semibold text-zinc-200 hover:border-[#C9A227]"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#C9A227]" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {audioNote && (
                  <p className="text-[11px] font-semibold text-[#C9A227]">
                    {audioNote}
                  </p>
                )}
              </>
            )
          )}
        </section>
      )}

      {/* Recent Offline Saved Searches */}
      {recentSearches.length > 0 && (
        <section className="space-y-2 rounded-3xl border border-[#C9A227]/60 bg-[#060502] p-3.5 text-white">
          <p className="text-xs font-bold text-[#FCE38A]">
            أبحاث محفوظة (تعمل بدون نت):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recentSearches.slice(0, 6).map((item) => (
              <button
                key={item.query}
                type="button"
                onClick={() => {
                  setSearchResult(item);
                  if (voiceReplyEnabled) {
                    playSheikhReplyOnly(
                      item.spokenSummaryAr || item.answerAr.slice(0, 700),
                    );
                  }
                }}
                className="rounded-xl border border-[#C9A227]/45 bg-[#0D0A04] px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-[#FCE38A]"
              >
                {item.titleAr}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Active Reply & Dedicated Ayah Card */}
      <section className="space-y-3 rounded-3xl border-2 border-[#C9A227] bg-[#070501] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A227] px-3 py-1 text-xs font-extrabold text-black">
            <Sparkles className="h-3.5 w-3.5" />
            <span>كلمة: {activeWord.wordAr}</span>
          </span>
          <span className="text-[11px] font-bold text-[#FCE38A]">
            {activeWord.surahNameAr} · الآية{' '}
            {toArabicDigits(activeWord.ayahNumber)}
          </span>
        </div>

        <div className="rounded-2xl border-2 border-[#C9A227] bg-black p-4 text-center">
          <p className="font-quran text-xl leading-[2.2] font-bold text-[#FCE38A]">
            {activeWord.ayahTextAr}
          </p>

          <p className="mt-3 rounded-2xl border border-[#C9A227]/35 bg-[#0D0A02] p-3 text-xs leading-relaxed text-zinc-100">
            «{activeReplyText}»
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={togglePlayPauseAyah}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#C9A227] px-4 text-xs font-extrabold text-black"
            >
              {isPlayingAyah ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>
                {isPlayingAyah
                  ? 'إيقاف التلاوة'
                  : `اسمع الآية بصوت ${activeSheikh.shortNameAr} ثم رد الشيخ`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => playSheikhReplyOnly(activeReplyText)}
              disabled={isPreparingSheikhVoice}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#C9A227] bg-[#120E04] px-3 text-xs font-bold text-[#FCE38A] disabled:opacity-70"
            >
              {isPreparingSheikhVoice ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlayingSheikhReply ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
              <span>
                {isPreparingSheikhVoice
                  ? 'جاري تجهيز صوت الشيخ...'
                  : isPlayingSheikhReply
                    ? 'إيقاف صوت الشيخ'
                    : 'اسمع تعليق الشيخ'}
              </span>
            </button>
          </div>

          {(isPlayingAyah || isPreparingSheikhVoice || isPlayingSheikhReply) && (
            <p className="mt-2.5 rounded-xl border border-[#C9A227]/40 bg-[#120E04] px-3 py-1.5 text-[11px] font-bold text-[#FCE38A]">
              {isPlayingAyah
                ? 'جاري تلاوة الآية الآن — سيتحدث الشيخ وفق الآية فور انتهائها...'
                : isPreparingSheikhVoice
                  ? 'انتهت الآية — جاري تجهيز صوت الشيخ الحقيقي...'
                  : 'الشيخ يحدثك الآن بصوته الطبيعي'}
            </p>
          )}

          {audioNote && !searchResult && (
            <p className="mt-2 text-[11px] font-semibold text-[#C9A227]">
              {audioNote}
            </p>
          )}
        </div>
      </section>

      {/* 30 Golden Words Grid (Offline Ready) */}
      <section className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#FCE38A]">
            الـ 30 كلمة في رفيقي (بدون نت) — اضغط لسماع الآية ثم حديث الشيخ
          </h3>
          <span className="font-mono-num text-xs font-bold text-[#C9A227]">
            {toArabicDigits(RAFIQI_WORDS_30.length)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {RAFIQI_WORDS_30.map((entry) => {
            const isSelected = activeWord.id === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => handleSelectWord(entry)}
                className={`flex min-h-[46px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition-colors ${
                  isSelected
                    ? 'border-2 border-[#C9A227] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/45 bg-slate-50/70 text-slate-900 hover:border-[#C9A227] dark:bg-[#0A0904] dark:text-white'
                }`}
              >
                <span className="text-xs font-extrabold">{entry.wordAr}</span>
                <span
                  className={`mt-0.5 text-[9px] font-bold ${
                    isSelected ? 'text-black/80' : 'text-[#C9A227]'
                  }`}
                >
                  {entry.surahNameAr}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
