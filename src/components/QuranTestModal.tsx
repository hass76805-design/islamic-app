import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Clock,
  List,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import {LastReadPosition} from '../App';
import {getAyahAudioUrl, getReciterById, RECITERS_30} from '../data/reciters';
import {
  CompactAyah,
  CompactSurah,
  MemorizationTestResult,
  ReciterId,
} from '../types';
import {useHardwareBack} from '../utils/backNavigation';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';
import {
  playSheikhSingleWord,
  stopSheikhWordPlayback,
} from '../utils/sheikhWordAudio';

interface AyahEntry {
  surah: CompactSurah;
  ayah: CompactAyah;
}

interface QuranTestModalProps {
  entries: AyahEntry[];
  allSurahs?: CompactSurah[] | null;
  initialSurahNumber?: number;
  initialAyahNumber?: number;
  currentPage: number;
  lastRead?: LastReadPosition;
  onUpdateLastRead?: (
    surahNumber: number,
    ayahNumber: number,
    page: number,
  ) => void;
  history: MemorizationTestResult[];
  preferredReciter?: ReciterId;
  onSaveResult: (res: MemorizationTestResult, ayahNumber?: number) => void;
  onClose: () => void;
}

interface MistakeLog {
  ayahNumber: number;
  expectedWord: string;
  spokenWord: string;
  hint: string | null;
}

// 1. Strict Cleaning Function as requested:
// - Remove diacritics
// - Remove hamzas and make them alif ([أإآٱ] -> 'ا')
// - Convert ta' marbutah and ta' to ha' ([ةت] -> 'ه') so "زلزلت" and "زلزله" are considered one.
function cleanArabicText(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ةت]/g, 'ه')
    .trim();
}

function toArabicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((d) => digits[Number(d)] ?? d)
    .join('');
}

function formatTimerMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const QuranTestModal: React.FC<QuranTestModalProps> = ({
  entries,
  allSurahs,
  initialSurahNumber = 1,
  initialAyahNumber = 1,
  currentPage,
  lastRead,
  onUpdateLastRead,
  history,
  preferredReciter = 'alafasy',
  onSaveResult,
  onClose,
}) => {
  const isOnline = useOnlineStatus();
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(() => {
    if (initialSurahNumber && initialSurahNumber > 1) {
      return initialSurahNumber;
    }
    try {
      const saved = window.localStorage.getItem('alzahabi_last_test_position');
      if (saved) {
        const parsed = JSON.parse(saved) as {surah?: number};
        if (parsed.surah && parsed.surah >= 1 && parsed.surah <= 114) {
          return parsed.surah;
        }
      }
    } catch {}
    return lastRead?.surahNumber || initialSurahNumber || 1;
  });

  const [startAyahNum, setStartAyahNum] = useState<number>(() => {
    if (initialSurahNumber && initialSurahNumber > 1) {
      return initialAyahNumber || 1;
    }
    try {
      const saved = window.localStorage.getItem('alzahabi_last_test_position');
      if (saved) {
        const parsed = JSON.parse(saved) as {ayah?: number};
        if (parsed.ayah && parsed.ayah >= 1) {
          return parsed.ayah;
        }
      }
    } catch {}
    return lastRead?.ayahNumber || initialAyahNumber || 1;
  });

  const [indexModalOpen, setIndexModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [surahSearchInput, setSurahSearchInput] = useState('');
  const [ayahSearchInput, setAyahSearchInput] = useState('');

  const [correctionSheikh, setCorrectionSheikh] = useState<ReciterId>(() => {
    try {
      const saved = window.localStorage.getItem('alzahabi_test_sheikh') as ReciterId | null;
      if (saved && RECITERS_30.some((r) => r.id === saved)) {
        return saved;
      }
    } catch {}
    return preferredReciter || 'alafasy';
  });
  const [sheikhModalOpen, setSheikhModalOpen] = useState(false);
  const [isPlayingCorrection, setIsPlayingCorrection] = useState(false);
  const [correctingNotice, setCorrectingNotice] = useState<string | null>(null);
  const [correctionDetail, setCorrectionDetail] = useState<{
    ayahNumber: number;
    expectedWord: string;
    spokenWord?: string;
    hint?: string | null;
    sheikhNameAr: string;
  } | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const selectCorrectionSheikh = useCallback((id: ReciterId) => {
    setCorrectionSheikh(id);
    try {
      window.localStorage.setItem('alzahabi_test_sheikh', id);
    } catch {}
  }, []);

  const activeEntries = useMemo<AyahEntry[]>(() => {
    if (allSurahs && allSurahs.length > 0) {
      const targetSurah =
        allSurahs.find((s) => s.n === selectedSurahNum) || allSurahs[0];
      const clampedStart = Math.max(
        1,
        Math.min(targetSurah.ayahs.length, startAyahNum),
      );
      const startIndex = targetSurah.ayahs.findIndex(
        (a) => a.n === clampedStart,
      );
      const idx = startIndex >= 0 ? startIndex : 0;
      return targetSurah.ayahs.slice(idx).map((ayah) => ({
        surah: targetSurah,
        ayah,
      }));
    }
    return entries;
  }, [allSurahs, selectedSurahNum, startAyahNum, entries]);

  const currentSurahObj = useMemo(() => {
    if (allSurahs && allSurahs.length > 0) {
      return allSurahs.find((s) => s.n === selectedSurahNum) || allSurahs[0];
    }
    return entries[0]?.surah;
  }, [allSurahs, selectedSurahNum, entries]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'alzahabi_last_test_position',
        JSON.stringify({surah: selectedSurahNum, ayah: startAyahNum}),
      );
    } catch {}
    const targetPage = activeEntries[0]?.ayah.p || currentPage;
    onUpdateLastRead?.(selectedSurahNum, startAyahNum, targetPage);
  }, [selectedSurahNum, startAyahNum, activeEntries, currentPage, onUpdateLastRead]);

  // Prepared ayahs with tokenized words and strict cleaned forms
  const preparedAyahs = useMemo(() => {
    return activeEntries.map((entry) => {
      let text = entry.ayah.t.replace(/[\uFEFF\u200B-\u200D]/g, '').trim();
      const rawWords = text.split(/\s+/).filter(Boolean);
      const tokens = rawWords.map((raw) => ({
        raw,
        cleaned: cleanArabicText(raw),
      }));
      return {
        ...entry,
        tokens,
      };
    });
  }, [activeEntries]);

  // Flat array of all expected words in the test passage for strict sequential index matching
  const flatExpectedWords = useMemo(() => {
    const list: Array<{
      ayahIdx: number;
      wordIdx: number;
      raw: string;
      cleaned: string;
      ayahNumber: number;
      key: string;
    }> = [];
    preparedAyahs.forEach((entry, aIdx) => {
      entry.tokens.forEach((tok, wIdx) => {
        list.push({
          ayahIdx: aIdx,
          wordIdx: wIdx,
          raw: tok.raw,
          cleaned: tok.cleaned,
          ayahNumber: entry.ayah.n,
          key: `${aIdx}-${wIdx}`,
        });
      });
    });
    return list;
  }, [preparedAyahs]);

  const [tasmeeStarted, setTasmeeStarted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [wordStatuses, setWordStatuses] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [mistakes, setMistakes] = useState<MistakeLog[]>([]);
  const [finishedScore, setFinishedScore] = useState<number | null>(null);
  const [completedAllSurah, setCompletedAllSurah] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [listening, setListening] = useState(false);
  const [isSpeakingNow, setIsSpeakingNow] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('جاري الاستماع...');
  const [micError, setMicError] = useState<string | null>(null);

  useHardwareBack(true, onClose);
  useHardwareBack(indexModalOpen, () => setIndexModalOpen(false));
  useHardwareBack(searchModalOpen, () => setSearchModalOpen(false));
  useHardwareBack(sheikhModalOpen, () => setSheikhModalOpen(false));

  const recognitionRef = useRef<any>(null);
  const listeningRef = useRef(false);
  const pausedByUserRef = useRef(false);

  const finishTest = useCallback(
    (
      finalMistakes: MistakeLog[],
      finalStatuses: Record<string, 'correct' | 'wrong'>,
    ) => {
      pausedByUserRef.current = true;
      setIsPaused(true);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      setListening(false);

      const totalWords = flatExpectedWords.length;
      const correctCount = Object.values(finalStatuses).filter((v) => v === 'correct').length;
      const denominator = Math.max(1, totalWords);
      const score = Math.max(0, Math.min(100, Math.round((correctCount / denominator) * 100)));
      setFinishedScore(score);

      const firstSurah = preparedAyahs[0]?.surah;
      const resolvedPage = preparedAyahs[0]?.ayah.p || currentPage;
      if (firstSurah) {
        onSaveResult(
          {
            id: `res_${Date.now()}`,
            surahNumber: firstSurah.n,
            surahName: firstSurah.name,
            page: resolvedPage,
            score,
            totalWords,
            mistakesCount: finalMistakes.length,
            hintsUsed: 0,
            date: new Date().toLocaleDateString('ar-EG'),
          },
          preparedAyahs[0]?.ayah.n || 1,
        );
      }
    },
    [currentPage, flatExpectedWords.length, onSaveResult, preparedAyahs],
  );

  // 1 & 2 & 3 & 4. Speech Recognition & Strict Matching Implementation
  const startSpeechRecognition = useCallback(() => {
    setMicError(null);
    pausedByUserRef.current = false;
    setIsPaused(false);

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setMicError('متصفحك لا يدعم التعرف الصوتي (webkitSpeechRecognition). يرجى استخدام متصفح حديث.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = 'ar-SA';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onaudiostart = () => {
      setIsSpeakingNow(true);
      setListening(true);
      listeningRef.current = true;
      setStatusMessage('بيسمعك...');
    };

    recognition.onresult = (event: any) => {
      if (pausedByUserRef.current || finishedScore !== null) return;

      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += ' ' + transcript;
        } else {
          interim += ' ' + transcript;
        }
      }

      // As soon as interim or final results come out, display them instantly - do not wait for final
      const fullUtterance = (final + ' ' + interim).trim();
      if (!fullUtterance) return;

      const spokenWords = fullUtterance.split(/\s+/).filter(Boolean);
      if (spokenWords.length === 0) return;

      // Process strictly word by word
      setWordStatuses((prevStatuses) => {
        let curIdx = currentIndex;
        const nextStatuses = {...prevStatuses};
        let nextMistakes = [...mistakes];
        let statusUpdated = false;

        for (const spokenRaw of spokenWords) {
          if (curIdx >= flatExpectedWords.length) break;

          const cleanedSpoken = cleanArabicText(spokenRaw);
          if (!cleanedSpoken) continue;

          const expectedObj = flatExpectedWords[curIdx];
          if (!expectedObj) break;

          // 3. Strict Matching:
          if (cleanedSpoken === expectedObj.cleaned) {
            // Spoken word == expected[index] -> green + index++ + continue
            if (nextStatuses[expectedObj.key] !== 'correct') {
              nextStatuses[expectedObj.key] = 'correct';
              statusUpdated = true;
            }
            curIdx++;
            setStatusMessage('بيسمعك...');
          } else {
            // Check if word spoken is present anywhere in the passage
            const foundInPassage = flatExpectedWords.some(
              (item) => item.cleaned === cleanedSpoken,
            );

            if (!foundInPassage) {
              // Word is NOT in the passage at all -> discard immediately, do not show, do not advance index, show "مش من المقطع"
              setStatusMessage('مش من المقطع');
            } else {
              // Word is in passage but doesn't match expected[index] -> red immediately + navigator.vibrate(100) + do NOT advance index + wait
              if (nextStatuses[expectedObj.key] !== 'wrong') {
                nextStatuses[expectedObj.key] = 'wrong';
                statusUpdated = true;
                try {
                  if (typeof navigator !== 'undefined' && navigator.vibrate) {
                    navigator.vibrate(100);
                  }
                } catch {}

                const errLog: MistakeLog = {
                  ayahNumber: expectedObj.ayahNumber,
                  expectedWord: expectedObj.raw,
                  spokenWord: spokenRaw,
                  hint: 'خطأ في النطق — استمر في نطق الكلمة الصحيحة',
                };
                nextMistakes.push(errLog);
                setMistakes(nextMistakes);
              }
              setStatusMessage(`خطأ! المطلوب: "${expectedObj.raw}"`);
              // Stop processing further spoken words until this word is corrected
              break;
            }
          }
        }

        if (curIdx !== currentIndex) {
          setCurrentIndex(curIdx);
        }
        if (curIdx >= flatExpectedWords.length) {
          setCompletedAllSurah(true);
        }

        return statusUpdated ? nextStatuses : prevStatuses;
      });
    };

    recognition.onerror = (e: any) => {
      // Silence timeout = 1500ms / silent handling: do not stop, auto restart
      if (e?.error === 'no-speech' || e?.error === 'aborted') {
        return;
      }
      setMicError(`خطأ في الميكروفون: ${e?.error || 'unknown'}`);
    };

    recognition.onend = () => {
      setIsSpeakingNow(false);
      if (listeningRef.current && !pausedByUserRef.current && finishedScore === null) {
        try {
          recognition.start();
        } catch {}
      } else {
        setListening(false);
      }
    };

    try {
      recognition.start();
      recognitionRef.current = recognition;
      setListening(true);
      listeningRef.current = true;
    } catch (err: any) {
      setMicError('تعذر بدء التعرف الصوتي. يرجى السماح باستخدام الميكروفون.');
    }
  }, [currentIndex, finishedScore, flatExpectedWords, mistakes]);

  const handleStartTest = () => {
    setTasmeeStarted(true);
    setCurrentIndex(0);
    setWordStatuses({});
    setMistakes([]);
    setFinishedScore(null);
    setCompletedAllSurah(false);
    startSpeechRecognition();
  };

  const handleTogglePauseResume = () => {
    if (!isPaused) {
      pausedByUserRef.current = true;
      listeningRef.current = false;
      setIsPaused(true);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      setListening(false);
      setIsSpeakingNow(false);
      setStatusMessage('متوقف مؤقتاً');
    } else {
      pausedByUserRef.current = false;
      setIsPaused(false);
      startSpeechRecognition();
    }
  };

  const resetTest = () => {
    pausedByUserRef.current = true;
    listeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setListening(false);
    setIsSpeakingNow(false);
    setTasmeeStarted(false);
    setIsPaused(false);
    setCurrentIndex(0);
    setWordStatuses({});
    setMistakes([]);
    setFinishedScore(null);
    setCompletedAllSurah(false);
    setElapsedSec(0);
    setStatusMessage('جاري الاستماع...');
  };

  useEffect(() => {
    if (!tasmeeStarted || isPaused || finishedScore !== null) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [tasmeeStarted, isPaused, finishedScore]);

  useEffect(() => {
    return () => {
      listeningRef.current = false;
      pausedByUserRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const selectSurahById = (surahId: number) => {
    setSelectedSurahNum(surahId);
    setStartAyahNum(1);
    setIndexModalOpen(false);
    setSurahSearchInput('');
    resetTest();
  };

  const goNextPassage = () => {
    if (allSurahs && selectedSurahNum < 114) {
      setSelectedSurahNum(selectedSurahNum + 1);
      setStartAyahNum(1);
    } else {
      setSelectedSurahNum(1);
      setStartAyahNum(1);
    }
    resetTest();
  };

  const activeSheikhObj = getReciterById(correctionSheikh);
  const coreFourSheikhs = useMemo(
    () =>
      (['alafasy', 'husary', 'minshawi', 'abdulbasit', 'muaiqly'] as ReciterId[]).map((id) =>
        getReciterById(id),
      ),
    [],
  );
  const otherSheikhs = useMemo(
    () =>
      RECITERS_30.filter(
        (r) => !['husary', 'minshawi', 'abdulbasit', 'muaiqly'].includes(r.id),
      ),
    [],
  );

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-y-auto bg-[#000000] text-white"
    >
      {/* FIXED COMPACT TOP HEADER */}
      <header className="flex shrink-0 items-center justify-between gap-1.5 border-b border-[#C9A227]/40 bg-[#050401] px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="العودة"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/75 text-[#FCE38A]"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h2 className="font-quran truncate text-sm font-bold text-[#FCE38A]">
              {currentSurahObj?.name || 'سورة الفاتحة'}
            </h2>
            <p className="text-[10px] font-bold text-[#C9A227]">
              من الآية {toArabicDigits(startAyahNum)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="font-mono-num flex items-center gap-1 rounded-xl border border-[#C9A227]/55 bg-[#0D0A02] px-2.5 py-1.5 text-[11px] font-bold text-[#F3D56B]">
            <Clock className="h-3 w-3 text-[#C9A227]" />
            <span>{formatTimerMMSS(elapsedSec)}</span>
          </div>

          {allSurahs && allSurahs.length > 0 && finishedScore === null && (
            <>
              <button
                type="button"
                onClick={() => setIndexModalOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#C9A227] bg-[#120E04] px-2.5 py-1 text-[11px] font-bold text-[#FCE38A]"
              >
                <List className="h-3.5 w-3.5 text-[#C9A227]" />
                <span>فهرس</span>
              </button>

              <button
                type="button"
                onClick={() => setSearchModalOpen(true)}
                aria-label="بحث عن الآية"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#C9A227] bg-[#120E04] px-2.5 py-1 text-[11px] font-bold text-[#FCE38A]"
              >
                <Search className="h-3.5 w-3.5 text-[#C9A227]" />
                <span>بحث</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* TOP ACTION BUTTONS: تغيير الشيخ + الشيخ يصححلي */}
      {finishedScore === null && (
        <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-[#C9A227]/45 bg-[#080602] px-3 py-2">
          <button
            type="button"
            onClick={() => setSheikhModalOpen(true)}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#C9A227] bg-[#120E04] px-2.5 py-1.5 text-xs font-bold text-[#FCE38A]"
          >
            <UserCheck className="h-4 w-4 shrink-0 text-[#C9A227]" />
            <span className="truncate">
              تغيير الشيخ ({activeSheikhObj.shortNameAr})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const activeEntry = preparedAyahs[0];
              if (activeEntry) {
                setIsPlayingCorrection(true);
                setCorrectingNotice(`استماع لتلاوة الآية ${toArabicDigits(activeEntry.ayah.n)} بصوت الشيخ ${activeSheikhObj.shortNameAr}`);
                const audioUrl = getAyahAudioUrl(correctionSheikh, activeEntry.surah.n, activeEntry.ayah.n);
                if (!audioRef.current) audioRef.current = new Audio();
                void resolveOfflinePlayableUrl(audioUrl).then((pUrl) => {
                  if (!audioRef.current) return;
                  audioRef.current.src = pUrl;
                  audioRef.current.onended = () => {
                    setIsPlayingCorrection(false);
                    setCorrectingNotice(null);
                  };
                  audioRef.current.play().catch(() => {
                    setIsPlayingCorrection(false);
                    setCorrectingNotice(null);
                  });
                });
              }
            }}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#C9A227] bg-[#C9A227]/18 px-2.5 py-1.5 text-xs font-extrabold text-[#FCE38A]"
          >
            {isPlayingCorrection ? (
              <Pause className="h-4 w-4 shrink-0 text-[#C9A227]" />
            ) : (
              <Volume2 className="h-4 w-4 shrink-0 text-[#C9A227]" />
            )}
            <span className="truncate">الشيخ يصححلي</span>
          </button>
        </div>
      )}

      {/* FULL-SCREEN STEADY TEST BOX */}
      <div className="m-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-[#040301]">
        {finishedScore !== null ? (
          /* RESULTS SCREEN */
          <div className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto touch-pan-y p-5">
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#C9A227] bg-[#C9A227]/15">
                  <Award className="h-8 w-8 text-[#FCE38A]" />
                </div>
                <p className="mt-2 text-xs font-bold text-[#C9A227]">
                  نتيجة اختبار الحفظ — {currentSurahObj?.name}
                </p>
                <p className="font-mono-num mt-1 text-5xl font-bold text-[#F3D56B]">
                  {finishedScore}%
                </p>
              </div>

              {/* Summary of mistakes */}
              <div className="rounded-2xl border border-[#C9A227]/40 bg-[#0B0802] p-4 text-right">
                <h3 className="text-xs font-bold text-[#FCE38A]">
                  ملخص الأخطاء ({toArabicDigits(mistakes.length)} خطأ):
                </h3>
                {mistakes.length === 0 ? (
                  <p className="mt-2 text-xs font-bold text-emerald-400">
                    ما شاء الله! إتقان تام بدون أي أخطاء.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {mistakes.map((m, idx) => (
                      <div
                        key={`err-${idx}`}
                        className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-2.5 text-xs text-rose-300"
                      >
                        <p>
                          الآية {toArabicDigits(m.ayahNumber)}: الكلمة الصحيحة «<span className="font-bold text-emerald-300">{m.expectedWord}</span>»
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 grid shrink-0 grid-cols-2 gap-3 pt-3">
              <button
                type="button"
                onClick={resetTest}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border-2 border-[#C9A227] bg-black text-sm font-bold text-[#F3D56B]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>إعادة الاختبار</span>
              </button>
              <button
                type="button"
                onClick={goNextPassage}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#C9A227] text-sm font-extrabold text-black"
              >
                <Sparkles className="h-4 w-4" />
                <span>السورة التالية</span>
              </button>
            </div>
          </div>
        ) : !tasmeeStarted ? (
          /* PRE-START SCREEN */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/35 bg-[#0A0802] px-4 py-3">
              <span className="font-quran text-lg font-bold text-[#FCE38A]">
                {currentSurahObj?.name || 'سورة الفاتحة'}
              </span>
              <span className="text-[11px] font-bold text-[#C9A227]">
                {toArabicDigits(preparedAyahs.length)} آية جاهزة للتسميع
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto touch-pan-y p-5">
              {!isOnline && (
                <p className="mb-3 rounded-xl border border-[#C9A227]/55 bg-[#120E04] px-3 py-2 text-center text-[11px] font-bold text-[#FCE38A]">
                  ملاحظة أوفلاين: التعرف الصوتي يعمل بمتصفحك.
                </p>
              )}

              {/* 4. Display: All words hidden initially with blur or dots */}
              <div
                dir="rtl"
                className="flex flex-wrap items-center justify-start gap-x-3 gap-y-4 rounded-2xl border border-[#C9A227]/40 bg-[#080602] p-5"
              >
                {preparedAyahs.map((entry) => (
                  <span
                    key={`pre-ayah-${entry.ayah.id}`}
                    className="inline-flex items-center gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-4 w-16 rounded border-b border-dashed border-[#C9A227]/30"
                    />
                    <span
                      aria-label={`الآية ${entry.ayah.n}`}
                      className="font-mono-num inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#C9A227] bg-[#161103] text-xs font-extrabold text-[#FCE38A] shadow-[0_0_10px_rgba(201,162,39,0.22)]"
                    >
                      {toArabicDigits(entry.ayah.n)}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="shrink-0 space-y-2 border-t border-[#C9A227]/45 bg-[#080602] px-5 py-4 text-center">
              <button
                type="button"
                onClick={handleStartTest}
                className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#FCE38A] bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-5 text-base font-extrabold text-black shadow-[0_0_28px_rgba(201,162,39,0.45)] active:scale-[0.98]"
              >
                <Mic className="h-5 w-5 stroke-[2.5]" />
                <span>ابدأ القراءة والتسميع</span>
              </button>
              <p className="text-[11px] font-semibold text-zinc-400">
                اضغط للبدء وسيعمل التعرف الصوتي اللحظي بدقة وصارمة
              </p>
            </div>
          </div>
        ) : (
          /* ACTIVE RECITATION SCREEN */
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Top Status Strip: 4. Indicator "بيسمعك..." moving with voice */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/35 bg-[#0A0802] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold">
                <span className={`h-2.5 w-2.5 rounded-full ${isSpeakingNow ? 'bg-emerald-400 animate-ping' : 'bg-emerald-500'}`} />
                <span className="text-[12px] font-extrabold text-emerald-400">
                  {statusMessage}
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono-num text-xs font-bold text-[#C9A227]">
                <span>الكلمات الصحيحة: {toArabicDigits(Object.values(wordStatuses).filter((v) => v === 'correct').length)} / {toArabicDigits(flatExpectedWords.length)}</span>
              </div>
            </div>

            {/* Mushaf Word Stream Display */}
            <div className="min-h-0 flex-1 overflow-y-auto touch-pan-y p-4">
              <div className="rounded-2xl border border-[#C9A227]/45 bg-[#080602] p-5 shadow-inner">
                <div className="mb-4 border-b border-[#C9A227]/30 pb-2 text-center">
                  <span className="font-quran text-lg font-bold text-[#FCE38A]">
                    {currentSurahObj?.name}
                  </span>
                </div>

                {/* 4. Display: All words hidden initially by default, correct appear green, incorrect appear red, unspoken remain hidden */}
                <div
                  dir="rtl"
                  className="font-quran flex flex-wrap items-center gap-x-2.5 gap-y-3.5 text-[26px] leading-[2.2] text-white sm:text-[28px]"
                >
                  {preparedAyahs.map((entry, aIdx) => (
                    <React.Fragment key={`ayah-group-${entry.ayah.id}`}>
                      {entry.tokens.map((tok, wIdx) => {
                        const key = `${aIdx}-${wIdx}`;
                        const status = wordStatuses[key];

                        if (status === 'correct') {
                          return (
                            <span
                              key={key}
                              className="font-bold text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.4)]"
                            >
                              {tok.raw}
                            </span>
                          );
                        }

                        if (status === 'wrong') {
                          return (
                            <span
                              key={key}
                              className="rounded-xl border border-rose-500 bg-rose-950/70 px-2 py-0.5 font-bold text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.4)]"
                            >
                              {tok.raw}
                            </span>
                          );
                        }

                        // Unspoken / hidden words remain hidden (dots or blur as requested)
                        return (
                          <span
                            key={key}
                            aria-hidden="true"
                            className="inline-block select-none px-1 text-lg font-normal tracking-widest text-[#C9A227]/30"
                          >
                            ····
                          </span>
                        );
                      })}

                      <span className="font-mono-num inline-flex h-7 min-w-7 items-center justify-center rounded-full border border-[#C9A227]/55 bg-[#110D03] px-1.5 text-xs font-extrabold text-[#C9A227]">
                        {toArabicDigits(entry.ayah.n)}
                      </span>
                    </React.Fragment>
                  ))}
                </div>

                {completedAllSurah && (
                  <div className="mt-4 rounded-2xl border border-[#C9A227] bg-[#141004] p-3 text-center text-xs font-bold text-[#FCE38A]">
                    ما شاء الله! أتممت المقطع — اضغط «انهاء الاختبار» لعرض النتيجة الكاملة
                  </div>
                )}
              </div>
            </div>

            {correctingNotice && (
              <p className="shrink-0 border-t border-[#C9A227]/30 bg-[#141004] px-3 py-2 text-center text-xs font-bold text-[#FCE38A]">
                {correctingNotice}
              </p>
            )}

            {micError && (
              <p className="shrink-0 bg-black px-3 py-1.5 text-center text-xs font-bold text-rose-400">
                {micError}
              </p>
            )}

            {/* BOTTOM CONTROLS: RIGHT = "انهاء الاختبار", LEFT = "ايقاف مؤقت / كمل القراءة" */}
            <footer className="shrink-0 border-t border-[#C9A227]/50 bg-[#060502] px-4 py-3.5">
              <div dir="rtl" className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => finishTest(mistakes, wordStatuses)}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-6 text-sm font-extrabold text-black shadow-[0_0_20px_rgba(201,162,39,0.35)] transition-all active:scale-95"
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>انهاء الاختبار</span>
                </button>

                <button
                  type="button"
                  onClick={handleTogglePauseResume}
                  className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border-2 px-5 text-sm font-extrabold transition-all active:scale-95 ${
                    isPaused
                      ? 'border-emerald-400 bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                      : 'border-[#C9A227] bg-[#141004] text-[#FCE38A] hover:bg-[#1E1705]'
                  }`}
                >
                  <span>{isPaused ? '▶️ كمل القراءة' : '⏸️ إيقاف مؤقت'}</span>
                </button>
              </div>
            </footer>
          </div>
        )}
      </div>

      {/* SURAH INDEX MODAL */}
      {indexModalOpen && allSurahs && (
        <div className="fixed inset-0 z-[60] flex w-full items-end justify-center bg-black/90">
          <div className="animate-sheet-up flex max-h-[85dvh] w-full flex-col rounded-t-3xl border-t-2 border-x-2 border-[#C9A227] bg-[#050401] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#C9A227]/35 pb-3">
              <h3 className="text-sm font-bold text-[#FCE38A]">
                فهرس السور للاختبار (114 سورة)
              </h3>
              <button
                type="button"
                onClick={() => setIndexModalOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#F3D56B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              value={surahSearchInput}
              onChange={(e) => setSurahSearchInput(e.target.value)}
              placeholder="ابحث باسم السورة أو رقمها..."
              className="mt-3 rounded-xl border border-[#C9A227]/55 bg-black px-3 py-2 text-xs text-white outline-none focus:border-[#C9A227]"
            />

            <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto touch-pan-y">
              {allSurahs
                .filter(
                  (s) =>
                    s.name.includes(surahSearchInput.trim()) ||
                    String(s.n) === surahSearchInput.trim(),
                )
                .map((s) => (
                  <button
                    key={s.n}
                    type="button"
                    onClick={() => selectSurahById(s.n)}
                    className={`flex min-h-[46px] w-full items-center justify-between rounded-2xl border px-3 py-2 text-right text-xs font-bold ${
                      selectedSurahNum === s.n
                        ? 'border-[#C9A227] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/35 bg-[#0A0904] text-white'
                    }`}
                  >
                    <span className="font-quran text-base">
                      {s.n}. {s.name}
                    </span>
                    <span>{s.ayahs.length} آية</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* SEARCH MODAL */}
      {searchModalOpen && allSurahs && (
        <div className="fixed inset-0 z-[60] flex w-full items-end justify-center bg-black/90">
          <div className="animate-sheet-up flex max-h-[85dvh] w-full flex-col rounded-t-3xl border-t-2 border-x-2 border-[#C9A227] bg-[#050401] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#C9A227]/35 pb-3">
              <h3 className="text-sm font-bold text-[#FCE38A]">
                بحث عن الآية بالاسم أو الرقم
              </h3>
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#F3D56B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
              <input
                type="text"
                value={ayahSearchInput}
                onChange={(e) => setAyahSearchInput(e.target.value)}
                placeholder="رقم الآية أو كلمة منها..."
                autoFocus
                className="w-full rounded-xl border border-[#C9A227]/60 bg-black py-2.5 pr-9 pl-3 text-xs text-white outline-none focus:border-[#C9A227]"
              />
            </div>

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto touch-pan-y">
              {allSurahs.flatMap((s) => s.ayahs.map((a) => ({surah: s, ayah: a})))
                .filter(({surah, ayah}) => {
                  const q = ayahSearchInput.trim();
                  if (!q) return false;
                  return String(ayah.n) === q || ayah.t.includes(q) || surah.name.includes(q);
                })
                .slice(0, 40)
                .map(({surah, ayah}) => (
                  <button
                    key={ayah.id}
                    type="button"
                    onClick={() => {
                      setSelectedSurahNum(surah.n);
                      setStartAyahNum(ayah.n);
                      setSearchModalOpen(false);
                      resetTest();
                    }}
                    className="w-full rounded-2xl border border-[#C9A227]/35 bg-[#0A0904] p-3 text-right hover:border-[#C9A227]"
                  >
                    <p className="text-[11px] font-bold text-[#C9A227]">
                      {surah.name} — الآية {ayah.n}
                    </p>
                    <p className="font-quran mt-1 text-base leading-relaxed text-white">
                      {ayah.t}
                    </p>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* SHEIKH PICKER MODAL */}
      {sheikhModalOpen && (
        <div className="fixed inset-0 z-[60] flex w-full items-end justify-center bg-black/90">
          <div className="animate-sheet-up flex max-h-[85dvh] w-full flex-col rounded-t-3xl border-t-2 border-x-2 border-[#C9A227] bg-[#050401] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#C9A227]/35 pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#FCE38A]">
                  تغيير الشيخ للتصحيح
                </h3>
                <p className="text-[11px] text-zinc-400">
                  اختر القارئ المعتمد للتلاوة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheikhModalOpen(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#F3D56B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto touch-pan-y">
              <p className="text-[11px] font-bold text-[#C9A227]">
                الشيوخ الأساسيون:
              </p>
              {coreFourSheikhs.map((r) => {
                const isSelected = correctionSheikh === r.id;
                return (
                  <div
                    key={r.id}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 ${
                      isSelected
                        ? 'border-2 border-[#C9A227] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/55 bg-[#0D0A02] text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectCorrectionSheikh(r.id);
                        setSheikhModalOpen(false);
                      }}
                      className="flex flex-1 items-center justify-between text-right text-xs font-bold"
                    >
                      <div>
                        <p className="text-sm font-extrabold">{r.shortNameAr}</p>
                        <p className={`text-[10px] ${isSelected ? 'text-black/80' : 'text-[#C9A227]'}`}>
                          {r.nameAr} · {r.styleAr}
                        </p>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  </div>
                );
              })}

              <p className="pt-2 text-[11px] font-bold text-zinc-400">
                قراء آخرون:
              </p>
              {otherSheikhs.map((r) => {
                const isSelected = correctionSheikh === r.id;
                return (
                  <div
                    key={r.id}
                    className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 ${
                      isSelected
                        ? 'border-2 border-[#C9A227] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/35 bg-black text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectCorrectionSheikh(r.id);
                        setSheikhModalOpen(false);
                      }}
                      className="flex flex-1 items-center justify-between text-right text-xs font-bold"
                    >
                      <div>
                        <p>{r.nameAr}</p>
                        <p className={`text-[10px] ${isSelected ? 'text-black/75' : 'text-[#C9A227]'}`}>
                          {r.styleAr}
                        </p>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
