import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Clock,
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
  matchSpelledMuqattaatTokens,
  normalizeQuranWord,
  tokenizeArabicAyah,
} from '../utils/recitationMatcher';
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

interface HaltedMistakeState {
  ayahIdx: number;
  wordIdx: number;
  key: string;
  ayahEntry: AyahEntry;
  expectedWord: string;
  spokenWord: string;
  hint: string | null;
}

interface ActiveWordRevealState {
  ayahIdx: number;
  wordIdx: number;
  key: string;
  raw: string;
  pct: number;
  isRepair: boolean;
}

function getArabicWordTimingMs(rawWord: string): number {
  const letters = rawWord.replace(/[\s\u0610-\u061A\u064B-\u0652\u0654-\u065F\u06D6-\u06ED\uFEFF]/g, '');
  let units = 0;
  for (const ch of letters) {
    if (ch === '\u0653' || ch === '\u0670' || 'اويى'.includes(ch)) {
      units += 1.5;
    } else if (/[\u0621-\u064A]/.test(ch)) {
      units += 1.0;
    }
  }
  return Math.max(360, Math.min(1080, Math.round(units * 86)));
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

  const [answerInput, setAnswerInput] = useState('');
  const [showTypingBar, setShowTypingBar] = useState(false);
  const [listening, setListening] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState<
    'idle' | 'granted' | 'denied' | 'unsupported'
  >('idle');
  const [micError, setMicError] = useState<string | null>(null);
  const [activeWordReveal, setActiveWordReveal] =
    useState<ActiveWordRevealState | null>(null);
  const [waveLevels, setWaveLevels] = useState<number[]>(() =>
    Array.from({length: 12}, () => 14),
  );
  const [elapsedSec, setElapsedSec] = useState(0);

  useHardwareBack(true, onClose);
  useHardwareBack(indexModalOpen, () => setIndexModalOpen(false));
  useHardwareBack(searchModalOpen, () => setSearchModalOpen(false));
  useHardwareBack(sheikhModalOpen, () => setSheikhModalOpen(false));

  const vadStreamRef = useRef<MediaStream | null>(null);
  const vadCtxRef = useRef<AudioContext | null>(null);
  const vadAnalyserRef = useRef<AnalyserNode | null>(null);
  const vadRecorderRef = useRef<MediaRecorder | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const vadNoiseFloorRef = useRef(0.014);
  const vadNoiseSamplesRef = useRef<number[]>([]);
  const vadLastTickAtRef = useRef(0);
  const vadWaveTickAtRef = useRef(0);
  const vadStateRef = useRef({
    speakingOnsetMs: 0,
    wordRevealing: false,
    activeKey: '',
    pct: 0,
    sustainedVoiceMs: 0,
    silenceAfterStartMs: 0,
    idleWaitMs: 0,
    cooldownMs: 0,
    hasSpokenAnyWord: false,
  });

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
  const revealedCount = Object.keys(revealedMap).length;
  const correctWordsCount = useMemo(
    () => Object.values(revealedMap).filter((v) => v === 'correct').length,
    [revealedMap],
  );

  // Visible ayahs in Mushaf box: pre-start shows numbered circles ① ② ③; active reading keeps revealed words + upcoming circles
  const visibleMushafAyahs = useMemo(() => {
    const limit = Math.min(preparedAyahs.length, Math.max(45, ayahIdx + 20));
    return preparedAyahs.slice(0, limit).map((entry, idx) => {
      const words: Array<{
        key: string;
        wordIdx: number;
        raw: string;
        status: 'correct' | 'hint' | 'wrong' | 'sheikh';
        delayMs: number;
      }> = [];
      for (let w = 0; w < entry.tokens.length; w++) {
        const key = `${idx}-${w}`;
        if (sheikhIntroKeys[key]) {
          words.push({
            key,
            wordIdx: w,
            raw: entry.tokens[w].raw,
            status: 'sheikh',
            delayMs: w * 140,
          });
          continue;
        }
        const st = revealedMap[key];
        if (!st) continue;
        words.push({
          key,
          wordIdx: w,
          raw: entry.tokens[w].raw,
          status: st,
          delayMs: revealDelayMapRef.current[key] ?? 0,
        });
      }
      const isAyahComplete =
        entry.tokens.length > 0 && words.length === entry.tokens.length;
      return {
        ayahIdx: idx,
        ayahEntry: entry,
        words,
        isAyahComplete,
      };
    });
  }, [ayahIdx, preparedAyahs, revealedMap, sheikhIntroKeys]);

  // Keep active ayah / newest word comfortably visible inside Mushaf box
  useEffect(() => {
    if (activeCircleRef.current) {
      try {
        activeCircleRef.current.scrollIntoView({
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
  }, [revealedCount, ayahIdx, sheikhIntroKeys]);

  const stopBasmalahPlayback = useCallback(() => {
    if (basmalahDelayTimerRef.current !== null) {
      window.clearTimeout(basmalahDelayTimerRef.current);
      basmalahDelayTimerRef.current = null;
    }
    if (basmalahAudioRef.current) {
      basmalahAudioRef.current.onended = null;
      basmalahAudioRef.current.onerror = null;
      basmalahAudioRef.current.pause();
      basmalahAudioRef.current.currentTime = 0;
    }
  }, []);

  const resetVadCounters = useCallback((preserveHasSpoken = false) => {
    const prevSpoken = vadStateRef.current.hasSpokenAnyWord;
    vadStateRef.current = {
      speakingOnsetMs: 0,
      wordRevealing: false,
      activeKey: '',
      pct: 0,
      sustainedVoiceMs: 0,
      silenceAfterStartMs: 0,
      idleWaitMs: 0,
      cooldownMs: 0,
      hasSpokenAnyWord: preserveHasSpoken ? prevSpoken : false,
    };
    setActiveWordReveal(null);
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
    if (vadRafRef.current !== null) {
      window.cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (vadRecorderRef.current && vadRecorderRef.current.state !== 'inactive') {
      try {
        vadRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    vadRecorderRef.current = null;
    if (vadCtxRef.current) {
      vadCtxRef.current.close().catch(() => {});
      vadCtxRef.current = null;
    }
    vadAnalyserRef.current = null;
    if (vadStreamRef.current) {
      for (const track of vadStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      vadStreamRef.current = null;
    }
    setListening(false);
    setWaveLevels(Array.from({length: 12}, () => 14));
    resetVadCounters(false);
  }, [resetVadCounters, stopBasmalahPlayback]);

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

  // Word-by-word slow-motion matcher with single-word repair & continuous uninterrupted tracking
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

      let aIdx = snap.ayahIdx;
      let wIdx = snap.wordIdx;
      const nextMap = {...snap.revealedMap};
      let nextMistakes = [...snap.mistakes];
      let lastErr: MistakeLog | null = snap.latestMistake;
      let activeRepair = snap.pendingRepairTarget;
      let finishedAll = false;
      let revealBatchIdx = 0;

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

      // If user repeats Basmalah right before their very first word (since Sheikh already recited it), skip it cleanly
      if (
        Object.keys(nextMap).length === 0 &&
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
      for (let back = 0; back < 4; back++) {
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

      for (let tIdx = 0; tIdx < tokensToProcess.length; tIdx++) {
        const spoken = tokensToProcess[tIdx];
        while (
          aIdx < preparedAyahs.length &&
          wIdx >= preparedAyahs[aIdx].tokens.length
        ) {
          aIdx++;
          wIdx = 0;
        }

        // 1) Check explicit tapped repair word (when user clicked 🔊 on an earlier red word)
        const repairCoord = activeRepair || lastWrongCoordRef.current;
        if (repairCoord && nextMap[repairCoord.key] === 'wrong') {
          const repairAyah = preparedAyahs[repairCoord.ayahIdx];
          const repairTok = repairAyah?.tokens[repairCoord.wordIdx];
          if (repairAyah && repairTok) {
            const repairCheck = checkWordMatch(spoken, repairTok);
            const curTarget = preparedAyahs[aIdx]?.tokens[wIdx];
            const matchesCurrentCursor = curTarget
              ? checkWordMatch(spoken, curTarget).isMatch
              : false;

            if (
              repairCheck.isMatch &&
              (Boolean(activeRepair) || !matchesCurrentCursor || repairCoord.key === `${aIdx}-${wIdx}`)
            ) {
              nextMap[repairCoord.key] = 'correct';
              revealDelayMapRef.current[repairCoord.key] = Math.min(
                revealBatchIdx * 90,
                360,
              );
              revealBatchIdx++;
              nextMistakes = nextMistakes.filter(
                (m) =>
                  !(
                    m.ayahNumber === repairAyah.ayah.n &&
                    m.expectedWord === repairTok.raw
                  ),
              );
              if (repairCoord.ayahIdx === aIdx && repairCoord.wordIdx === wIdx) {
                advanceCursor();
              }
              activeRepair = null;
              lastWrongCoordRef.current = null;
              lastErr = null;
              continue;
            }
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

        // Handle Uthmani joined tokens like يَٰٓأَيُّهَا when SpeechRecognition emits "يا أيها" as 2 words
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
          nextMap[key] = 'correct';
          revealDelayMapRef.current[key] = Math.min(revealBatchIdx * 90, 360);
          revealBatchIdx++;
          recentCorrectWords.unshift(expected);
          if (recentCorrectWords.length > 4) recentCorrectWords.pop();
          activeRepair = null;
          lastWrongCoordRef.current = null;
          lastErr = null;
          if (extraTokensConsumed > 0) tIdx += extraTokensConsumed;
          advanceCursor();
        } else {
          // Check next 1 word ahead ONLY if user skipped the current word and already pronounced the next word
          let lookaheadMatched = false;
          let probeA = aIdx;
          let probeW = wIdx + 1;
          while (
            probeA < preparedAyahs.length &&
            probeW >= preparedAyahs[probeA].tokens.length
          ) {
            probeA++;
            probeW = 0;
          }
          if (probeA < preparedAyahs.length) {
            const aheadToken = preparedAyahs[probeA].tokens[probeW];
            const aheadCheck = checkWordMatch(spoken, aheadToken);
            if (aheadCheck.isMatch && aheadToken.norm.length >= 2) {
              if (!nextMap[key]) {
                nextMap[key] = 'wrong';
                revealDelayMapRef.current[key] = Math.min(
                  revealBatchIdx * 90,
                  360,
                );
                revealBatchIdx++;
                nextMistakes.push({
                  ayahNumber: targetAyah.ayah.n,
                  expectedWord: expected.raw,
                  spokenWord: '—',
                  hint: 'سقطت الكلمة أثناء القراءة',
                });
              }
              const matchedKey = `${probeA}-${probeW}`;
              nextMap[matchedKey] = 'correct';
              revealDelayMapRef.current[matchedKey] = Math.min(
                revealBatchIdx * 90,
                360,
              );
              revealBatchIdx++;
              recentCorrectWords.unshift(aheadToken);
              if (recentCorrectWords.length > 4) recentCorrectWords.pop();
              aIdx = probeA;
              wIdx = probeW;
              advanceCursor();
              activeRepair = null;
              lastWrongCoordRef.current = null;
              lastErr = null;
              lookaheadMatched = true;
            }
          }

          if (!lookaheadMatched) {
            // Ignore STT echo/duplicate of recently spoken correct words so it NEVER turns upcoming words red
            const isRecentEcho = recentCorrectWords.some(
              (prevTok) => checkWordMatch(spoken, prevTok).isMatch,
            );
            if (isRecentEcho) {
              continue;
            }

            // Highlight ONLY this 1 single word red and WAIT here (NEVER cascade down the rest of the Surah!)
            if (nextMap[key] !== 'wrong') {
              nextMap[key] = 'wrong';
              revealDelayMapRef.current[key] = 0;
              const errItem: MistakeLog = {
                ayahNumber: targetAyah.ayah.n,
                expectedWord: expected.raw,
                spokenWord: spoken,
                hint: check.wrongLetterHint,
              };
              nextMistakes.push(errItem);
              lastErr = errItem;
            }
            lastWrongCoordRef.current = {ayahIdx: aIdx, wordIdx: wIdx, key};
            activeRepair = {ayahIdx: aIdx, wordIdx: wIdx, key};
          }
        }
      }

      if (aIdx >= preparedAyahs.length) {
        finishedAll = true;
      }

      setRevealedMap(nextMap);
      setMistakes(nextMistakes);
      setLatestMistake(lastErr);
      setHaltedMistake(null);
      setPendingRepairTarget(activeRepair);
      if (!lastErr) {
        setCorrectionDetail(null);
      }
      setAyahIdx(Math.min(aIdx, Math.max(0, preparedAyahs.length - 1)));
      setWordIdx(wIdx);
      if (finishedAll) {
        setCompletedAllSurah(true);
      }
    },
    [preparedAyahs, sheikhIntroKeys],
  );

  const preparedAyahsRef = useRef(preparedAyahs);
  preparedAyahsRef.current = preparedAyahs;

  // Commit 1 single word GREEN or RED from the live VAD stream (never cascades across the Surah)
  const commitVadWordResult = useCallback(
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
        nextMap[key] = 'correct';
        revealDelayMapRef.current[key] = 0;
        nextMistakes = nextMistakes.filter(
          (m) => !(m.ayahNumber === entry.ayah.n && m.expectedWord === tok.raw),
        );
        nextLastErr = null;
        lastWrongCoordRef.current = null;
        setPendingRepairTarget(null);
        setCorrectionDetail(null);

        let nextA = targetA;
        let nextW = targetW + 1;
        while (nextA < list.length && nextW >= list[nextA].tokens.length) {
          nextA++;
          nextW = 0;
        }
        if (nextA >= list.length) {
          setCompletedAllSurah(true);
        }
        setAyahIdx(Math.min(nextA, Math.max(0, list.length - 1)));
        setWordIdx(nextW);
      } else {
        if (nextMap[key] !== 'wrong') {
          nextMap[key] = 'wrong';
          revealDelayMapRef.current[key] = 0;
          const errItem: MistakeLog = {
            ayahNumber: entry.ayah.n,
            expectedWord: tok.raw,
            spokenWord: 'توقف أو نطق غير مكتمل',
            hint: 'اضغط 🔊 لسماع الكلمة بصوت الشيخ ثم كررها لإكمال القراءة.',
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
      }

      setRevealedMap(nextMap);
      setMistakes(nextMistakes);
      setLatestMistake(nextLastErr);
      setHaltedMistake(null);
    },
    [],
  );

  // Silent single continuous MediaRecorder + Web Audio AnalyserNode VAD mic (ZERO SpeechRecognition, ZERO beep!)
  const startVadMic = useCallback(async () => {
    setMicError(null);
    pausedByUserRef.current = false;
    shouldKeepListeningRef.current = true;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicPermissionState('unsupported');
      setShowTypingBar(true);
      setMicError('المتصفح لا يدعم الوصول للميكروفون — يمكنك الكتابة أدناه.');
      return;
    }

    if (listeningRef.current && vadStreamRef.current) {
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      if (
        !shouldKeepListeningRef.current ||
        pausedByUserRef.current ||
        stateRef.current.finishedScore !== null
      ) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      vadStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;

      if (!AudioCtx) {
        setMicPermissionState('unsupported');
        setShowTypingBar(true);
        return;
      }

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      vadCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser); // Never connected to ctx.destination -> 100% silent
      vadAnalyserRef.current = analyser;

      if (typeof MediaRecorder !== 'undefined') {
        try {
          const recorder = new MediaRecorder(stream);
          recorder.ondataavailable = () => {
            // Keeps continuous hardware audio stream engaged without closing on silence
          };
          vadRecorderRef.current = recorder;
          recorder.start(1000);
        } catch {
          // AudioContext + AnalyserNode still drives VAD cleanly even if MediaRecorder isn't available
        }
      }

      vadNoiseSamplesRef.current = [];
      vadNoiseFloorRef.current = 0.014;
      vadLastTickAtRef.current = performance.now();
      vadWaveTickAtRef.current = 0;
      resetVadCounters(true);
      listeningRef.current = true;
      setListening(true);
      setMicPermissionState('granted');

      const timeBuf = new Uint8Array(analyser.fftSize);
      const freqBuf = new Uint8Array(analyser.frequencyBinCount);

      const stepVad = (now: number) => {
        if (
          !shouldKeepListeningRef.current ||
          !vadAnalyserRef.current ||
          pausedByUserRef.current ||
          stateRef.current.finishedScore !== null
        ) {
          vadRafRef.current = null;
          return;
        }

        const dt = Math.min(80, Math.max(8, now - vadLastTickAtRef.current));
        vadLastTickAtRef.current = now;

        const an = vadAnalyserRef.current;
        an.getByteTimeDomainData(timeBuf);
        an.getByteFrequencyData(freqBuf);

        let sumSq = 0;
        for (let i = 0; i < timeBuf.length; i++) {
          const centered = (timeBuf[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / timeBuf.length);

        // Adaptive ambient room noise calibration during initial 320ms
        if (vadNoiseSamplesRef.current.length < 18) {
          vadNoiseSamplesRef.current.push(rms);
          const avg =
            vadNoiseSamplesRef.current.reduce((a, b) => a + b, 0) /
            vadNoiseSamplesRef.current.length;
          vadNoiseFloorRef.current = Math.max(0.008, Math.min(0.032, avg));
        }

        const speechThreshold = Math.max(0.02, vadNoiseFloorRef.current * 2.15);
        const silenceThreshold = speechThreshold * 0.78;
        const isSpeaking = rms >= speechThreshold;

        // Drive live sound wave bar visualization (~18fps)
        if (now - vadWaveTickAtRef.current >= 55) {
          vadWaveTickAtRef.current = now;
          const nextBars: number[] = [];
          for (let b = 0; b < 12; b++) {
            const bin = freqBuf[2 + b * 2] || 0;
            const normalized = Math.min(
              100,
              Math.max(12, Math.round((bin / 210) * 100 + (isSpeaking ? 18 : 0))),
            );
            nextBars.push(normalized);
          }
          setWaveLevels(nextBars);
        }

        const vs = vadStateRef.current;
        const snap = stateRef.current;
        const list = preparedAyahsRef.current;

        if (
          ignoreMicAudioRef.current ||
          snap.isPaused ||
          snap.finishedScore !== null ||
          list.length === 0
        ) {
          vs.speakingOnsetMs = 0;
          vs.silenceAfterStartMs = 0;
          vs.idleWaitMs = 0;
          if (vs.wordRevealing) {
            vs.wordRevealing = false;
            vs.pct = 0;
            setActiveWordReveal(null);
          }
          vadRafRef.current = window.requestAnimationFrame(stepVad);
          return;
        }

        // Determine active target word (repair word if tapped 🔊, or current cursor word)
        const repairTarget = snap.pendingRepairTarget;
        const targetA =
          repairTarget && snap.revealedMap[repairTarget.key] === 'wrong'
            ? repairTarget.ayahIdx
            : snap.ayahIdx;
        const targetW =
          repairTarget && snap.revealedMap[repairTarget.key] === 'wrong'
            ? repairTarget.wordIdx
            : snap.wordIdx;

        const targetEntry = list[targetA];
        const targetTok = targetEntry?.tokens[targetW];
        if (!targetEntry || !targetTok) {
          vadRafRef.current = window.requestAnimationFrame(stepVad);
          return;
        }

        const targetKey = `${targetA}-${targetW}`;
        const isRepairMode = snap.revealedMap[targetKey] === 'wrong';

        if (vs.activeKey !== targetKey) {
          vs.activeKey = targetKey;
          vs.wordRevealing = false;
          vs.pct = 0;
          vs.sustainedVoiceMs = 0;
          vs.silenceAfterStartMs = 0;
          vs.speakingOnsetMs = 0;
          vs.idleWaitMs = 0;
        }

        if (vs.cooldownMs > 0) {
          vs.cooldownMs = Math.max(0, vs.cooldownMs - dt);
          vadRafRef.current = window.requestAnimationFrame(stepVad);
          return;
        }

        const expectedWordMs = getArabicWordTimingMs(targetTok.raw);

        if (!vs.wordRevealing) {
          if (isSpeaking) {
            vs.speakingOnsetMs += dt;
            vs.idleWaitMs = 0;
            if (vs.speakingOnsetMs >= 95) {
              vs.wordRevealing = true;
              vs.hasSpokenAnyWord = true;
              vs.pct = 18;
              vs.sustainedVoiceMs = vs.speakingOnsetMs;
              vs.silenceAfterStartMs = 0;
              setActiveWordReveal({
                ayahIdx: targetA,
                wordIdx: targetW,
                key: targetKey,
                raw: targetTok.raw,
                pct: 18,
                isRepair: isRepairMode,
              });
            }
          } else {
            vs.speakingOnsetMs = Math.max(0, vs.speakingOnsetMs - dt * 1.5);
            // If user already started reciting and pauses too long (> 4.8s), mark ONLY this waiting word RED with 🔊
            if (!isRepairMode && vs.hasSpokenAnyWord) {
              vs.idleWaitMs += dt;
              if (vs.idleWaitMs >= 4800) {
                vs.idleWaitMs = 0;
                commitVadWordResult(targetA, targetW, 'wrong', false);
              }
            }
          }
        } else {
          // Word is actively unveiling letter-by-letter as voice sustains
          if (rms >= silenceThreshold) {
            vs.silenceAfterStartMs = 0;
            vs.sustainedVoiceMs += dt;
            const nextPct = Math.min(
              100,
              Math.round(18 + (vs.sustainedVoiceMs / expectedWordMs) * 82),
            );
            if (nextPct !== vs.pct) {
              vs.pct = nextPct;
              setActiveWordReveal({
                ayahIdx: targetA,
                wordIdx: targetW,
                key: targetKey,
                raw: targetTok.raw,
                pct: nextPct,
                isRepair: isRepairMode,
              });
            }

            // Continuous connected recitation moves smoothly to next word after sustained duration + cooldown
            if (vs.sustainedVoiceMs >= expectedWordMs * 1.18) {
              vs.wordRevealing = false;
              vs.pct = 0;
              vs.sustainedVoiceMs = 0;
              vs.speakingOnsetMs = 0;
              vs.cooldownMs = 155;
              setActiveWordReveal(null);
              commitVadWordResult(targetA, targetW, 'correct', isRepairMode);
            }
          } else {
            vs.silenceAfterStartMs += dt;
            // User finished speaking this word and paused -> lock GREEN immediately if real word duration spoken,
            // or mark ONLY this word RED if it was a tiny abrupt clipped hesitation (< 210ms)
            if (vs.silenceAfterStartMs >= 190) {
              const spokenEnough =
                vs.sustainedVoiceMs >= Math.min(260, expectedWordMs * 0.45);
              vs.wordRevealing = false;
              vs.pct = 0;
              vs.sustainedVoiceMs = 0;
              vs.silenceAfterStartMs = 0;
              vs.speakingOnsetMs = 0;
              vs.cooldownMs = 110;
              setActiveWordReveal(null);
              commitVadWordResult(
                targetA,
                targetW,
                spokenEnough ? 'correct' : 'wrong',
                isRepairMode,
              );
            }
          }
        }

        vadRafRef.current = window.requestAnimationFrame(stepVad);
      };

      vadRafRef.current = window.requestAnimationFrame(stepVad);
    } catch {
      listeningRef.current = false;
      setListening(false);
      setMicPermissionState('denied');
      setShowTypingBar(true);
      setMicError('يرجى السماح بالميكروفون أو الكتابة أدناه للتصحيح.');
    }
  }, [commitVadWordResult, resetVadCounters]);

  // 1) Play chosen Sheikh's REAL MP3 "بسم الله الرحمن الرحيم" ONCE at the start
  // 2) Wait 1 second after Basmalah ends, then silently open continuous VAD mic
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

    basmalahPlayedRef.current = true;
    setBasmalahPhase('playing');

    // On Al-Fatiha starting from Ayah 1, the Sheikh recites Ayah 1 (Basmalah) so user continues from "الحمد لله رب العالمين"
    if (selectedSurahNum === 1 && startAyahNum === 1 && preparedAyahs.length > 1) {
      const a1 = preparedAyahs[0];
      const introMap: Record<string, boolean> = {};
      for (let w = 0; w < a1.tokens.length; w++) {
        introMap[`0-${w}`] = true;
      }
      setSheikhIntroKeys(introMap);
      setAyahIdx(1);
      setWordIdx(0);
    }

    if (!basmalahAudioRef.current) {
      basmalahAudioRef.current = new Audio();
    }
    const basmalahAudio = basmalahAudioRef.current;
    const basmalahUrl = getAyahAudioUrl(correctionSheikh, 1, 1);

    void resolveOfflinePlayableUrl(basmalahUrl).then((playableUrl) => {
      if (pausedByUserRef.current || stateRef.current.finishedScore !== null) {
        return;
      }
      basmalahAudio.src = playableUrl;
      basmalahAudio.onended = () => {
        basmalahAudio.onended = null;
        basmalahAudio.onerror = null;
        openMicAfterDelay(1000);
      };
      basmalahAudio.onerror = () => {
        basmalahAudio.onended = null;
        basmalahAudio.onerror = null;
        openMicAfterDelay(350);
      };
      basmalahAudio.play().catch(() => {
        basmalahAudio.onended = null;
        basmalahAudio.onerror = null;
        openMicAfterDelay(350);
      });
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

  // Tap red word or "الشيخ يصححلي" -> Plays real Sheikh MP3 without closing/restarting mic (NO mic beep!)
  const playCorrectionAyah = (
    reciterId: ReciterId,
    ayahOverride?: AyahEntry,
    wordToExplain?: string,
    hintToExplain?: string | null,
    spokenWord?: string,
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
      audio.pause();
      audio.currentTime = 0;
      audio.playbackRate = 1;
      ignoreMicAudioRef.current = false;
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
      return;
    }

    stopSheikhWordPlayback();
    // Mute transcript processing while Sheikh recites instead of stopping/restarting mic (prevents beep!)
    ignoreMicAudioRef.current = true;

    const activeObj = getReciterById(reciterId);
    setCorrectingNotice(
      wordToExplain
        ? `الشيخ ${activeObj.shortNameAr} ينطق: «${wordToExplain}»`
        : `تلاوة الآية ${toArabicDigits(target.ayah.n)} بصوت الشيخ ${activeObj.shortNameAr}`,
    );

    if (wordToExplain) {
      setCorrectionDetail({
        ayahNumber: target.ayah.n,
        expectedWord: wordToExplain,
        spokenWord,
        hint:
          hintToExplain ||
          'انتبه لمخارج الحروف والهمزة والمد وحركات التشكيل كما يقرأها الشيخ.',
        sheikhNameAr: activeObj.shortNameAr,
      });
    }

    const releaseMute = () => {
      audio.playbackRate = 1;
      ignoreMicAudioRef.current = false;
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
    };

    const rawUrl = getAyahAudioUrl(reciterId, target.surah.n, target.ayah.n);
    setIsPlayingCorrection(true);
    void resolveOfflinePlayableUrl(rawUrl).then((playableUrl) => {
      audio.src = playableUrl;
      audio.playbackRate = wordToExplain ? 0.88 : 1;
      audio.onended = releaseMute;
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
    if (echoReleaseTimerRef.current !== null) {
      window.clearTimeout(echoReleaseTimerRef.current);
      echoReleaseTimerRef.current = null;
    }
    ignoreMicAudioRef.current = true;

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

    const releaseWordMute = () => {
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
      echoReleaseTimerRef.current = window.setTimeout(() => {
        echoReleaseTimerRef.current = null;
        resetVadCounters(true);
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
      const targetEntry =
        (targetIdx >= 0 ? preparedAyahs[targetIdx] : null) ||
        currentAyah ||
        preparedAyahs[0];
      if (targetEntry) {
        if ('wordIdx' in targetMistake) {
          playSingleCorrectWord(
            targetEntry,
            targetMistake.wordIdx,
            targetMistake.expectedWord,
            targetMistake.hint,
            targetMistake.spokenWord,
            targetIdx >= 0 ? targetIdx : undefined,
          );
        } else if (lastWrongCoordRef.current) {
          playSingleCorrectWord(
            targetEntry,
            lastWrongCoordRef.current.wordIdx,
            targetMistake.expectedWord,
            targetMistake.hint,
            targetMistake.spokenWord,
            lastWrongCoordRef.current.ayahIdx,
          );
        } else {
          playSingleCorrectWord(
            targetEntry,
            Math.max(0, wordIdx - 1),
            targetMistake.expectedWord,
            targetMistake.hint,
            targetMistake.spokenWord,
            targetIdx >= 0 ? targetIdx : undefined,
          );
        }
        return;
      }
    }

    const fallbackEntry = currentAyah || preparedAyahs[0];
    if (!fallbackEntry) return;
    const expectedToken =
      fallbackEntry.tokens[wordIdx] || fallbackEntry.tokens[0];
    if (expectedToken) {
      playSingleCorrectWord(
        fallbackEntry,
        fallbackEntry.tokens[wordIdx] ? wordIdx : 0,
        expectedToken.raw,
        'استمع لنطق الكلمة بصوت الشيخ المختار ثم واصل القراءة.',
      );
    }
  };

  const resetTest = () => {
    pausedByUserRef.current = false;
    releaseMic();
    stopSheikhWordPlayback();
    audioRef.current?.pause();
    basmalahPlayedRef.current = false;
    revealDelayMapRef.current = {};
    lastWrongCoordRef.current = null;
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
    setActiveWordReveal(null);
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
            {/* Top Status Strip inside Box */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/35 bg-[#0A0802] px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 font-bold">
                {basmalahPhase === 'playing' ? (
                  <span className="flex items-center gap-1.5 text-[#FCE38A]">
                    <Volume2 className="h-4 w-4 animate-pulse text-[#C9A227]" />
                    <span>
                      الشيخ {activeSheikhObj.shortNameAr} يقرأ: بسم الله الرحمن الرحيم...
                    </span>
                  </span>
                ) : basmalahPhase === 'waiting' ? (
                  <span className="flex items-center gap-1.5 text-[#FCE38A]">
                    <Clock className="h-4 w-4 text-[#C9A227]" />
                    <span>يفتح الميكروفون بصمت بعد لحظة...</span>
                  </span>
                ) : isPaused ? (
                  <span className="flex items-center gap-1.5 text-[#FCE38A]">
                    <Pause className="h-4 w-4 text-[#C9A227]" />
                    <span>إيقاف مؤقت — اضغط كمل لمتابعة القراءة</span>
                  </span>
                ) : listening ? (
                  <span className="flex items-center gap-2 text-emerald-400">
                    <Mic className="h-4 w-4 shrink-0" />
                    <span className="flex h-4 items-center gap-0.5" aria-hidden="true">
                      {waveLevels.map((lvl, bIdx) => (
                        <span
                          key={bIdx}
                          style={{height: `${lvl}%`}}
                          className="w-0.5 rounded-full bg-gradient-to-t from-[#C9A227] to-emerald-400 transition-[height] duration-75"
                        />
                      ))}
                    </span>
                    <span>المايك مفتوح صامت — اقرأ الآن</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void startVadMic();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#C9A227] px-2 py-0.5 text-[#FCE38A]"
                  >
                    <MicOff className="h-3.5 w-3.5 text-rose-400" />
                    <span>إعادة فتح الميكروفون</span>
                  </button>
                )}
              </div>

              <span className="font-mono-num text-[11px] font-bold text-[#C9A227]">
                الآية {toArabicDigits(currentAyah?.ayah.n || startAyahNum)} ·{' '}
                {revealedCount} كلمة
              </span>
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

                {/* Live Word-by-Word Slow Motion Flow + Remaining Golden Circles */}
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
                            const isActivelyRepairing =
                              activeWordReveal?.key === w.key &&
                              activeWordReveal.pct > 0;
                            return (
                              <span
                                key={w.key}
                                style={{animationDelay: `${w.delayMs}ms`}}
                                className={`animate-word-slow inline-flex items-center gap-1 rounded-xl px-2 py-0.5 font-bold transition-all ${
                                  isActivelyRepairing
                                    ? 'bg-emerald-600/35 text-emerald-300 ring-2 ring-emerald-400'
                                    : isSelectedRepair
                                      ? 'bg-rose-600/45 text-rose-300 ring-2 ring-[#FCE38A]'
                                      : 'bg-rose-600/30 text-rose-400 ring-1 ring-rose-500/80'
                                }`}
                              >
                                <span className="relative inline-block">
                                  <span>{w.raw}</span>
                                  {isActivelyRepairing && activeWordReveal && (
                                    <span
                                      dir="rtl"
                                      style={{
                                        clipPath: `inset(-8px 0 -8px ${Math.max(0, 100 - activeWordReveal.pct)}%)`,
                                        transition: 'clip-path 75ms linear',
                                      }}
                                      className="absolute inset-0 text-emerald-300"
                                    >
                                      {w.raw}
                                    </span>
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    playSingleCorrectWord(
                                      group.ayahEntry,
                                      w.wordIdx,
                                      w.raw,
                                      undefined,
                                      undefined,
                                      group.ayahIdx,
                                    )
                                  }
                                  title={`نطق كلمة ${w.raw} فقط بصوت الشيخ ${activeSheikhObj.shortNameAr}`}
                                  aria-label={`سماع نطق كلمة ${w.raw} بصوت الشيخ`}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#FCE38A] bg-[#161103] text-[#FCE38A] shadow active:scale-90"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              </span>
                            );
                          }
                          if (w.status === 'sheikh') {
                            return (
                              <span
                                key={w.key}
                                style={{animationDelay: `${w.delayMs}ms`}}
                                className="animate-word-slow font-bold text-[#FCE38A]"
                              >
                                {w.raw}
                              </span>
                            );
                          }
                          return (
                            <span
                              key={w.key}
                              style={{animationDelay: `${w.delayMs}ms`}}
                              className="animate-word-slow font-bold text-emerald-400"
                            >
                              {w.raw}
                            </span>
                          );
                        })}

                        {activeWordReveal &&
                          activeWordReveal.ayahIdx === group.ayahIdx &&
                          !activeWordReveal.isRepair &&
                          activeWordReveal.pct > 0 && (
                            <span
                              key={`active-${activeWordReveal.key}`}
                              dir="rtl"
                              style={{
                                clipPath: `inset(-8px 0 -8px ${Math.max(0, 100 - activeWordReveal.pct)}%)`,
                                transition: 'clip-path 75ms linear',
                              }}
                              className="inline-block py-0.5 font-bold text-emerald-300"
                            >
                              {activeWordReveal.raw}
                            </span>
                          )}

                        {group.words.length === 0 &&
                          !(
                            activeWordReveal &&
                            activeWordReveal.ayahIdx === group.ayahIdx &&
                            activeWordReveal.pct > 0
                          ) && (
                            <span
                              aria-hidden="true"
                              className={`inline-block h-4 rounded border-b border-dashed ${
                                isCurrentActiveAyah
                                  ? 'w-12 border-[#FCE38A]/70'
                                  : 'w-8 border-[#C9A227]/25'
                              }`}
                            />
                          )}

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
              </div>

              {completedAllSurah && (
                <div className="mt-4 rounded-2xl border border-[#C9A227] bg-[#141004] p-3 text-center text-xs font-bold text-[#FCE38A]">
                  ما شاء الله! أتممت السورة — اضغط «انهاء الاختبار» لعرض
                  النتيجة الكاملة
                </div>
              )}
            </div>

            {/* CENTER TOGGLE CONTROL BAR: إيقاف مؤقت  <->  كمل */}
            <div className="shrink-0 space-y-2 border-t border-[#C9A227]/45 bg-[#080602] px-3.5 py-2.5">
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePauseResume}
                  className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 px-4 text-sm font-extrabold transition-all active:scale-95 ${
                    isPaused
                      ? 'border-emerald-400 bg-emerald-600 text-white'
                      : 'border-[#C9A227] bg-[#161104] text-[#FCE38A]'
                  }`}
                >
                  <span>
                    {isPaused ? '▶️ كمل القراءة' : '⏸️ إيقاف مؤقت'}
                  </span>
                </button>
              </div>

              {correctionDetail && (
                <div className="rounded-2xl border-2 border-[#C9A227] bg-[#120E04] px-3 py-2 text-center">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#C9A227]">
                    <span>
                      تصحيح الشيخ {correctionDetail.sheikhNameAr} (آية{' '}
                      {toArabicDigits(correctionDetail.ayahNumber)})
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
                <p className="rounded-xl border border-[#C9A227] bg-[#141004] px-3 py-1.5 text-center text-xs font-bold text-[#FCE38A]">
                  {correctingNotice}
                </p>
              )}

              {(micError || audioErr) && (
                <p className="text-center text-xs font-bold text-rose-400">
                  {micError || audioErr}
                </p>
              )}

              {(showTypingBar ||
                micPermissionState === 'denied' ||
                micPermissionState === 'unsupported') && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const tokens = answerInput
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean);
                    if (tokens.length > 0) {
                      processWords(tokens);
                      setAnswerInput('');
                    }
                  }}
                  className="flex w-full gap-2"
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
            </div>
          </div>
        )}
      </div>

      {/* FIXED BOTTOM ACTION: "انهاء الاختبار" DURING ACTIVE TEST */}
      {finishedScore === null && tasmeeStarted && (
        <footer className="shrink-0 border-t border-[#C9A227]/60 bg-[#050401] px-3 py-2.5">
          <button
            type="button"
            onClick={() => finishTest(mistakes, hintsUsed, revealedMap)}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C9A227] text-base font-extrabold text-black shadow-[0_0_24px_rgba(201,162,39,0.35)]"
          >
            <Check className="h-5 w-5 stroke-[2.5]" />
            <span>انهاء الاختبار</span>
          </button>
        </footer>
      )}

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
