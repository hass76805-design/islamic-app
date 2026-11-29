import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Clock,
  Headphones,
  List,
  Mic,
  MicOff,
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
  compareArabicWords,
  isPartialMuqattaatPrefix,
  matchSpelledMuqattaatTokens,
  normalizeQuranWord,
  tokenizeArabicAyah,
} from '../utils/recitationMatcher';
import {
  playSheikhSingleWord,
  stopSheikhWordPlayback,
} from '../utils/sheikhWordAudio';
import {
  startTarteelMic,
  type TarteelMicController,
} from '../utils/tarteelMic';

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

interface HaltedMistakeState {
  ayahIdx: number;
  wordIdx: number;
  key: string;
  ayahEntry: AyahEntry;
  expectedWord: string;
  spokenWord: string;
  hint: string | null;
}

function normSearch(t: string): string {
  return t
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

function formatTimerMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getArabicLetterCount(rawWord: string): number {
  const letters = rawWord.replace(/[\s\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\uFEFF]/g, '');
  return Math.max(1, letters.length);
}

function getArabicWordTimingMs(rawWord: string): number {
  const count = getArabicLetterCount(rawWord);
  // 0.3s (300ms) per letter as requested
  return Math.max(600, count * 300);
}

function stripLeadingBasmalah(rawText: string): string {
  const cleaned = rawText.replace(/[\uFEFF\u200B-\u200D]/g, '').trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length > 4) {
    const first4 = parts.slice(0, 4).map((p) =>
      p
        .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
        .replace(/[ٱأإآ]/g, 'ا'),
    );
    if (
      first4[0] === 'بسم' &&
      first4[1] === 'الله' &&
      first4[2] === 'الرحمن' &&
      first4[3] === 'الرحيم'
    ) {
      return parts.slice(4).join(' ').trim();
    }
  }
  return cleaned;
}

function toArabicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((d) => digits[Number(d)] ?? d)
    .join('');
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
  // Use initialSurahNumber when explicitly opened from a Surah (> 1), otherwise restore saved position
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
    } catch {
      // ignore
    }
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
    } catch {
      // ignore
    }
    return lastRead?.ayahNumber || initialAyahNumber || 1;
  });

  const [indexModalOpen, setIndexModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [surahSearchInput, setSurahSearchInput] = useState('');
  const [ayahSearchInput, setAyahSearchInput] = useState('');

  // Real Sheikh audio state (NO speechSynthesis)
  const [correctionSheikh, setCorrectionSheikh] = useState<ReciterId>(() => {
    try {
      const saved = window.localStorage.getItem('alzahabi_test_sheikh') as ReciterId | null;
      if (saved && RECITERS_30.some((r) => r.id === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return preferredReciter || 'husary';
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
  const ignoreMicAudioRef = useRef(false);

  const selectCorrectionSheikh = useCallback((id: ReciterId) => {
    setCorrectionSheikh(id);
    try {
      window.localStorage.setItem('alzahabi_test_sheikh', id);
    } catch {
      // ignore
    }
  }, []);

  // Load ALL remaining ayahs of the selected Surah so user can keep reading without cutoff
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

  // Save last test position cleanly
  useEffect(() => {
    try {
      window.localStorage.setItem(
        'alzahabi_last_test_position',
        JSON.stringify({surah: selectedSurahNum, ayah: startAyahNum}),
      );
    } catch {
      // ignore
    }
    const targetPage = activeEntries[0]?.ayah.p || currentPage;
    onUpdateLastRead?.(selectedSurahNum, startAyahNum, targetPage);
  }, [selectedSurahNum, startAyahNum, activeEntries, currentPage, onUpdateLastRead]);

  const filteredSurahsList = useMemo(() => {
    if (!allSurahs) return [];
    const q = normSearch(surahSearchInput);
    if (!q) return allSurahs;
    return allSurahs.filter(
      (s) =>
        normSearch(s.name).includes(q) ||
        String(s.n) === surahSearchInput.trim(),
    );
  }, [allSurahs, surahSearchInput]);

  const ayahSearchResults = useMemo(() => {
    if (!allSurahs) return [];
    const raw = ayahSearchInput.trim();
    if (!raw) return [];

    const num = parseInt(raw, 10);
    if (!Number.isNaN(num) && String(num) === raw) {
      const hits: AyahEntry[] = [];
      for (const s of allSurahs) {
        const found = s.ayahs.find((a) => a.n === num);
        if (found) {
          hits.push({surah: s, ayah: found});
          if (hits.length >= 40) break;
        }
      }
      return hits;
    }

    const q = normSearch(raw);
    if (q.length < 2) return [];
    const hits: AyahEntry[] = [];
    for (const s of allSurahs) {
      const surahMatch = normSearch(s.name).includes(q);
      for (const a of s.ayahs) {
        if (surahMatch || normSearch(a.t).includes(q)) {
          hits.push({surah: s, ayah: a});
          if (hits.length >= 45) return hits;
        }
      }
    }
    return hits;
  }, [allSurahs, ayahSearchInput]);

  const preparedAyahs = useMemo(() => {
    return activeEntries.map((entry) => {
      let text = entry.ayah.t.replace(/[\uFEFF\u200B-\u200D]/g, '').trim();
      if (
        entry.ayah.n === 1 &&
        entry.surah.n !== 1 &&
        entry.surah.n !== 9
      ) {
        text = stripLeadingBasmalah(text);
      }
      const tokens = tokenizeArabicAyah(text);
      return {
        ...entry,
        tokens,
      };
    });
  }, [activeEntries]);

  const [tasmeeStarted, setTasmeeStarted] = useState(false);
  const [basmalahPhase, setBasmalahPhase] = useState<
    'idle' | 'playing' | 'waiting' | 'done'
  >('idle');
  const [isPaused, setIsPaused] = useState(false);
  const [ayahIdx, setAyahIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [revealedMap, setRevealedMap] = useState<
    Record<string, 'correct' | 'hint' | 'wrong'>
  >({});
  const [sheikhIntroKeys, setSheikhIntroKeys] = useState<Record<string, boolean>>(
    {},
  );
  const [mistakes, setMistakes] = useState<MistakeLog[]>([]);
  const [latestMistake, setLatestMistake] = useState<MistakeLog | null>(null);
  const [haltedMistake, setHaltedMistake] =
    useState<HaltedMistakeState | null>(null);
  const [pendingRepairTarget, setPendingRepairTarget] = useState<{
    ayahIdx: number;
    wordIdx: number;
    key: string;
  } | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [finishedScore, setFinishedScore] = useState<number | null>(null);
  const [completedAllSurah, setCompletedAllSurah] = useState(false);
  const [basmalahWordsRevealed, setBasmalahWordsRevealed] = useState(0);
  const [activeWordReveal, setActiveWordReveal] = useState<{
    ayahIdx: number;
    wordIdx: number;
    key: string;
    raw: string;
    pct: number;
    isRepair: boolean;
  } | null>(null);

  const [sheikhRecitingAyah, setSheikhRecitingAyah] = useState<{
    ayahIdx: number;
    revealedWordsCount: number;
  } | null>(null);

  const [answerInput, setAnswerInput] = useState('');
  const [showTypingBar, setShowTypingBar] = useState(false);
  const [listening, setListening] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState<
    'idle' | 'granted' | 'denied' | 'unsupported'
  >('idle');
  const [micError, setMicError] = useState<string | null>(null);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [isSpeakingNow, setIsSpeakingNow] = useState(false);
  const [waveLevels, setWaveLevels] = useState<number[]>(() =>
    Array.from({length: 12}, () => 14),
  );
  const [elapsedSec, setElapsedSec] = useState(0);

  useHardwareBack(true, onClose);
  useHardwareBack(indexModalOpen, () => setIndexModalOpen(false));
  useHardwareBack(searchModalOpen, () => setSearchModalOpen(false));
  useHardwareBack(sheikhModalOpen, () => setSheikhModalOpen(false));

  const tarteelMicRef = useRef<TarteelMicController | null>(null);
  const basmalahAudioRef = useRef<HTMLAudioElement | null>(null);
  const basmalahPlayedRef = useRef(false);
  const basmalahDelayTimerRef = useRef<number | null>(null);
  const listeningRef = useRef(false);
  const pausedByUserRef = useRef(false);
  const shouldKeepListeningRef = useRef(false);
  const echoReleaseTimerRef = useRef<number | null>(null);
  const revealDelayMapRef = useRef<Record<string, number>>({});
  const lastWrongCoordRef = useRef<{
    ayahIdx: number;
    wordIdx: number;
    key: string;
  } | null>(null);
  const wordsBoxScrollRef = useRef<HTMLDivElement | null>(null);
  const activeCircleRef = useRef<HTMLSpanElement | null>(null);
  const activeCursorRef = useRef<HTMLSpanElement | null>(null);

  const verifyCursorRef = useRef({ayahIdx: 0, wordIdx: 0});
  const lastVerifiedTailRef = useRef<{norms: string[]; at: number}>({
    norms: [],
    at: 0,
  });
  const manualRepairCoordRef = useRef<{
    ayahIdx: number;
    wordIdx: number;
    key: string;
  } | null>(null);
  const pendingResyncRef = useRef<{
    ayahIdx: number;
    wordIdx: number;
    at: number;
  } | null>(null);
  const vadEngineRef = useRef({
    lastTickTime: 0,
    speakingOnsetMs: 0,
    speakingMsSinceWord: 0,
    silenceMs: 0,
    peakLevel: 0,
    inValley: false,
    valleyMin: 1,
    awaitingNewOnset: true,
    adaptiveWordMs: 215,
    lastWordShownAt: 0,
    lastTranscriptAt: 0,
  });
  const liveLeadRef = useRef<{
    ayahIdx: number;
    wordIdx: number;
    pct: number;
    lastTickAt: number;
    silenceMs: number;
    adaptiveWordMs: number;
    lastVerifyAt: number;
    lastBucket: string;
  } | null>(null);

  const tasmeeStartedRef = useRef(tasmeeStarted);
  tasmeeStartedRef.current = tasmeeStarted;
  const basmalahPhaseRef = useRef(basmalahPhase);
  basmalahPhaseRef.current = basmalahPhase;

  const stateRef = useRef({
    ayahIdx: 0,
    wordIdx: 0,
    revealedMap: {} as Record<string, 'correct' | 'hint' | 'wrong'>,
    mistakes: [] as MistakeLog[],
    latestMistake: null as MistakeLog | null,
    haltedMistake: null as HaltedMistakeState | null,
    pendingRepairTarget: null as {
      ayahIdx: number;
      wordIdx: number;
      key: string;
    } | null,
    hintsUsed: 0,
    finishedScore: null as number | null,
    isPaused: false,
  });

  stateRef.current = {
    ayahIdx,
    wordIdx,
    revealedMap,
    mistakes,
    latestMistake,
    haltedMistake,
    pendingRepairTarget,
    hintsUsed,
    finishedScore,
    isPaused,
  };

  const currentAyah = preparedAyahs[ayahIdx] || preparedAyahs[0];
  const revealedCount =
    Object.keys(revealedMap).length + Object.keys(sheikhIntroKeys).length;
  const correctWordsCount = useMemo(
    () => Object.values(revealedMap).filter((v) => v === 'correct').length,
    [revealedMap],
  );

  // Visible ayahs in Mushaf box: pre-start shows numbered circles ① ② ③; active reading keeps revealed words + upcoming circles
  const visibleMushafAyahs = useMemo(() => {
    const limit = Math.min(preparedAyahs.length, Math.max(45, ayahIdx + 20));
    return preparedAyahs.slice(0, limit).map((entry, idx) => {
      const isCurrentActiveAyah = idx === ayahIdx;
      const isRepairHere = pendingRepairTarget?.ayahIdx === idx;
      const words: Array<{
        key: string;
        wordIdx: number;
        raw: string;
        status: 'correct' | 'wrong' | 'sheikh' | 'active' | 'hidden' | 'hint';
        pct?: number;
      }> = [];

      for (let w = 0; w < entry.tokens.length; w++) {
        const key = `${idx}-${w}`;
        const st = revealedMap[key];
        // Keep wrong (red) words permanently visible in red even if Sheikh recites the ayah
        if (st === 'wrong') {
          words.push({
            key,
            wordIdx: w,
            raw: entry.tokens[w].raw,
            status: 'wrong',
          });
          continue;
        }
        if (sheikhIntroKeys[key]) {
          words.push({
            key,
            wordIdx: w,
            raw: entry.tokens[w].raw,
            status: 'sheikh',
          });
          continue;
        }
        if (
          sheikhRecitingAyah &&
          sheikhRecitingAyah.ayahIdx === idx &&
          w < sheikhRecitingAyah.revealedWordsCount
        ) {
          words.push({
            key,
            wordIdx: w,
            raw: entry.tokens[w].raw,
            status: 'sheikh',
          });
          continue;
        }
        if (st) {
          words.push({
            key,
            wordIdx: w,
            raw: entry.tokens[w].raw,
            status: st,
          });
          continue;
        }
        // Instant voice-locked letter & word lead while actively speaking (capped max 2 words ahead of verified cursor)
        if (activeWordReveal) {
          const vA = ayahIdx;
          const vW = wordIdx;
          const lA = activeWordReveal.ayahIdx;
          const lW = activeWordReveal.wordIdx;
          const afterVerified = idx > vA || (idx === vA && w >= vW);
          const beforeLead = idx < lA || (idx === lA && w < lW);
          const atLead = idx === lA && w === lW;
          if (afterVerified && (beforeLead || atLead)) {
            words.push({
              key,
              wordIdx: w,
              raw: entry.tokens[w].raw,
              status: 'active',
              pct: atLead ? activeWordReveal.pct : 100,
            });
            continue;
          }
        }
        // Not yet revealed -> HIDDEN DOTS!
        words.push({
          key,
          wordIdx: w,
          raw: entry.tokens[w].raw,
          status: 'hidden',
        });
      }

      const correctOrSheikhCount = words.filter(
        (w) => w.status === 'correct' || w.status === 'sheikh',
      ).length;
      const isAyahComplete =
        entry.tokens.length > 0 &&
        correctOrSheikhCount === entry.tokens.length;

      return {
        ayahIdx: idx,
        ayahEntry: entry,
        words,
        isAyahComplete,
        isCurrentActiveAyah,
        isRepairHere,
      };
    });
  }, [
    ayahIdx,
    wordIdx,
    preparedAyahs,
    revealedMap,
    sheikhIntroKeys,
    activeWordReveal,
    pendingRepairTarget,
    sheikhRecitingAyah,
  ]);

  // Keep active reading word / ayah circle comfortably visible inside Mushaf box
  useEffect(() => {
    const targetEl = activeCursorRef.current || activeCircleRef.current;
    if (targetEl) {
      try {
        targetEl.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth',
        });
      } catch {
        // ignore scroll errors on older webviews
      }
    } else if (wordsBoxScrollRef.current) {
      wordsBoxScrollRef.current.scrollTop =
        wordsBoxScrollRef.current.scrollHeight;
    }
  }, [revealedCount, ayahIdx, wordIdx, activeWordReveal?.key, sheikhIntroKeys, sheikhRecitingAyah]);

  const stopBasmalahPlayback = useCallback(() => {
    if (basmalahDelayTimerRef.current !== null) {
      window.clearTimeout(basmalahDelayTimerRef.current);
      basmalahDelayTimerRef.current = null;
    }
    if (basmalahAudioRef.current) {
      basmalahAudioRef.current.ontimeupdate = null;
      basmalahAudioRef.current.onended = null;
      basmalahAudioRef.current.onerror = null;
      basmalahAudioRef.current.pause();
      basmalahAudioRef.current.currentTime = 0;
    }
  }, []);

  const releaseMic = useCallback(() => {
    shouldKeepListeningRef.current = false;
    listeningRef.current = false;
    ignoreMicAudioRef.current = false;
    stopBasmalahPlayback();
    if (echoReleaseTimerRef.current !== null) {
      window.clearTimeout(echoReleaseTimerRef.current);
      echoReleaseTimerRef.current = null;
    }
    if (tarteelMicRef.current) {
      tarteelMicRef.current.stop();
      tarteelMicRef.current = null;
    }
    setListening(false);
    setVoiceLevel(0);
    setIsSpeakingNow(false);
    setActiveWordReveal(null);
    liveLeadRef.current = null;
    setWaveLevels(Array.from({length: 12}, () => 14));
    vadEngineRef.current = {
      lastTickTime: 0,
      speakingOnsetMs: 0,
      speakingMsSinceWord: 0,
      silenceMs: 0,
      peakLevel: 0,
      inValley: false,
      valleyMin: 1,
      awaitingNewOnset: true,
      adaptiveWordMs: 215,
      lastWordShownAt: 0,
      lastTranscriptAt: 0,
    };
  }, [stopBasmalahPlayback]);

  useEffect(() => {
    if (!tasmeeStarted || isPaused || finishedScore !== null || basmalahPhase !== 'done') {
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [tasmeeStarted, isPaused, finishedScore, basmalahPhase]);

  useEffect(() => {
    pausedByUserRef.current = false;
    releaseMic();
    basmalahPlayedRef.current = false;
    revealDelayMapRef.current = {};
    lastWrongCoordRef.current = null;
    manualRepairCoordRef.current = null;
    pendingResyncRef.current = null;
    verifyCursorRef.current = {ayahIdx: 0, wordIdx: 0};
    setSheikhRecitingAyah(null);
    setBasmalahPhase('idle');
    setSheikhIntroKeys({});
    setPendingRepairTarget(null);
    setTasmeeStarted(false);
    setIsPaused(false);
    setAyahIdx(0);
    setWordIdx(0);
    setRevealedMap({});
    setMistakes([]);
    setLatestMistake(null);
    setHaltedMistake(null);
    setHintsUsed(0);
    setFinishedScore(null);
    setCompletedAllSurah(false);
    setElapsedSec(0);
    setCorrectionDetail(null);
    setCorrectingNotice(null);
  }, [selectedSurahNum, startAyahNum, releaseMic]);

  useEffect(() => {
    return () => {
      releaseMic();
      stopSheikhWordPlayback();
      audioRef.current?.pause();
    };
  }, [releaseMic]);

  // Only ends when the user explicitly clicks "انهاء الاختبار"
  const finishTest = useCallback(
    (
      finalMistakes: MistakeLog[],
      finalHints: number,
      finalMap: Record<string, 'correct' | 'hint' | 'wrong'>,
    ) => {
      pausedByUserRef.current = true;
      setIsPaused(false);
      releaseMic();

      const entriesCount = Object.keys(finalMap).length;
      const correctCount = Object.values(finalMap).filter(
        (v) => v === 'correct',
      ).length;
      const denominator = Math.max(1, entriesCount);
      const rawScore =
        entriesCount === 0
          ? 0
          : Math.round(
              ((correctCount - finalHints * 0.5) / denominator) * 100,
            );
      const score = Math.max(0, Math.min(100, rawScore));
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
            totalWords: entriesCount,
            mistakesCount: finalMistakes.length,
            hintsUsed: finalHints,
            date: new Date().toLocaleDateString('ar-EG'),
          },
          preparedAyahs[0]?.ayah.n || 1,
        );
      }
    },
    [currentPage, onSaveResult, preparedAyahs, releaseMic],
  );

  // Word-by-word AI speech verification using independent verifyCursorRef (never fights VAD display)
  const processWords = useCallback(
    (spokenTokens: string[]) => {
      const snap = stateRef.current;
      if (
        preparedAyahs.length === 0 ||
        snap.finishedScore !== null ||
        snap.isPaused ||
        ignoreMicAudioRef.current
      ) {
        return;
      }

      let aIdx = verifyCursorRef.current.ayahIdx;
      let wIdx = verifyCursorRef.current.wordIdx;
      const nextMap = {...snap.revealedMap};
      let nextMistakes = [...snap.mistakes];
      let lastErr: MistakeLog | null = snap.latestMistake;
      let activeRepair = snap.pendingRepairTarget;
      let finishedAll = false;

      const nowPerf = performance.now();

      const advanceCursor = () => {
        wIdx++;
        while (
          aIdx < preparedAyahs.length &&
          wIdx >= preparedAyahs[aIdx].tokens.length
        ) {
          aIdx++;
          wIdx = 0;
        }
      };

      const checkWordMatch = (
        spokenStr: string,
        targetTok: (typeof preparedAyahs)[number]['tokens'][number],
      ) =>
        compareArabicWords(
          spokenStr,
          targetTok.norm,
          targetTok.hamzaNorm,
          targetTok.altVariants,
        );

      let tokensToProcess = spokenTokens;

      // Strip audio pre-roll overlap ONLY when it matches previously verified tail AND does not match the next expected word
      if (
        tokensToProcess.length > 0 &&
        lastVerifiedTailRef.current.norms.length > 0 &&
        nowPerf - lastVerifiedTailRef.current.at < 1400
      ) {
        const tail = lastVerifiedTailRef.current.norms;
        const maxOverlap = Math.min(3, tokensToProcess.length, tail.length);
        for (let k = maxOverlap; k >= 1; k--) {
          let allMatch = true;
          for (let i = 0; i < k; i++) {
            const pNorm = normalizeQuranWord(tokensToProcess[i] || '');
            if (!pNorm || pNorm !== tail[tail.length - k + i]) {
              allMatch = false;
              break;
            }
          }
          if (allMatch) {
            const curExp = preparedAyahs[aIdx]?.tokens[wIdx];
            const firstMatchesExpected = curExp
              ? checkWordMatch(tokensToProcess[0], curExp).isMatch
              : false;
            if (!firstMatchesExpected) {
              tokensToProcess = tokensToProcess.slice(k);
            }
            break;
          }
        }
      }

      // If user repeats Basmalah right before their very first word (since Sheikh already recited it), skip it cleanly
      if (
        aIdx === 0 &&
        wIdx === 0 &&
        tokensToProcess.length >= 4 &&
        normalizeQuranWord(tokensToProcess[0]) === 'بسم' &&
        normalizeQuranWord(tokensToProcess[1]) === 'الله' &&
        normalizeQuranWord(tokensToProcess[2]) === 'الرحمن' &&
        normalizeQuranWord(tokensToProcess[3]) === 'الرحيم'
      ) {
        const curNorm = preparedAyahs[aIdx]?.tokens[wIdx]?.norm;
        if (curNorm !== 'بسم') {
          tokensToProcess = tokensToProcess.slice(4);
        }
      }

      const recentCorrectWords: Array<(typeof preparedAyahs)[number]['tokens'][number]> = [];
      let probePrevA = aIdx;
      let probePrevW = wIdx;
      for (let back = 0; back < 5; back++) {
        probePrevW--;
        while (probePrevA > 0 && probePrevW < 0) {
          probePrevA--;
          probePrevW = preparedAyahs[probePrevA].tokens.length - 1;
        }
        if (probePrevA < 0 || probePrevW < 0) break;
        const backKey = `${probePrevA}-${probePrevW}`;
        if (nextMap[backKey] === 'correct' || sheikhIntroKeys[backKey]) {
          const backTok = preparedAyahs[probePrevA]?.tokens[probePrevW];
          if (backTok) recentCorrectWords.push(backTok);
        }
      }

      const newlyVerifiedNorms: string[] = [];

      for (let tIdx = 0; tIdx < tokensToProcess.length; tIdx++) {
        const spoken = tokensToProcess[tIdx];
        while (
          aIdx < preparedAyahs.length &&
          wIdx >= preparedAyahs[aIdx].tokens.length
        ) {
          aIdx++;
          wIdx = 0;
        }

        // 1) If user clicked 🔊 next to a red word and just repeated that word correctly, turn it GREEN and continue
        const manualCoord = manualRepairCoordRef.current;
        if (manualCoord && nextMap[manualCoord.key] === 'wrong') {
          const repairAyah = preparedAyahs[manualCoord.ayahIdx];
          const repairTok = repairAyah?.tokens[manualCoord.wordIdx];
          if (repairAyah && repairTok && checkWordMatch(spoken, repairTok).isMatch) {
            nextMap[manualCoord.key] = 'correct';
            nextMistakes = nextMistakes.filter(
              (m) =>
                !(
                  m.ayahNumber === repairAyah.ayah.n &&
                  m.expectedWord === repairTok.raw
                ),
            );
            recentCorrectWords.unshift(repairTok);
            if (recentCorrectWords.length > 5) recentCorrectWords.pop();
            newlyVerifiedNorms.push(normalizeQuranWord(spoken));
            if (manualCoord.ayahIdx === aIdx && manualCoord.wordIdx === wIdx) {
              advanceCursor();
            }
            manualRepairCoordRef.current = null;
            activeRepair = null;
            lastWrongCoordRef.current = null;
            lastErr = null;
            continue;
          }
        }

        if (aIdx >= preparedAyahs.length) {
          finishedAll = true;
          break;
        }

        const targetAyah = preparedAyahs[aIdx];
        const expected = targetAyah.tokens[wIdx];
        let check = checkWordMatch(spoken, expected);
        let extraTokensConsumed = 0;

        // Handle spelled-out Muqatta'at (e.g. "ألف لام ميم" -> الٓمٓ in Al-Baqarah, "يا سين" -> يس)
        if (!check.isMatch) {
          const muqattaatCount = matchSpelledMuqattaatTokens(
            tokensToProcess,
            tIdx,
            expected.norm,
          );
          if (muqattaatCount > 0) {
            check = {isMatch: true, wrongLetterHint: null};
            extraTokensConsumed = muqattaatCount - 1;
          }
        }

        // Handle Uthmani joined tokens like يَٰٓأَيُّهَا when AI emits "يا أيها" as 2 words
        if (!check.isMatch && tIdx + 1 < tokensToProcess.length) {
          const joinedCheck = checkWordMatch(
            `${spoken}${tokensToProcess[tIdx + 1]}`,
            expected,
          );
          if (joinedCheck.isMatch) {
            check = joinedCheck;
            extraTokensConsumed = 1;
          }
        }

        const key = `${aIdx}-${wIdx}`;

        if (check.isMatch) {
          if (nextMap[key] === 'wrong') {
            nextMistakes = nextMistakes.filter(
              (m) =>
                !(
                  m.ayahNumber === targetAyah.ayah.n &&
                  m.expectedWord === expected.raw
                ),
            );
          }
          nextMap[key] = 'correct';
          recentCorrectWords.unshift(expected);
          if (recentCorrectWords.length > 5) recentCorrectWords.pop();
          newlyVerifiedNorms.push(normalizeQuranWord(spoken));
          manualRepairCoordRef.current = null;
          pendingResyncRef.current = null;
          activeRepair = null;
          lastWrongCoordRef.current = null;
          lastErr = null;
          if (extraTokensConsumed > 0) tIdx += extraTokensConsumed;
          advanceCursor();
        } else {
          // If the very last token of this live audio slice is an incomplete prefix of the current word (user still mid-word), wait for next slice
          const spokenNorm = normalizeQuranWord(spoken);
          if (
            tIdx === tokensToProcess.length - 1 &&
            spokenNorm.length >= 2 &&
            ((expected.norm.startsWith(spokenNorm) &&
              spokenNorm.length < expected.norm.length) ||
              isPartialMuqattaatPrefix(tokensToProcess, tIdx, expected.norm))
          ) {
            break;
          }

          // Ignore STT pre-roll echoes of recently verified words BEFORE lookahead
          // so repeated Quranic words (e.g. عليهم / الله) never trigger false forward skips
          const isEchoOfRecent =
            tIdx <= 1 &&
            recentCorrectWords
              .slice(0, 3)
              .some((prevTok) => checkWordMatch(spoken, prevTok).isMatch);

          if (isEchoOfRecent) {
            let confirmsRealForwardSkip = false;
            if (tIdx + 1 < tokensToProcess.length) {
              const nextSpoken = tokensToProcess[tIdx + 1];
              if (!checkWordMatch(nextSpoken, expected).isMatch) {
                let pA = aIdx;
                let pW = wIdx;
                for (let off = 1; off <= 8; off++) {
                  pW++;
                  while (
                    pA < preparedAyahs.length &&
                    pW >= preparedAyahs[pA].tokens.length
                  ) {
                    pA++;
                    pW = 0;
                  }
                  if (pA >= preparedAyahs.length) break;
                  if (checkWordMatch(spoken, preparedAyahs[pA].tokens[pW]).isMatch) {
                    let nA = pA;
                    let nW = pW + 1;
                    while (
                      nA < preparedAyahs.length &&
                      nW >= preparedAyahs[nA].tokens.length
                    ) {
                      nA++;
                      nW = 0;
                    }
                    if (
                      nA < preparedAyahs.length &&
                      checkWordMatch(nextSpoken, preparedAyahs[nA].tokens[nW]).isMatch
                    ) {
                      confirmsRealForwardSkip = true;
                      break;
                    }
                  }
                }
              }
            }
            if (!confirmsRealForwardSkip) {
              continue;
            }
          }

          // Multi-word lookahead (1..10 words ahead): if user skipped/ate word(s) or moved ahead past a stalled chunk -> mark skipped RED and keep flowing continuously!
          let lookaheadMatched = false;
          let probeA = aIdx;
          let probeW = wIdx;
          const skippedCoords: Array<{a: number; w: number; k: string}> = [];
          let candidateFarResync: {ayahIdx: number; wordIdx: number} | null = null;

          for (let offset = 1; offset <= 10; offset++) {
            skippedCoords.push({a: probeA, w: probeW, k: `${probeA}-${probeW}`});
            probeW++;
            while (
              probeA < preparedAyahs.length &&
              probeW >= preparedAyahs[probeA].tokens.length
            ) {
              probeA++;
              probeW = 0;
            }
            if (probeA >= preparedAyahs.length) break;

            const aheadToken = preparedAyahs[probeA].tokens[probeW];
            const aheadCheck = checkWordMatch(spoken, aheadToken);
            if (!aheadCheck.isMatch) continue;

            let nextProbeA = probeA;
            let nextProbeW = probeW + 1;
            while (
              nextProbeA < preparedAyahs.length &&
              nextProbeW >= preparedAyahs[nextProbeA].tokens.length
            ) {
              nextProbeA++;
              nextProbeW = 0;
            }
            const hasTwoTokenConfirm =
              tIdx + 1 < tokensToProcess.length &&
              nextProbeA < preparedAyahs.length &&
              checkWordMatch(
                tokensToProcess[tIdx + 1],
                preparedAyahs[nextProbeA].tokens[nextProbeW],
              ).isMatch;

            let confirmedSkip = false;
            if (offset <= 3) {
              confirmedSkip =
                (offset === 1 && aheadToken.norm.length >= 2) ||
                (offset >= 2 && aheadToken.norm.length >= 3) ||
                hasTwoTokenConfirm;
            } else {
              // For 4..10 words ahead: confirm via 2 consecutive tokens in this chunk OR consecutive chunk match
              const prevResync = pendingResyncRef.current;
              let consecutiveChunkConfirm = false;
              if (prevResync && nowPerf - prevResync.at < 2600) {
                let expectedNextA = prevResync.ayahIdx;
                let expectedNextW = prevResync.wordIdx + 1;
                while (
                  expectedNextA < preparedAyahs.length &&
                  expectedNextW >= preparedAyahs[expectedNextA].tokens.length
                ) {
                  expectedNextA++;
                  expectedNextW = 0;
                }
                consecutiveChunkConfirm =
                  expectedNextA === probeA && expectedNextW === probeW;
              }
              confirmedSkip = hasTwoTokenConfirm || consecutiveChunkConfirm;
              if (!confirmedSkip && !candidateFarResync && aheadToken.norm.length >= 2) {
                candidateFarResync = {ayahIdx: probeA, wordIdx: probeW};
              }
            }

            if (confirmedSkip) {
              for (const sc of skippedCoords) {
                if (nextMap[sc.k] !== 'wrong') {
                  nextMap[sc.k] = 'wrong';
                  const sEntry = preparedAyahs[sc.a];
                  const sTok = sEntry.tokens[sc.w];
                  nextMistakes.push({
                    ayahNumber: sEntry.ayah.n,
                    expectedWord: sTok.raw,
                    spokenWord: '—',
                    hint: 'سقطت الكلمة أو أخطأت فيها أثناء القراءة',
                  });
                }
              }
              const matchedKey = `${probeA}-${probeW}`;
              nextMap[matchedKey] = 'correct';
              recentCorrectWords.unshift(aheadToken);
              if (recentCorrectWords.length > 5) recentCorrectWords.pop();
              newlyVerifiedNorms.push(normalizeQuranWord(spoken));
              aIdx = probeA;
              wIdx = probeW;
              advanceCursor();
              pendingResyncRef.current = null;
              activeRepair = null;
              lastWrongCoordRef.current = null;
              lastErr = null;
              lookaheadMatched = true;
              break;
            }
          }

          if (!lookaheadMatched) {
            if (candidateFarResync) {
              pendingResyncRef.current = {
                ...candidateFarResync,
                at: nowPerf,
              };
            }
            // Ignore STT pre-roll echo of already-verified previous words
            const isRecentEcho = recentCorrectWords.some(
              (prevTok) => checkWordMatch(spoken, prevTok).isMatch,
            );
            if (isRecentEcho) {
              continue;
            }

            // Mark ONLY this wrong/Tajweed/Hamza word RED immediately (do not break so if user keeps reading next words in same chunk, lookahead continues seamlessly)
            if (nextMap[key] !== 'wrong') {
              nextMap[key] = 'wrong';
              const errItem: MistakeLog = {
                ayahNumber: targetAyah.ayah.n,
                expectedWord: expected.raw,
                spokenWord: spoken,
                hint: check.wrongLetterHint,
              };
              nextMistakes.push(errItem);
              lastErr = errItem;
            }
            const errCoord = {ayahIdx: aIdx, wordIdx: wIdx, key};
            lastWrongCoordRef.current = errCoord;
            activeRepair = errCoord;
          }
        }
      }

      if (newlyVerifiedNorms.length > 0) {
        const combined = [...lastVerifiedTailRef.current.norms, ...newlyVerifiedNorms];
        lastVerifiedTailRef.current = {
          norms: combined.slice(-5),
          at: nowPerf,
        };
      }

      if (aIdx >= preparedAyahs.length) {
        finishedAll = true;
      }

      verifyCursorRef.current = {
        ayahIdx: finishedAll ? preparedAyahs.length : aIdx,
        wordIdx: finishedAll ? 0 : wIdx,
      };

      const nextDisplayA = finishedAll
        ? Math.max(0, preparedAyahs.length - 1)
        : aIdx;
      const nextDisplayW = finishedAll ? 0 : wIdx;

      stateRef.current.revealedMap = nextMap;
      stateRef.current.mistakes = nextMistakes;
      stateRef.current.latestMistake = lastErr;
      stateRef.current.haltedMistake = null;
      stateRef.current.pendingRepairTarget = activeRepair;
      stateRef.current.ayahIdx = nextDisplayA;
      stateRef.current.wordIdx = nextDisplayW;

      if (newlyVerifiedNorms.length > 0) {
        const prevAt = liveLeadRef.current?.lastVerifyAt || 0;
        if (prevAt > 0) {
          const dtVerify = nowPerf - prevAt;
          if (dtVerify >= 140 && dtVerify <= 1600) {
            const perWord = Math.max(
              155,
              Math.min(360, dtVerify / newlyVerifiedNorms.length),
            );
            if (liveLeadRef.current) {
              liveLeadRef.current.adaptiveWordMs =
                liveLeadRef.current.adaptiveWordMs * 0.6 + perWord * 0.4;
            }
          }
        }
        if (liveLeadRef.current) {
          liveLeadRef.current.lastVerifyAt = nowPerf;
        }
      }

      if (finishedAll || lastErr) {
        liveLeadRef.current = null;
        setActiveWordReveal(null);
      } else if (liveLeadRef.current) {
        const lead = liveLeadRef.current;
        const leadBehind =
          lead.ayahIdx < nextDisplayA ||
          (lead.ayahIdx === nextDisplayA && lead.wordIdx < nextDisplayW);
        if (leadBehind) {
          liveLeadRef.current = null;
          setActiveWordReveal(null);
        }
      }

      setRevealedMap(nextMap);
      setMistakes(nextMistakes);
      setLatestMistake(lastErr);
      setHaltedMistake(null);
      setPendingRepairTarget(activeRepair);
      if (!lastErr) {
        setCorrectionDetail(null);
      }
      setAyahIdx(nextDisplayA);
      setWordIdx(nextDisplayW);
      if (finishedAll) {
        setCompletedAllSurah(true);
      }
    },
    [preparedAyahs, sheikhIntroKeys],
  );

  const preparedAyahsRef = useRef(preparedAyahs);
  preparedAyahsRef.current = preparedAyahs;

  const commitWord = useCallback(
    (
      targetA: number,
      targetW: number,
      outcome: 'correct' | 'wrong',
      isRepair: boolean,
    ) => {
      const snap = stateRef.current;
      const list = preparedAyahsRef.current;
      const entry = list[targetA];
      const tok = entry?.tokens[targetW];
      if (!entry || !tok) return;

      const key = `${targetA}-${targetW}`;
      const nextMap = {...snap.revealedMap};
      let nextMistakes = [...snap.mistakes];
      let nextLastErr = snap.latestMistake;

      if (outcome === 'correct') {
        // NEVER overwrite a 'wrong' (red) word unless explicitly repaired by real speech verification
        if (nextMap[key] !== 'wrong' || isRepair) {
          nextMap[key] = 'correct';
          revealDelayMapRef.current[key] = 0;
          if (isRepair) {
            nextMistakes = nextMistakes.filter(
              (m) =>
                !(m.ayahNumber === entry.ayah.n && m.expectedWord === tok.raw),
            );
            nextLastErr = null;
            lastWrongCoordRef.current = null;
            setPendingRepairTarget(null);
            setCorrectionDetail(null);
            stateRef.current.pendingRepairTarget = null;
            stateRef.current.mistakes = nextMistakes;
            stateRef.current.latestMistake = null;
          }
        }

        let nextA = targetA;
        let nextW = targetW + 1;
        while (
          nextA < list.length &&
          (nextW >= list[nextA].tokens.length ||
            Boolean(nextMap[`${nextA}-${nextW}`]))
        ) {
          if (nextW >= list[nextA].tokens.length) {
            nextA++;
            nextW = 0;
          } else {
            nextW++;
          }
        }
        if (nextA >= list.length) {
          setCompletedAllSurah(true);
        }
        const clampedA = Math.min(nextA, Math.max(0, list.length - 1));
        setAyahIdx(clampedA);
        setWordIdx(nextW);

        // Immediate synchronous sync so any sub-frame audio tick has fresh cursor state
        stateRef.current.revealedMap = nextMap;
        stateRef.current.ayahIdx = clampedA;
        stateRef.current.wordIdx = nextW;
      } else {
        if (nextMap[key] !== 'wrong') {
          nextMap[key] = 'wrong';
          revealDelayMapRef.current[key] = 0;
          const errItem: MistakeLog = {
            ayahNumber: entry.ayah.n,
            expectedWord: tok.raw,
            spokenWord: 'توقف أو تعثر في القراءة',
            hint: 'اضغط على الكلمة الحمراء لسماع الآية كاملة بصوت الشيخ.',
          };
          nextMistakes.push(errItem);
          nextLastErr = errItem;
        }
        const repairCoord = {ayahIdx: targetA, wordIdx: targetW, key};
        lastWrongCoordRef.current = repairCoord;
        setPendingRepairTarget(repairCoord);
        if (!isRepair) {
          setAyahIdx(targetA);
          setWordIdx(targetW);
        }

        stateRef.current.revealedMap = nextMap;
        stateRef.current.pendingRepairTarget = repairCoord;
        stateRef.current.mistakes = nextMistakes;
        stateRef.current.latestMistake = nextLastErr;
      }

      setRevealedMap(nextMap);
      setMistakes(nextMistakes);
      setLatestMistake(nextLastErr);
      setHaltedMistake(null);
    },
    [],
  );

  const commitWordRef = useRef(commitWord);
  commitWordRef.current = commitWord;

  const processWordsRef = useRef(processWords);
  processWordsRef.current = processWords;

  // Tarteel-style silent continuous mic: getUserMedia ONCE + AudioContext AnalyserNode + live voice-driven words
  const startVadMic = useCallback(async () => {
    setMicError(null);
    pausedByUserRef.current = false;
    shouldKeepListeningRef.current = true;

    if (listeningRef.current && tarteelMicRef.current?.isActive()) {
      return;
    }

    if (tarteelMicRef.current) {
      tarteelMicRef.current.stop();
      tarteelMicRef.current = null;
    }

    const controller = await startTarteelMic({
      enableCloudTranscription: true,
      shouldIgnoreAudio: () =>
        ignoreMicAudioRef.current ||
        stateRef.current.isPaused ||
        stateRef.current.finishedScore !== null,
      onTranscript: (arabicText) => {
        const tokens = arabicText.trim().split(/\s+/).filter(Boolean);
        if (tokens.length > 0) {
          processWordsRef.current(tokens);
        }
      },
      onVoiceFrame: (frame) => {
        setVoiceLevel(frame.level);
        setWaveLevels(frame.waveBars);
        setIsSpeakingNow(frame.isSpeaking);

        if (
          ignoreMicAudioRef.current ||
          stateRef.current.isPaused ||
          stateRef.current.finishedScore !== null
        ) {
          if (liveLeadRef.current) {
            liveLeadRef.current.lastTickAt = 0;
          }
          return;
        }

        const list = preparedAyahsRef.current;
        const vCur = verifyCursorRef.current;
        if (vCur.ayahIdx >= list.length) {
          if (liveLeadRef.current) {
            liveLeadRef.current = null;
            setActiveWordReveal(null);
          }
          return;
        }

        const now = performance.now();
        let lead = liveLeadRef.current;
        const isBehind =
          !lead ||
          lead.ayahIdx < vCur.ayahIdx ||
          (lead.ayahIdx === vCur.ayahIdx && lead.wordIdx < vCur.wordIdx);

        if (frame.isSpeaking) {
          if (!lead || isBehind) {
            lead = {
              ayahIdx: vCur.ayahIdx,
              wordIdx: vCur.wordIdx,
              pct: 44,
              lastTickAt: now,
              silenceMs: 0,
              adaptiveWordMs: lead?.adaptiveWordMs || 215,
              lastVerifyAt: lead?.lastVerifyAt || 0,
              lastBucket: '',
            };
            liveLeadRef.current = lead;
          } else {
            const dt = Math.min(80, lead.lastTickAt > 0 ? now - lead.lastTickAt : 32);
            lead.lastTickAt = now;
            lead.silenceMs = 0;

            const curTok = list[lead.ayahIdx]?.tokens[lead.wordIdx];
            const tokLen = Math.max(2, curTok?.norm.length || 4);
            const durForTok =
              lead.adaptiveWordMs * Math.min(1.35, Math.max(0.72, tokLen / 4.5));
            lead.pct += (dt / durForTok) * 100;

            if (lead.pct >= 100) {
              // Count how many words lead is currently ahead of verified STT cursor
              let dist = 0;
              let cA = vCur.ayahIdx;
              let cW = vCur.wordIdx;
              while (
                cA < list.length &&
                (cA < lead.ayahIdx || (cA === lead.ayahIdx && cW < lead.wordIdx)) &&
                dist < 5
              ) {
                dist++;
                cW++;
                while (cA < list.length && cW >= list[cA].tokens.length) {
                  cA++;
                  cW = 0;
                }
              }

              if (dist < 2) {
                let nA = lead.ayahIdx;
                let nW = lead.wordIdx + 1;
                while (nA < list.length && nW >= list[nA].tokens.length) {
                  nA++;
                  nW = 0;
                }
                if (nA < list.length) {
                  lead.ayahIdx = nA;
                  lead.wordIdx = nW;
                  lead.pct = 40;
                } else {
                  lead.pct = 100;
                }
              } else {
                lead.pct = 100;
              }
            }
          }

          const leadTok = list[lead.ayahIdx]?.tokens[lead.wordIdx];
          if (leadTok) {
            const clampedPct = Math.min(100, Math.max(38, Math.round(lead.pct)));
            const bucket = `${lead.ayahIdx}-${lead.wordIdx}-${Math.round(clampedPct / 6)}`;
            if (bucket !== lead.lastBucket) {
              lead.lastBucket = bucket;
              setActiveWordReveal({
                ayahIdx: lead.ayahIdx,
                wordIdx: lead.wordIdx,
                key: `${lead.ayahIdx}-${lead.wordIdx}`,
                raw: leadTok.raw,
                pct: clampedPct,
                isRepair: false,
              });
            }
          }
        } else if (lead) {
          // Freeze IMMEDIATELY on the exact letter/word where user stopped speaking!
          const dt = Math.min(90, lead.lastTickAt > 0 ? now - lead.lastTickAt : 32);
          lead.lastTickAt = now;
          lead.silenceMs += dt;
          if (lead.silenceMs >= 1050) {
            liveLeadRef.current = null;
            setActiveWordReveal(null);
          }
        }
      },
      onStateChange: (active) => {
        listeningRef.current = active;
        setListening(active);
        if (active) {
          setMicPermissionState('granted');
        }
      },
      onError: (kind, message) => {
        if (kind === 'denied') {
          listeningRef.current = false;
          setListening(false);
          setMicPermissionState('denied');
          setShowTypingBar(true);
        } else if (kind === 'unsupported') {
          listeningRef.current = false;
          setListening(false);
          setMicPermissionState('unsupported');
          setShowTypingBar(true);
        } else {
          setShowTypingBar(true);
        }
        setMicError(message);
      },
    });

    if (
      !shouldKeepListeningRef.current ||
      pausedByUserRef.current ||
      stateRef.current.finishedScore !== null
    ) {
      controller.stop();
      return;
    }

    tarteelMicRef.current = controller;
  }, []);

  // 1) Play chosen Sheikh's REAL MP3 "بسم الله الرحمن الرحيم" ONCE at the start
  // 2) Light up the words progressively with the Sheikh's voice
  // 3) Wait 1 second after Basmalah ends, then silently open continuous VAD mic
  const handleStartSilently = useCallback(() => {
    setMicError(null);
    setAudioErr(null);
    setIsPaused(false);
    pausedByUserRef.current = false;
    stopSheikhWordPlayback();
    audioRef.current?.pause();
    stopBasmalahPlayback();
    setTasmeeStarted(true);

    const openMicAfterDelay = (delayMs: number) => {
      setBasmalahPhase('waiting');
      basmalahDelayTimerRef.current = window.setTimeout(() => {
        basmalahDelayTimerRef.current = null;
        if (pausedByUserRef.current || stateRef.current.finishedScore !== null) {
          return;
        }
        setBasmalahPhase('done');
        void startVadMic();
      }, delayMs);
    };

    if (basmalahPlayedRef.current) {
      setBasmalahPhase('done');
      void startVadMic();
      return;
    }

    if (selectedSurahNum === 9) {
      basmalahPlayedRef.current = true;
      setBasmalahPhase('done');
      setBasmalahWordsRevealed(0);
      void startVadMic();
      return;
    }

    basmalahPlayedRef.current = true;
    setBasmalahPhase('playing');
    setBasmalahWordsRevealed(0);

    if (selectedSurahNum === 1 && startAyahNum === 1) {
      setSheikhIntroKeys({});
    }

    if (!basmalahAudioRef.current) {
      basmalahAudioRef.current = new Audio();
    }
    const basmalahAudio = basmalahAudioRef.current;
    const basmalahUrl = getAyahAudioUrl(correctionSheikh, 1, 1);

    let basmalahSettled = false;
    const basmalahFailsafeTimer = window.setTimeout(() => {
      if (basmalahSettled || pausedByUserRef.current || stateRef.current.finishedScore !== null) {
        return;
      }
      basmalahSettled = true;
      basmalahAudio.pause();
      setBasmalahWordsRevealed(4);
      openMicAfterDelay(250);
    }, 7500);

    void resolveOfflinePlayableUrl(basmalahUrl)
      .then((playableUrl) => {
        if (basmalahSettled || pausedByUserRef.current || stateRef.current.finishedScore !== null) {
          return;
        }
        basmalahAudio.src = playableUrl;

        basmalahAudio.ontimeupdate = () => {
          if (!basmalahAudio) return;
          const cur = basmalahAudio.currentTime;
          const dur = basmalahAudio.duration || 4.2;
          const ratio = Math.min(1, Math.max(0, cur / dur));
          let count = 0;
          if (ratio >= 0.04) count = 1;
          if (ratio >= 0.28) count = 2;
          if (ratio >= 0.52) count = 3;
          if (ratio >= 0.74) count = 4;
          setBasmalahWordsRevealed(count);

          if (selectedSurahNum === 1 && startAyahNum === 1) {
            const intro: Record<string, boolean> = {};
            for (let w = 0; w < count; w++) {
              intro[`0-${w}`] = true;
            }
            setSheikhIntroKeys(intro);
          }
        };

        const finishBasmalah = () => {
          if (basmalahSettled) return;
          basmalahSettled = true;
          window.clearTimeout(basmalahFailsafeTimer);
          basmalahAudio.ontimeupdate = null;
          basmalahAudio.onended = null;
          basmalahAudio.onerror = null;
          setBasmalahWordsRevealed(4);
          if (
            selectedSurahNum === 1 &&
            startAyahNum === 1 &&
            preparedAyahs.length > 1
          ) {
            const a1 = preparedAyahs[0];
            const introMap: Record<string, boolean> = {};
            for (let w = 0; w < a1.tokens.length; w++) {
              introMap[`0-${w}`] = true;
            }
            setSheikhIntroKeys(introMap);
            setAyahIdx(1);
            setWordIdx(0);
            verifyCursorRef.current = {ayahIdx: 1, wordIdx: 0};
            stateRef.current.ayahIdx = 1;
            stateRef.current.wordIdx = 0;
          }
          openMicAfterDelay(1000);
        };

        basmalahAudio.onended = finishBasmalah;
        basmalahAudio.onerror = () => {
          if (basmalahSettled) return;
          basmalahSettled = true;
          window.clearTimeout(basmalahFailsafeTimer);
          openMicAfterDelay(350);
        };
        basmalahAudio.play().catch(() => {
          if (basmalahSettled) return;
          basmalahSettled = true;
          window.clearTimeout(basmalahFailsafeTimer);
          openMicAfterDelay(350);
        });
      })
      .catch(() => {
        if (basmalahSettled) return;
        basmalahSettled = true;
        window.clearTimeout(basmalahFailsafeTimer);
        openMicAfterDelay(350);
      });
  }, [
    correctionSheikh,
    preparedAyahs,
    selectedSurahNum,
    startAyahNum,
    startVadMic,
    stopBasmalahPlayback,
  ]);

  const handleTogglePauseResume = useCallback(() => {
    if (!stateRef.current.isPaused) {
      // Switch to Stop / Paused
      pausedByUserRef.current = true;
      shouldKeepListeningRef.current = false;
      setBasmalahPhase('done');
      setIsPaused(true);
      releaseMic();
    } else {
      // Stop any correction audio and resume silently from exact paused position (never replay Basmalah)
      stopSheikhWordPlayback();
      audioRef.current?.pause();
      ignoreMicAudioRef.current = false;
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
      setBasmalahPhase('done');
      pausedByUserRef.current = false;
      setIsPaused(false);
      void startVadMic();
    }
  }, [releaseMic, startVadMic]);

  // Tap red word or "الشيخ يصححلي" -> Plays FULL AYAH in Sheikh MP3 & highlights words without closing/restarting mic
  const playCorrectionAyah = (
    reciterId: ReciterId,
    ayahOverride?: AyahEntry,
    wordToExplain?: string,
    hintToExplain?: string | null,
    spokenWord?: string,
    ayahIdxOverride?: number,
  ) => {
    const target = ayahOverride || currentAyah || preparedAyahs[0];
    if (!target) return;
    setAudioErr(null);
    selectCorrectionSheikh(reciterId);

    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;

    if (
      isPlayingCorrection &&
      reciterId === correctionSheikh &&
      !ayahOverride &&
      !wordToExplain
    ) {
      audio.ontimeupdate = null;
      audio.pause();
      audio.currentTime = 0;
      audio.playbackRate = 1;
      ignoreMicAudioRef.current = false;
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
      setSheikhRecitingAyah(null);
      return;
    }

    stopSheikhWordPlayback();
    // Mute transcript processing while Sheikh recites instead of stopping/restarting mic (prevents beep!)
    ignoreMicAudioRef.current = true;
    liveLeadRef.current = null;
    setActiveWordReveal(null);

    const resolvedIdx =
      typeof ayahIdxOverride === 'number'
        ? ayahIdxOverride
        : preparedAyahs.findIndex((a) => a.ayah.id === target.ayah.id);

    const activeObj = getReciterById(reciterId);
    setCorrectingNotice(
      wordToExplain
        ? `الشيخ ${activeObj.shortNameAr} يقرأ الآية ${toArabicDigits(target.ayah.n)} لتصحيح: «${wordToExplain}»`
        : `تلاوة الآية ${toArabicDigits(target.ayah.n)} كاملة بصوت الشيخ ${activeObj.shortNameAr}`,
    );

    if (wordToExplain) {
      setCorrectionDetail({
        ayahNumber: target.ayah.n,
        expectedWord: wordToExplain,
        spokenWord,
        hint:
          hintToExplain ||
          'استمع للآية كاملة بصوت الشيخ ثم كررها بصوتك.',
        sheikhNameAr: activeObj.shortNameAr,
      });
    } else {
      setCorrectionDetail(null);
    }

    let correctionReleased = false;
    const muteFailsafeTimer = window.setTimeout(() => {
      releaseMute();
    }, 22000);

    const releaseMute = () => {
      if (correctionReleased) return;
      correctionReleased = true;
      window.clearTimeout(muteFailsafeTimer);
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
      audio.onabort = null;
      audio.playbackRate = 1;
      ignoreMicAudioRef.current = false;
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
      setSheikhRecitingAyah(null);
    };

    const rawUrl = getAyahAudioUrl(reciterId, target.surah.n, target.ayah.n);
    setIsPlayingCorrection(true);
    void resolveOfflinePlayableUrl(rawUrl)
      .then((playableUrl) => {
        if (correctionReleased) return;
        audio.src = playableUrl;
        audio.playbackRate = 1;
        audio.ontimeupdate = () => {
          if (resolvedIdx < 0) return;
          const totalWords = preparedAyahs[resolvedIdx]?.tokens.length || 0;
          if (totalWords > 0 && audio.duration > 0) {
            const ratio = Math.min(1, Math.max(0, audio.currentTime / audio.duration));
            const count = Math.min(
              totalWords,
              Math.max(1, Math.ceil(ratio * totalWords)),
            );
            setSheikhRecitingAyah({
              ayahIdx: resolvedIdx,
              revealedWordsCount: count,
            });
          }
        };
        audio.onended = releaseMute;
        audio.onabort = releaseMute;
        audio.onerror = () => {
          const offline = typeof navigator !== 'undefined' && !navigator.onLine;
          setAudioErr(
            offline
              ? wordToExplain
                ? `يرجى الاتصال بالإنترنت لسماع صوت الشيخ — الصح هو: «${wordToExplain}»`
                : 'يرجى الاتصال بالإنترنت لسماع التلاوة (أو حمّل قسم اختبار الحفظ للعمل بدون نت)'
              : wordToExplain
                ? `الصح هو: «${wordToExplain}» — تعذر تشغيل الصوت، تأكد من التحميل أو الاتصال`
                : 'تعذر تشغيل التلاوة حاليًا — تحقق من التحميل أو اختر شيخًا آخر',
          );
          releaseMute();
        };
        audio.play().catch(() => {
          setAudioErr(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'يرجى الاتصال بالإنترنت لسماع صوت الشيخ'
              : 'تعذر تشغيل الصوت حاليًا',
          );
          releaseMute();
        });
      })
      .catch(() => {
        releaseMute();
      });
  };

  // Pronounces ONLY the specific wrong word in the chosen Sheikh's real voice & marks it ready for user repair
  const playSingleCorrectWord = (
    ayahEntry: AyahEntry & {tokens: Array<{raw: string}>},
    targetWordIdx: number,
    expectedWord: string,
    hint?: string | null,
    spokenWord?: string,
    ayahIdxOverride?: number,
  ) => {
    setAudioErr(null);
    audioRef.current?.pause();
    setSheikhRecitingAyah(null);
    if (echoReleaseTimerRef.current !== null) {
      window.clearTimeout(echoReleaseTimerRef.current);
      echoReleaseTimerRef.current = null;
    }
    ignoreMicAudioRef.current = true;
    liveLeadRef.current = null;
    setActiveWordReveal(null);

    const resolvedAyahIdx =
      typeof ayahIdxOverride === 'number'
        ? ayahIdxOverride
        : preparedAyahs.findIndex((a) => a.ayah.n === ayahEntry.ayah.n);
    if (resolvedAyahIdx >= 0) {
      const repairCoord = {
        ayahIdx: resolvedAyahIdx,
        wordIdx: targetWordIdx,
        key: `${resolvedAyahIdx}-${targetWordIdx}`,
      };
      manualRepairCoordRef.current = repairCoord;
      setPendingRepairTarget(repairCoord);
      lastWrongCoordRef.current = repairCoord;
    }

    const activeObj = getReciterById(correctionSheikh);
    setIsPlayingCorrection(true);
    setCorrectingNotice(
      `الشيخ ${activeObj.shortNameAr} ينطق: «${expectedWord}» — كررها بعده لإصلاحها`,
    );
    setCorrectionDetail({
      ayahNumber: ayahEntry.ayah.n,
      expectedWord,
      spokenWord,
      hint:
        hint ||
        'استمع لنطق الكلمة فقط بصوت الشيخ ثم اقرأها بصوتك فتتحول للأخضر وتكمل القراءة.',
      sheikhNameAr: activeObj.shortNameAr,
    });

    let wordMuteReleased = false;
    const wordMuteFailsafe = window.setTimeout(() => {
      releaseWordMute();
    }, 4500);

    const releaseWordMute = () => {
      if (wordMuteReleased) return;
      wordMuteReleased = true;
      window.clearTimeout(wordMuteFailsafe);
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
      echoReleaseTimerRef.current = window.setTimeout(() => {
        echoReleaseTimerRef.current = null;
        ignoreMicAudioRef.current = false;
      }, 280);
    };

    void playSheikhSingleWord({
      reciterId: correctionSheikh,
      surahNumber: ayahEntry.surah.n,
      ayahNumber: ayahEntry.ayah.n,
      ayahTokens: ayahEntry.tokens.map((t) => t.raw),
      targetWordIdx,
      onEnd: releaseWordMute,
      onError: () => {
        setAudioErr(
          typeof navigator !== 'undefined' && !navigator.onLine
            ? `يرجى الاتصال بالإنترنت لنطق الكلمة — الكلمة الصح: «${expectedWord}»`
            : `تعذر نطق الكلمة الآن — الكلمة الصح: «${expectedWord}»`,
        );
        releaseWordMute();
      },
    });
  };

  const handleSheikhCorrectMe = () => {
    const targetMistake =
      haltedMistake ||
      latestMistake ||
      (mistakes.length > 0 ? mistakes[mistakes.length - 1] : null);
    if (targetMistake) {
      const targetIdx = preparedAyahs.findIndex(
        (a) =>
          a.ayah.n ===
          ('ayahEntry' in targetMistake
            ? targetMistake.ayahEntry.ayah.n
            : targetMistake.ayahNumber),
      );
      const resolvedIdx = targetIdx >= 0 ? targetIdx : ayahIdx;
      const targetEntry =
        preparedAyahs[resolvedIdx] || currentAyah || preparedAyahs[0];
      if (targetEntry) {
        playCorrectionAyah(
          correctionSheikh,
          targetEntry,
          targetMistake.expectedWord,
          targetMistake.hint,
          targetMistake.spokenWord,
          resolvedIdx,
        );
        return;
      }
    }

    const fallbackEntry = currentAyah || preparedAyahs[0];
    if (!fallbackEntry) return;
    playCorrectionAyah(
      correctionSheikh,
      fallbackEntry,
      undefined,
      undefined,
      undefined,
      ayahIdx,
    );
  };

  const resetTest = () => {
    pausedByUserRef.current = false;
    releaseMic();
    stopSheikhWordPlayback();
    audioRef.current?.pause();
    basmalahPlayedRef.current = false;
    revealDelayMapRef.current = {};
    lastWrongCoordRef.current = null;
    manualRepairCoordRef.current = null;
    lastVerifiedTailRef.current = {norms: [], at: 0};
    verifyCursorRef.current = {ayahIdx: 0, wordIdx: 0};
    setSheikhRecitingAyah(null);
    setBasmalahPhase('idle');
    setSheikhIntroKeys({});
    setPendingRepairTarget(null);
    setIsPlayingCorrection(false);
    setCorrectingNotice(null);
    setCorrectionDetail(null);
    setTasmeeStarted(false);
    setIsPaused(false);
    setAyahIdx(0);
    setWordIdx(0);
    setRevealedMap({});
    setMistakes([]);
    setLatestMistake(null);
    setHaltedMistake(null);
    setHintsUsed(0);
    setFinishedScore(null);
    setCompletedAllSurah(false);
    setElapsedSec(0);
    setVoiceLevel(0);
    setIsSpeakingNow(false);
  };

  const selectSurahById = (surahId: number) => {
    setSelectedSurahNum(surahId);
    setStartAyahNum(1);
    setIndexModalOpen(false);
    setSurahSearchInput('');
  };

  const goNextPassage = () => {
    if (allSurahs && selectedSurahNum < 114) {
      setSelectedSurahNum(selectedSurahNum + 1);
      setStartAyahNum(1);
    } else {
      setSelectedSurahNum(1);
      setStartAyahNum(1);
    }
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
      {/* FIXED COMPACT TOP HEADER: Back | Surah | Timer | فهرس | بحث */}
      <header className="flex shrink-0 items-center justify-between gap-1.5 border-b border-[#C9A227]/40 bg-[#050401] px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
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

        <div className="flex shrink-0 items-center gap-1">
          <div className="font-mono-num flex items-center gap-1 rounded-xl border border-[#C9A227]/55 bg-[#0D0A02] px-2 py-1.5 text-[11px] font-bold text-[#F3D56B]">
            <Clock className="h-3 w-3 text-[#C9A227]" />
            <span>{formatTimerMMSS(elapsedSec)}</span>
          </div>

          {allSurahs && allSurahs.length > 0 && finishedScore === null && (
            <>
              <button
                type="button"
                onClick={() => setIndexModalOpen(true)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#C9A227] bg-[#120E04] px-2 py-1 text-[11px] font-bold text-[#FCE38A]"
              >
                <List className="h-3.5 w-3.5 text-[#C9A227]" />
                <span>فهرس</span>
              </button>

              <button
                type="button"
                onClick={() => setSearchModalOpen(true)}
                aria-label="بحث عن الآية"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#C9A227] bg-[#120E04] px-2 py-1 text-[11px] font-bold text-[#FCE38A]"
              >
                <Search className="h-3.5 w-3.5 text-[#C9A227]" />
                <span>بحث</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* DEDICATED TOP ACTION BUTTONS: تغيير الشيخ + الشيخ يصححلي */}
      {finishedScore === null && (
        <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-[#C9A227]/45 bg-[#080602] px-2.5 py-2">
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
            onClick={handleSheikhCorrectMe}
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

      {/* FULL-SCREEN STEADY TEST BOX (مربع الاختبار يملي الشاشة كلها) */}
      <div className="m-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-[#040301]">
        {finishedScore !== null ? (
          /* RESULTS SPLIT INTO TWO SECTIONS: GREEN (CORRECT AYAHS) & RED (WRONG AYAHS + LISTEN BUTTON) */
          (() => {
            const evaluatedAyahSummary = preparedAyahs
              .map((entry, a) => {
                const words = entry.tokens.map((tok, w) => ({
                  key: `${a}-${w}`,
                  raw: tok.raw,
                  status: revealedMap[`${a}-${w}`] || null,
                }));
                const touchedCount = words.filter((w) => w.status !== null).length;
                if (touchedCount === 0) return null;
                const wrongWordsInAyah = words.filter((w) => w.status === 'wrong');
                const isFullyCorrect =
                  wrongWordsInAyah.length === 0 &&
                  touchedCount === entry.tokens.length;
                return {
                  ayahIdx: a,
                  entry,
                  words,
                  isCorrect: isFullyCorrect,
                };
              })
              .filter(Boolean) as Array<{
              ayahIdx: number;
              entry: (typeof preparedAyahs)[number];
              words: Array<{
                key: string;
                raw: string;
                status: 'correct' | 'hint' | 'wrong' | null;
              }>;
              isCorrect: boolean;
            }>;

            const correctAyahsList = evaluatedAyahSummary.filter(
              (item) => item.isCorrect,
            );
            const wrongAyahsList = evaluatedAyahSummary.filter(
              (item) => !item.isCorrect,
            );

            return (
              <div className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto touch-pan-y p-4">
                <div className="space-y-4">
                  {/* Top Summary Header */}
                  <div className="flex flex-col items-center text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#C9A227] bg-[#C9A227]/15">
                      <Award className="h-7 w-7 text-[#FCE38A]" />
                    </div>
                    <p className="mt-2 text-xs font-bold text-[#C9A227]">
                      نتيجة اختبار الحفظ — {currentSurahObj?.name}
                    </p>
                    <p className="font-mono-num mt-1 text-5xl font-bold text-[#F3D56B]">
                      {finishedScore}%
                    </p>
                  </div>

                  {/* GREEN SECTION: الايات اللي قريتها صح */}
                  <section className="rounded-2xl border-2 border-emerald-500/60 bg-emerald-950/25 p-3 text-right">
                    <h3 className="text-xs font-extrabold text-emerald-300">
                      الايات اللي قريتها صح ✅ ({toArabicDigits(correctAyahsList.length)})
                    </h3>
                    {correctAyahsList.length === 0 ? (
                      <p className="mt-2 text-[11px] text-zinc-400">
                        لم تكتمل آيات صحيحة بالكامل في هذه المحاولة
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {correctAyahsList.map((item) => (
                          <div
                            key={`ok-${item.entry.ayah.id}`}
                            className="rounded-xl border border-emerald-500/35 bg-black/50 px-3 py-2"
                          >
                            <p className="font-quran text-lg leading-loose text-emerald-300">
                              {item.entry.ayah.t}{' '}
                              <span className="font-mono-num inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-emerald-400/60 px-1 text-[11px] text-emerald-300">
                                {toArabicDigits(item.entry.ayah.n)}
                              </span>
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* RED SECTION: الايات اللي غلطت فيها */}
                  <section className="rounded-2xl border-2 border-rose-500/60 bg-rose-950/25 p-3 text-right">
                    <h3 className="text-xs font-extrabold text-rose-300">
                      الايات اللي غلطت فيها ❌ ({toArabicDigits(wrongAyahsList.length)})
                    </h3>
                    {wrongAyahsList.length === 0 ? (
                      <p className="mt-2 text-[11px] font-bold text-emerald-300">
                        ما شاء الله! لا توجد أي أخطاء
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2.5">
                        {wrongAyahsList.map((item) => (
                          <div
                            key={`err-${item.entry.ayah.id}`}
                            className="rounded-xl border border-rose-500/45 bg-[#0C0505] p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-quran flex-1 text-lg leading-loose text-white">
                                {item.words.map((w) => (
                                  <span
                                    key={w.key}
                                    className={
                                      w.status === 'wrong'
                                        ? 'mx-0.5 rounded bg-rose-600/35 px-1 font-bold text-rose-400 underline decoration-rose-400'
                                        : w.status === 'correct'
                                          ? 'text-emerald-300'
                                          : 'text-zinc-500'
                                    }
                                  >
                                    {w.raw}{' '}
                                  </span>
                                ))}
                                <span className="font-mono-num inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-rose-400/60 px-1 text-[11px] text-rose-300">
                                  {toArabicDigits(item.entry.ayah.n)}
                                </span>
                              </p>

                              <button
                                type="button"
                                onClick={() =>
                                  playCorrectionAyah(
                                    correctionSheikh,
                                    item.entry,
                                  )
                                }
                                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[#C9A227] bg-[#141004] px-2.5 py-1 text-[11px] font-extrabold text-[#FCE38A]"
                              >
                                <Volume2 className="h-3.5 w-3.5 text-[#C9A227]" />
                                <span>🔊 اسمعها صح</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Bottom Metrics Summary */}
                  <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#C9A227]/45 bg-[#0B0802] p-3 text-center">
                    <div>
                      <p className="text-[10px] font-bold text-zinc-400">عدد الصح</p>
                      <p className="font-mono-num text-base font-extrabold text-emerald-400">
                        {correctWordsCount} كلمة ({correctAyahsList.length} آية)
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-zinc-400">عدد الغلط</p>
                      <p className="font-mono-num text-base font-extrabold text-rose-400">
                        {mistakes.length} كلمة ({wrongAyahsList.length} آية)
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-zinc-400">النسبة %</p>
                      <p className="font-mono-num text-base font-extrabold text-[#FCE38A]">
                        {finishedScore}%
                      </p>
                    </div>
                  </div>

                  {history.length > 0 && (
                    <p className="text-center text-[11px] text-zinc-500">
                      آخر الدرجات:{' '}
                      {history
                        .slice(0, 3)
                        .map((h) => `${h.surahName} (${h.score}%)`)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                <div className="mt-4 grid shrink-0 grid-cols-2 gap-2.5 pt-3">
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
            );
          })()
        ) : !tasmeeStarted ? (
          /* PRE-START: EMPTY MUSHAF BOX SHOWING ONLY GOLDEN AYAH NUMBER CIRCLES ① ② ③ + START BUTTON */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/35 bg-[#0A0802] px-3.5 py-2.5">
              <span className="font-quran text-lg font-bold text-[#FCE38A]">
                {currentSurahObj?.name || 'سورة الفاتحة'}
              </span>
              <span className="text-[11px] font-bold text-[#C9A227]">
                {toArabicDigits(preparedAyahs.length)} آية جاهزة للتسميع
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto touch-pan-y p-4">
              {!isOnline && (
                <p className="mb-3 rounded-xl border border-[#C9A227]/55 bg-[#120E04] px-3 py-1.5 text-center text-[11px] font-bold text-[#FCE38A]">
                  ملاحظة أوفلاين: الميكروفون الصوتي يحتاج إنترنت — يمكنك استخدام الكتابة أدناه للتصحيح.
                </p>
              )}

              {/* Empty Mushaf slots with ONLY golden ayah number circles ① ② ③ ... */}
              <div
                dir="rtl"
                className="flex flex-wrap items-center justify-start gap-x-3 gap-y-4 rounded-2xl border border-[#C9A227]/40 bg-[#080602] p-4"
              >
                {visibleMushafAyahs.map((group) => (
                  <span
                    key={`pre-circle-${group.ayahEntry.ayah.id}`}
                    className="inline-flex items-center gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-4 w-12 rounded border-b border-dashed border-[#C9A227]/30"
                    />
                    <span
                      aria-label={`الآية ${group.ayahEntry.ayah.n}`}
                      className="font-mono-num inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#C9A227] bg-[#161103] text-xs font-extrabold text-[#FCE38A] shadow-[0_0_10px_rgba(201,162,39,0.22)]"
                    >
                      {toArabicDigits(group.ayahEntry.ayah.n)}
                    </span>
                  </span>
                ))}
                {preparedAyahs.length > visibleMushafAyahs.length && (
                  <span className="text-xs font-bold text-[#C9A227]/75">
                    ... ({toArabicDigits(preparedAyahs.length - visibleMushafAyahs.length)} آية أخرى)
                  </span>
                )}
              </div>
            </div>

            <div className="shrink-0 space-y-2 border-t border-[#C9A227]/45 bg-[#080602] px-4 py-3 text-center">
              <button
                type="button"
                onClick={handleStartSilently}
                className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#FCE38A] bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-5 text-base font-extrabold text-black shadow-[0_0_28px_rgba(201,162,39,0.45)] active:scale-[0.98]"
              >
                <Mic className="h-5 w-5 stroke-[2.5]" />
                <span>ابدأ القراءة</span>
              </button>
              <p className="text-[11px] font-semibold text-zinc-400">
                يفتح الميكروفون بصمت دون انقطاع وتظهر الكلمات كلمة بكلمة أثناء قراءتك
              </p>
            </div>
          </div>
        ) : (
          /* ACTIVE CONTINUOUS RECITATION: SLOW-MOTION WORD-BY-WORD IN GREEN/RED + INLINE 🔊 + GOLDEN CIRCLES ① ② ③ */
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Top Status Strip inside Box: small green wave bars on start, Ayah & word counter on end */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/35 bg-[#0A0802] px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 font-bold">
                {/* Small green animated wave bars that pulse with voice */}
                <span className="flex h-4 items-center gap-0.5" aria-label="مستوى الصوت">
                  {waveLevels.map((lvl, bIdx) => (
                    <span
                      key={bIdx}
                      style={{height: `${Math.max(16, lvl)}%`}}
                      className={`w-0.5 rounded-full transition-[height] duration-75 ${
                        isSpeakingNow ? 'bg-emerald-400' : 'bg-emerald-500/50'
                      }`}
                    />
                  ))}
                </span>
                {basmalahPhase === 'playing' ? (
                  <span className="text-[11px] font-bold text-[#FCE38A]">
                    الشيخ يقرأ البسملة...
                  </span>
                ) : basmalahPhase === 'waiting' ? (
                  <span className="text-[11px] font-bold text-[#C9A227]">
                    يفتح المايك بصمت بعد ثانية...
                  </span>
                ) : isPaused ? (
                  <span className="text-[11px] font-bold text-amber-400">
                    (متوقف مؤقتاً)
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2 font-mono-num text-xs font-bold text-[#C9A227]">
                <span>الآية {toArabicDigits(currentAyah?.ayah.n || startAyahNum)}</span>
                <span>·</span>
                <span className="font-extrabold text-emerald-400">
                  الكلمات: {toArabicDigits(revealedCount)}
                </span>
              </div>
            </div>

            {/* Mushaf Continuous Inline Stream with Golden Circles ① ② ③ */}
            <div
              ref={wordsBoxScrollRef}
              className="min-h-0 flex-1 overflow-y-auto touch-pan-y p-3.5"
            >
              <div className="rounded-2xl border border-[#C9A227]/45 bg-[#080602] p-4 shadow-inner">
                {/* Mushaf Surah Banner */}
                <div className="mb-3 border-b border-[#C9A227]/30 pb-2 text-center">
                  <span className="font-quran text-lg font-bold text-[#FCE38A]">
                    {currentSurahObj?.name}
                  </span>
                </div>

                {/* Decorative Basmalah Header for Surahs other than At-Tawbah (9) */}
                {selectedSurahNum !== 9 && (
                  <div className="mb-4 flex flex-col items-center justify-center border-b border-[#C9A227]/20 pb-3">
                    <div
                      dir="rtl"
                      className="font-quran flex items-center justify-center gap-2 text-xl font-bold sm:text-2xl"
                    >
                      {['بِسْمِ', 'اللَّهِ', 'الرَّحْمَٰنِ', 'الرَّحِيمِ'].map((bWord, bIdx) => {
                        const isRevealed =
                          basmalahPhase === 'done' ||
                          basmalahPhase === 'waiting' ||
                          basmalahWordsRevealed > bIdx;
                        const isSpeakingSheikh =
                          basmalahPhase === 'playing' && basmalahWordsRevealed === bIdx + 1;
                        return (
                          <span
                            key={`basmalah-${bIdx}`}
                            className={`transition-all duration-200 ${
                              isSpeakingSheikh
                                ? 'scale-110 font-black text-emerald-300 drop-shadow-[0_0_12px_rgba(52,211,153,0.8)]'
                                : isRevealed
                                  ? 'text-[#FCE38A] drop-shadow-[0_0_6px_rgba(252,227,138,0.4)]'
                                  : 'text-zinc-700/60'
                            }`}
                          >
                            {bWord}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Live Word-by-Word Flow: Revealed Green/Red + Active Slow-Motion + Hidden Dots */}
                <div
                  dir="rtl"
                  className="font-quran flex flex-wrap items-center gap-x-2 gap-y-3 text-[25px] leading-[2.1] text-white sm:text-[27px]"
                >
                  {visibleMushafAyahs.map((group) => {
                    const isCurrentActiveAyah = group.ayahIdx === ayahIdx;
                    const isRepairHere =
                      pendingRepairTarget?.ayahIdx === group.ayahIdx;
                    return (
                      <React.Fragment key={`live-ayah-${group.ayahEntry.ayah.id}`}>
                        {group.words.map((w) => {
                          if (w.status === 'wrong') {
                            const isSelectedRepair =
                              pendingRepairTarget?.key === w.key;
                            const wrongMistakeObj = mistakes.find(
                              (m) =>
                                m.ayahNumber === group.ayahEntry.ayah.n &&
                                m.expectedWord === w.raw,
                            );
                            const handleTapWrongWordText = () => {
                              const repairCoord = {
                                ayahIdx: group.ayahIdx,
                                wordIdx: w.wordIdx,
                                key: w.key,
                              };
                              manualRepairCoordRef.current = repairCoord;
                              setPendingRepairTarget(repairCoord);
                              lastWrongCoordRef.current = repairCoord;
                              playSingleCorrectWord(
                                group.ayahEntry,
                                w.wordIdx,
                                w.raw,
                                wrongMistakeObj?.hint,
                                wrongMistakeObj?.spokenWord,
                                group.ayahIdx,
                              );
                            };
                            const handleTapWordSpeakerBtn = (
                              e: React.MouseEvent,
                            ) => {
                              e.stopPropagation();
                              const repairCoord = {
                                ayahIdx: group.ayahIdx,
                                wordIdx: w.wordIdx,
                                key: w.key,
                              };
                              manualRepairCoordRef.current = repairCoord;
                              setPendingRepairTarget(repairCoord);
                              lastWrongCoordRef.current = repairCoord;
                              playSingleCorrectWord(
                                group.ayahEntry,
                                w.wordIdx,
                                w.raw,
                                wrongMistakeObj?.hint,
                                wrongMistakeObj?.spokenWord,
                                group.ayahIdx,
                              );
                            };
                            return (
                              <span
                                key={w.key}
                                className={`inline-flex items-center gap-1.5 rounded-xl border border-rose-500/80 bg-rose-950/60 px-2 py-0.5 font-bold text-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.3)] transition-all ${
                                  isSelectedRepair ? 'ring-2 ring-[#FCE38A]' : ''
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={handleTapWrongWordText}
                                  className="cursor-pointer text-right focus:outline-none"
                                  title={`اضغط لسماع نطق كلمة ${w.raw} بصوت الشيخ ${activeSheikhObj.shortNameAr} ثم أعد قراءتها`}
                                >
                                  {w.raw}
                                </button>
                                <button
                                  type="button"
                                  onClick={handleTapWordSpeakerBtn}
                                  title={`استماع لنطق كلمة ${w.raw} بصوت الشيخ ${activeSheikhObj.shortNameAr}`}
                                  aria-label={`استماع لنطق كلمة ${w.raw} بصوت الشيخ`}
                                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-[#FCE38A] bg-[#161103] px-2 text-[11px] font-extrabold text-[#FCE38A] shadow hover:bg-[#C9A227] hover:text-black active:scale-90"
                                >
                                  <Volume2 className="h-3 w-3" />
                                  <span>استماع</span>
                                </button>
                              </span>
                            );
                          }
                          if (w.status === 'sheikh') {
                            return (
                              <span
                                key={w.key}
                                className="font-bold text-[#FCE38A] drop-shadow-[0_0_6px_rgba(252,227,138,0.4)]"
                              >
                                {w.raw}
                              </span>
                            );
                          }
                          const isCurrentCursorWord =
                            isCurrentActiveAyah && w.wordIdx === wordIdx;
                          if (w.status === 'active') {
                            const revealPct = Math.min(100, Math.max(0, w.pct ?? 100));
                            const isLiveLeading =
                              activeWordReveal?.key === w.key;
                            return (
                              <span
                                key={w.key}
                                ref={isLiveLeading || isCurrentCursorWord ? activeCursorRef : undefined}
                                className="relative inline-block font-bold"
                              >
                                <span
                                  aria-hidden="true"
                                  className="select-none text-[#C9A227]/25"
                                >
                                  {w.raw}
                                </span>
                                <span
                                  style={{
                                    clipPath: `inset(0 0 0 ${Math.max(0, 100 - revealPct)}%)`,
                                  }}
                                  className="absolute inset-0 text-emerald-300 drop-shadow-[0_0_6px_rgba(52,211,153,0.45)]"
                                >
                                  {w.raw}
                                </span>
                              </span>
                            );
                          }
                          if (w.status === 'correct' || w.status === 'hint') {
                            return (
                              <span
                                key={w.key}
                                ref={isCurrentCursorWord ? activeCursorRef : undefined}
                                className="font-bold text-emerald-400 drop-shadow-[0_0_5px_rgba(16,185,129,0.35)]"
                              >
                                {w.raw}
                              </span>
                            );
                          }
                          // Hidden word placeholder
                          return (
                            <span
                              key={w.key}
                              ref={isCurrentCursorWord ? activeCursorRef : undefined}
                              aria-hidden="true"
                              className={`inline-block select-none px-1 text-lg font-normal tracking-widest transition-colors ${
                                isCurrentCursorWord && tasmeeStarted && basmalahPhase === 'done'
                                  ? 'text-[#FCE38A]/70'
                                  : 'text-[#C9A227]/30'
                              }`}
                            >
                              ····
                            </span>
                          );
                        })}

                        <span
                          ref={isCurrentActiveAyah || isRepairHere ? activeCircleRef : undefined}
                          className={`font-mono-num inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-extrabold transition-all ${
                            group.isAyahComplete
                              ? 'border-2 border-[#FCE38A] bg-[#C9A227] text-black shadow-[0_0_12px_rgba(201,162,39,0.45)]'
                              : isCurrentActiveAyah
                                ? 'border-2 border-[#FCE38A] bg-[#1C1504] text-[#FCE38A] shadow-[0_0_10px_rgba(252,227,138,0.35)]'
                                : 'border border-[#C9A227]/55 bg-[#110D03] text-[#C9A227]/80'
                          }`}
                        >
                          {toArabicDigits(group.ayahEntry.ayah.n)}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>

                {completedAllSurah && (
                  <div className="mt-4 rounded-2xl border border-[#C9A227] bg-[#141004] p-3 text-center text-xs font-bold text-[#FCE38A]">
                    ما شاء الله! أتممت السورة — اضغط «انهاء الاختبار» لعرض النتيجة الكاملة
                  </div>
                )}
              </div>
            </div>

            {/* Optional Correction or Hint Banner */}
            {correctionDetail && (
              <div className="shrink-0 border-t border-[#C9A227]/30 bg-[#120E04] px-3 py-2 text-center">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#C9A227]">
                  <span>
                    تصحيح الشيخ {correctionDetail.sheikhNameAr} (آية {toArabicDigits(correctionDetail.ayahNumber)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setCorrectionDetail(null)}
                    className="text-[10px] text-zinc-400 underline"
                  >
                    إخفاء
                  </button>
                </div>
                <p className="mt-1 text-sm font-bold text-white">
                  الصح بالتجويد:{' '}
                  <span className="font-quran text-xl font-bold text-emerald-400">
                    «{correctionDetail.expectedWord}»
                  </span>
                </p>
                {correctionDetail.hint && (
                  <p className="mt-0.5 text-[11px] font-semibold text-[#FCE38A]">
                    {correctionDetail.hint}
                  </p>
                )}
              </div>
            )}

            {correctingNotice && !correctionDetail && (
              <p className="shrink-0 border-t border-[#C9A227]/30 bg-[#141004] px-3 py-1.5 text-center text-xs font-bold text-[#FCE38A]">
                {correctingNotice}
              </p>
            )}

            {(micError || audioErr) && (
              <p className="shrink-0 bg-black px-3 py-1 text-center text-xs font-bold text-rose-400">
                {micError || audioErr}
              </p>
            )}

            {(showTypingBar || micPermissionState === 'denied' || micPermissionState === 'unsupported') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const tokens = answerInput.trim().split(/\s+/).filter(Boolean);
                  if (tokens.length > 0) {
                    processWords(tokens);
                    setAnswerInput('');
                  }
                }}
                className="flex w-full gap-2 border-t border-[#C9A227]/30 bg-[#080602] p-2"
              >
                <input
                  type="text"
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="اكتب الكلمات هنا للتحقق..."
                  className="flex-1 rounded-xl border border-[#C9A227] bg-black px-3 py-2 text-xs text-white outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[36px] rounded-xl bg-[#C9A227] px-3 text-xs font-bold text-black"
                >
                  تحقق
                </button>
              </form>
            )}

            {/* CLEAN BOTTOM CONTROLS: RIGHT = "انهاء الاختبار", LEFT = "ايقاف مؤقت / كمل القراءة", NOTHING IN BETWEEN */}
            <footer className="shrink-0 border-t border-[#C9A227]/50 bg-[#060502] px-4 py-3">
              <div dir="rtl" className="flex items-center justify-between gap-4">
                {/* Right side in RTL: انهاء الاختبار */}
                <button
                  type="button"
                  onClick={() => finishTest(mistakes, hintsUsed, revealedMap)}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-6 text-sm font-extrabold text-black shadow-[0_0_20px_rgba(201,162,39,0.35)] transition-all active:scale-95"
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>انهاء الاختبار</span>
                </button>

                {/* Left side in RTL: ايقاف مؤقت / كمل القراءة */}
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

      {/* DEDICATED SURAH INDEX MODAL (فهرس 114 سورة) */}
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
              {filteredSurahsList.map((s) => (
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

      {/* DEDICATED SEARCH AYAH MODAL (بحث بالاسم أو الرقم أو النص) */}
      {searchModalOpen && allSurahs && (
        <div className="fixed inset-0 z-[60] flex w-full items-end justify-center bg-black/90">
          <div className="animate-sheet-up flex max-h-[85dvh] w-full flex-col rounded-t-3xl border-t-2 border-x-2 border-[#C9A227] bg-[#050401] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#C9A227]/35 pb-3">
              <h3 className="text-sm font-bold text-[#FCE38A]">
                بحث عن الآية بالاسم أو الرقم أو الكلمة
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
                placeholder="اكتب كلمة من الآية، اسم السورة، أو رقم الآية (255)..."
                autoFocus
                className="w-full rounded-xl border border-[#C9A227]/60 bg-black py-2.5 pr-9 pl-3 text-xs text-white outline-none focus:border-[#C9A227]"
              />
            </div>

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto touch-pan-y">
              {ayahSearchResults.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-400">
                  اكتب حرفين أو رقم الآية للبحث المباشر والانتقال للاختبار
                </p>
              ) : (
                ayahSearchResults.map(({surah, ayah}) => (
                  <button
                    key={ayah.id}
                    type="button"
                    onClick={() => {
                      setSelectedSurahNum(surah.n);
                      setStartAyahNum(ayah.n);
                      setSearchModalOpen(false);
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
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SHEIKH PICKER OVERLAY: الحصري - المنشاوي - عبد الباسط - ماهر المعيقلي */}
      {sheikhModalOpen && (
        <div className="fixed inset-0 z-[60] flex w-full items-end justify-center bg-black/90">
          <div className="animate-sheet-up flex max-h-[85dvh] w-full flex-col rounded-t-3xl border-t-2 border-x-2 border-[#C9A227] bg-[#050401] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#C9A227]/35 pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#FCE38A]">
                  تغيير الشيخ للتصحيح والتجويد
                </h3>
                <p className="text-[11px] text-zinc-400">
                  اختر القارئ المعتمد عند الضغط على «الشيخ يصححلي»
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
                الشيوخ الأساسيون للتصحيح:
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
                        <p
                          className={`text-[10px] ${
                            isSelected ? 'text-black/80' : 'text-[#C9A227]'
                          }`}
                        >
                          {r.nameAr} · {r.styleAr}
                        </p>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => playCorrectionAyah(r.id)}
                      aria-label={`استماع لصوت ${r.shortNameAr}`}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                        isSelected
                          ? 'border-black/40 bg-black/15 text-black'
                          : 'border-[#C9A227]/50 bg-black text-[#FCE38A]'
                      }`}
                    >
                      {isPlayingCorrection && isSelected ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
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
                        <p
                          className={`text-[10px] ${
                            isSelected ? 'text-black/75' : 'text-[#C9A227]'
                          }`}
                        >
                          {r.styleAr}
                        </p>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => playCorrectionAyah(r.id)}
                      aria-label={`استماع لصوت ${r.shortNameAr}`}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                        isSelected
                          ? 'border-black/40 bg-black/15 text-black'
                          : 'border-[#C9A227]/50 bg-black text-[#FCE38A]'
                      }`}
                    >
                      {isPlayingCorrection && isSelected ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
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
