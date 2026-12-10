import React, {useEffect, useRef, useState} from 'react';
import {
  BookOpenText,
  ExternalLink,
  HeartHandshake,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Search,
  Sparkles,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {getReciterById} from '../data/reciters';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {ReciterId} from '../types';
import {
  RafiqiSearchResult,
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

export const RafiqiView: React.FC<RafiqiViewProps> = ({preferredReciter}) => {
  const isOnline = useOnlineStatus();
  const [userMessage, setUserMessage] = useState('');
  const [heardSpeech, setHeardSpeech] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<RafiqiSearchResult | null>(
    null,
  );
  const [listening, setListening] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [isPreparingVoice, setIsPreparingVoice] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const micControllerRef = useRef<TarteelMicController | null>(null);
  const playbackTokenRef = useRef<number>(0);

  const activeSheikh = getReciterById(preferredReciter || 'alafasy');

  const stopVoicePlayback = () => {
    playbackTokenRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingVoice(false);
    setIsPreparingVoice(false);
  };

  useEffect(() => {
    return () => {
      stopVoicePlayback();
      micControllerRef.current?.stop();
      micControllerRef.current = null;
    };
  }, []);

  const playSheikhHumanVoice = async (
    textToSpeak: string,
    token: number,
  ): Promise<void> => {
    const cleanText = textToSpeak.trim();
    if (!cleanText || token !== playbackTokenRef.current) return;

    setIsPreparingVoice(true);
    setStatusNote(null);

    const wavUrl = await resolveSheikhHumanVoiceUrl(
      cleanText,
      activeSheikh.id,
      activeSheikh.nameAr,
    );
    setIsPreparingVoice(false);

    if (token !== playbackTokenRef.current) return;
    if (!wavUrl) {
      setStatusNote(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'أنت بدون إنترنت — لم يُحفظ الصوت لهذه النتيجة بعد، يمكنك قراءة الإجابة أعلاه'
          : 'تعذر تشغيل الصوت حاليًا — يمكنك إعادة المحاولة',
      );
      return;
    }

    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.src = wavUrl;

    setIsPlayingVoice(true);
    audio.onended = () => {
      setIsPlayingVoice(false);
    };
    audio.onerror = () => {
      setIsPlayingVoice(false);
      setStatusNote('تعذر تشغيل الصوت حاليًا');
    };

    try {
      await audio.play();
    } catch {
      setIsPlayingVoice(false);
    }
  };

  const togglePlayResultVoice = (textToSpeak: string) => {
    if (isPlayingVoice || isPreparingVoice) {
      stopVoicePlayback();
      return;
    }
    stopVoicePlayback();
    const token = playbackTokenRef.current;
    void playSheikhHumanVoice(textToSpeak, token);
  };

  const runReligiousSearch = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;

    stopVoicePlayback();
    const token = playbackTokenRef.current;
    setHeardSpeech(trimmed);
    setStatusNote(null);
    setSearching(true);

    const result = await searchRafiqiIslamicKnowledge(trimmed, 'all');
    if (token !== playbackTokenRef.current) {
      setSearching(false);
      return;
    }
    setSearching(false);

    if (!result) {
      setSearchResult(null);
      setStatusNote(
        isOnline
          ? 'تعذر إتمام البحث الديني الآن، حاول مرة أخرى بعد لحظة'
          : 'أنت بدون إنترنت ولم يُحفظ هذا البحث من قبل — اتصل بالإنترنت للبحث',
      );
      return;
    }

    setSearchResult(result);

    if (voiceReplyEnabled) {
      await playSheikhHumanVoice(
        result.spokenSummaryAr || result.answerAr.slice(0, 700),
        token,
      );
    }
  };

  const handleToggleMic = async () => {
    if (listening) {
      micControllerRef.current?.stop();
      micControllerRef.current = null;
      setListening(false);
      return;
    }

    stopVoicePlayback();
    setHeardSpeech('');
    setStatusNote(null);
    let capturedSpeech = '';

    const controller = await startTarteelMic({
      onTranscript: (text) => {
        if (!text.trim()) return;
        capturedSpeech = `${capturedSpeech ? `${capturedSpeech} ` : ''}${text}`.trim();
        setHeardSpeech(capturedSpeech);
        controller.stop();
        micControllerRef.current = null;
        setListening(false);
        void runReligiousSearch(capturedSpeech);
      },
      onStateChange: (active) => {
        setListening(active);
      },
      onError: (_kind, msg) => {
        setListening(false);
        setStatusNote(msg);
      },
    });
    micControllerRef.current = controller;
  };

  return (
    <div className="space-y-4 pb-4">
      {/* Pure Voice & Text Religious Search Card */}
      <section className="rounded-3xl border-2 border-[#C9A227] bg-[#050505] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
              <HeartHandshake className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#FCE38A]">
                رفيقي — البحث الديني بالصوت والكتابة
              </h2>
              <p className="text-[11px] text-zinc-300">
                اسأل في الدين فقط (آية، حديث، فتوى، أو فيديو ديني) — نص وصوت
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (voiceReplyEnabled) {
                stopVoicePlayback();
              }
              setVoiceReplyEnabled((v) => !v);
            }}
            aria-label={voiceReplyEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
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

        {/* Voice Mic + Text Search Input */}
        <div className="mt-3.5 rounded-2xl border border-[#C9A227]/45 bg-[#0A0904] p-3.5 text-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (userMessage.trim()) {
                const msg = userMessage;
                setUserMessage('');
                void runReligiousSearch(msg);
              }
            }}
            className="flex w-full items-center gap-2"
          >
            <input
              type="text"
              value={userMessage}
              onChange={(e) => setUserMessage(e.target.value)}
              placeholder="ابحث بصوتك أو اكتب أي سؤال في الدين..."
              className="min-h-[46px] flex-1 rounded-xl border border-[#C9A227]/60 bg-black px-3 text-xs text-white outline-none focus:border-[#FCE38A]"
            />
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={listening ? 'إيقاف المايك' : 'ابحث بصوتك'}
              className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border transition ${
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
              aria-label="ابحث الآن"
              className="flex h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-[#FCE38A] to-[#C9A227] px-3.5 text-xs font-extrabold text-black disabled:opacity-60"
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
              طلبك: «{heardSpeech}»
            </p>
          )}
        </div>
      </section>

      {/* Live Search Result Card */}
      {(searching || searchResult) && (
        <section className="space-y-3 rounded-3xl border-2 border-[#FCE38A] bg-[#070501] p-4 text-white">
          {searching ? (
            <div className="flex items-center justify-center gap-2.5 py-8 text-xs font-bold text-[#FCE38A]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري البحث في الدين وتجهيز الرد بالصوت...</span>
            </div>
          ) : (
            searchResult && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold ${
                      searchResult.isReligious === false
                        ? 'bg-rose-500/20 text-rose-200 border border-rose-500/60'
                        : 'bg-[#C9A227] text-black'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{searchResult.categoryAr}</span>
                  </span>

                  <button
                    type="button"
                    disabled={isPreparingVoice}
                    onClick={() =>
                      togglePlayResultVoice(
                        searchResult.spokenSummaryAr ||
                          searchResult.answerAr.slice(0, 700),
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FCE38A] bg-[#141004] px-3 text-xs font-extrabold text-[#FCE38A]"
                  >
                    {isPreparingVoice ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isPlayingVoice ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                    <span>
                      {isPreparingVoice
                        ? 'جاري تجهيز الصوت...'
                        : isPlayingVoice
                          ? 'إيقاف الصوت'
                          : 'اسمع بالصوت'}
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

                <div className="rounded-2xl border border-[#C9A227]/35 bg-[#0D0A02] p-3.5 text-xs leading-loose whitespace-pre-line text-zinc-100">
                  {searchResult.answerAr}
                </div>

                {searchResult.videoLinks.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#FCE38A]">
                      <Video className="h-4 w-4 text-[#C9A227]" />
                      <span>الفيديو المطلوب:</span>
                    </h4>
                    <div className="space-y-1.5">
                      {searchResult.videoLinks.map((vid) => (
                        <a
                          key={vid.url}
                          href={vid.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#C9A227]/45 bg-black px-3 py-2.5 text-xs font-bold text-[#FCE38A] hover:border-[#FCE38A]"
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
                      <span>مصادر شرعية:</span>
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
              </>
            )
          )}
        </section>
      )}

      {statusNote && (
        <p className="rounded-2xl border border-[#C9A227]/45 bg-[#100C03] px-3.5 py-2.5 text-xs font-bold text-[#FCE38A]">
          {statusNote}
        </p>
      )}
    </div>
  );
};
