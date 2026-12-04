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
import {getAyahAudioUrl, getReciterById, RECITERS_50} from '../data/reciters';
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
      if (saved && RECITERS_50.some((r) => r.id === saved)) {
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
  const ignoreMicAudioRef = useRef(false);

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

  const preparedAyahs = useMemo(() => {
    return activeEntries.map((entry) => {
      let text = entry.ayah.t.replace(/[\uFEFF\u200B-\u200D]/g, '').trim();
      if (entry.ayah.n === 1 && entry.surah.n !== 1 && entry.surah.n !== 9) {
        const parts = text.split(/\s+/);
        if (parts.length > 4) {
          const head4 = parts.slice(0, 4).map((p) => normalizeQuranWord(p));
          if (
            head4[0] === 'بسم' &&
            head4[1] === 'الله' &&
            head4[2] === 'الرحمن' &&
            head4[3] === 'الرحيم'
          ) {
            text = parts.slice(4).join(' ').trim();
          }
        }
      }
      const tokens = tokenizeArabicAyah(text);
      return {
        ...entry,
        tokens,
      };
    });
  }, [activeEntries]);

  const surahAllNormsSet = useMemo(() => {
    const s = new Set<string>();
    for (const a of preparedAyahs) {
      for (const tok of a.tokens) {
        s.add(tok.norm);
        for (const v of tok.altVariants) {
          const vn = normalizeQuranWord(v);
          if (vn) s.add(vn);
        }
      }
    }
    return s;
  }, [preparedAyahs]);

  const [tasmeeStarted, setTasmeeStarted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [ayahIdx, setAyahIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [revealedMap, setRevealedMap] = useState<
    Record<string, 'correct' | 'hint' | 'wrong'>
  >({});
  const [mistakes, setMistakes] = useState<MistakeLog[]>([]);
  const [latestMistake, setLatestMistake] = useState<MistakeLog | null>(null);
  const [finishedScore, setFinishedScore] = useState<number | null>(null);
  const [completedAllSurah, setCompletedAllSurah] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [listening, setListening] = useState(false);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [isSpeakingNow, setIsSpeakingNow] = useState(false);
  const [liveHeardSnippet, setLiveHeardSnippet] = useState('');
  const [waveLevels, setWaveLevels] = useState<number[]>(() =>
    Array.from({length: 12}, () => 14),
  );
  const [activeWordReveal, setActiveWordReveal] = useState<{
    ayahIdx: number;
    wordIdx: number;
    key: string;
    raw: string;
    pct: number;
  } | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  useHardwareBack(true, onClose);
  useHardwareBack(indexModalOpen, () => setIndexModalOpen(false));
  useHardwareBack(searchModalOpen, () => setSearchModalOpen(false));
  useHardwareBack(sheikhModalOpen, () => setSheikhModalOpen(false));

  const tarteelMicRef = useRef<TarteelMicController | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null);
  const speechProcessedCountRef = useRef<Map<number, number>>(new Map());
  const listeningRef = useRef(false);
  const pausedByUserRef = useRef(false);
  const shouldKeepListeningRef = useRef(false);
  const echoReleaseTimerRef = useRef<number | null>(null);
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

  const stateRef = useRef({
    ayahIdx: 0,
    wordIdx: 0,
    revealedMap: {} as Record<string, 'correct' | 'hint' | 'wrong'>,
    mistakes: [] as MistakeLog[],
    latestMistake: null as MistakeLog | null,
    finishedScore: null as number | null,
    isPaused: false,
  });

  stateRef.current = {
    ayahIdx,
    wordIdx,
    revealedMap,
    mistakes,
    latestMistake,
    finishedScore,
    isPaused,
  };

  const currentAyah = preparedAyahs[ayahIdx] || preparedAyahs[0];
  const revealedCount = Object.keys(revealedMap).length;

  const visibleMushafAyahs = useMemo(() => {
    const limit = Math.min(preparedAyahs.length, Math.max(45, ayahIdx + 20));
    return preparedAyahs.slice(0, limit).map((entry, idx) => {
      const isCurrentActiveAyah = idx === ayahIdx;
      const words: Array<{
        key: string;
        wordIdx: number;
        raw: string;
        status: 'correct' | 'wrong' | 'active' | 'hidden' | 'hint';
        pct?: number;
      }> = [];

      for (let w = 0; w < entry.tokens.length; w++) {
        const key = `${idx}-${w}`;
        const st = revealedMap[key];
        if (st === 'wrong') {
          words.push({key, wordIdx: w, raw: entry.tokens[w].raw, status: 'wrong'});
          continue;
        }
        if (st) {
          words.push({key, wordIdx: w, raw: entry.tokens[w].raw, status: st});
          continue;
        }
        words.push({key, wordIdx: w, raw: entry.tokens[w].raw, status: 'hidden'});
      }

      const correctCount = words.filter((w) => w.status === 'correct').length;
      const isAyahComplete = entry.tokens.length > 0 && correctCount === entry.tokens.length;

      return {
        ayahIdx: idx,
        ayahEntry: entry,
        words,
        isAyahComplete,
        isCurrentActiveAyah,
      };
    });
  }, [ayahIdx, wordIdx, preparedAyahs, revealedMap]);

  const releaseMic = useCallback(() => {
    shouldKeepListeningRef.current = false;
    listeningRef.current = false;
    ignoreMicAudioRef.current = false;
    if (echoReleaseTimerRef.current !== null) {
      window.clearTimeout(echoReleaseTimerRef.current);
      echoReleaseTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    speechProcessedCountRef.current.clear();
    if (tarteelMicRef.current) {
      tarteelMicRef.current.stop();
      tarteelMicRef.current = null;
    }
    setListening(false);
    setVoiceLevel(0);
    setIsSpeakingNow(false);
    setLiveHeardSnippet('');
    setActiveWordReveal(null);
    liveLeadRef.current = null;
    setWaveLevels(Array.from({length: 12}, () => 14));
  }, []);

  const finishTest = useCallback(
    (
      finalMistakes: MistakeLog[],
      finalMap: Record<string, 'correct' | 'hint' | 'wrong'>,
    ) => {
      pausedByUserRef.current = true;
      setIsPaused(false);
      releaseMic();

      const entriesCount = Object.keys(finalMap).length;
      const correctCount = Object.values(finalMap).filter((v) => v === 'correct').length;
      const denominator = Math.max(1, entriesCount);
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
            totalWords: entriesCount,
            mistakesCount: finalMistakes.length,
            hintsUsed: 0,
            date: new Date().toLocaleDateString('ar-EG'),
          },
          preparedAyahs[0]?.ayah.n || 1,
        );
      }
    },
    [currentPage, onSaveResult, preparedAyahs, releaseMic],
  );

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
      let finishedAll = false;
      const nowPerf = performance.now();

      const advanceCursor = () => {
        wIdx++;
        while (aIdx < preparedAyahs.length && wIdx >= preparedAyahs[aIdx].tokens.length) {
          aIdx++;
          wIdx = 0;
        }
      };

      const checkWordMatch = (
        spokenStr: string,
        targetTok: (typeof preparedAyahs)[number]['tokens'][number],
      ) => {
        const sNorm = normalizeQuranWord(spokenStr);
        if (!sNorm) return {isMatch: false, wrongLetterHint: null};
        if (
          sNorm === targetTok.norm ||
          targetTok.altVariants.some((v) => normalizeQuranWord(v) === sNorm)
        ) {
          return {isMatch: true, wrongLetterHint: null};
        }
        return compareArabicWords(
          spokenStr,
          targetTok.norm,
          targetTok.hamzaNorm,
          targetTok.altVariants,
        );
      };

      // Skip opening "بسم الله الرحمن الرحيم" at the very start of surahs 2..114 if recited aloud
      let tokensToProcess = spokenTokens;
      if (
        aIdx === 0 &&
        wIdx === 0 &&
        preparedAyahs[0] &&
        preparedAyahs[0].surah.n !== 1 &&
        preparedAyahs[0].surah.n !== 9
      ) {
        const bismillahSet = new Set(['بسم', 'الله', 'الرحمن', 'الرحيم']);
        let skipB = 0;
        while (
          skipB < Math.min(4, tokensToProcess.length) &&
          bismillahSet.has(normalizeQuranWord(tokensToProcess[skipB]))
        ) {
          skipB++;
        }
        if (skipB >= 2) {
          tokensToProcess = tokensToProcess.slice(skipB);
        }
      }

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
            const firstMatchesExpected = curExp ? checkWordMatch(tokensToProcess[0], curExp).isMatch : false;
            if (!firstMatchesExpected) {
              tokensToProcess = tokensToProcess.slice(k);
            }
            break;
          }
        }
      }

      const newlyVerifiedNorms: string[] = [];

      for (let tIdx = 0; tIdx < tokensToProcess.length; tIdx++) {
        const spoken = tokensToProcess[tIdx];
        while (aIdx < preparedAyahs.length && wIdx >= preparedAyahs[aIdx].tokens.length) {
          aIdx++;
          wIdx = 0;
        }

        const manualCoord = manualRepairCoordRef.current;
        if (manualCoord && nextMap[manualCoord.key] === 'wrong') {
          const repairAyah = preparedAyahs[manualCoord.ayahIdx];
          const repairTok = repairAyah?.tokens[manualCoord.wordIdx];
          if (repairAyah && repairTok && checkWordMatch(spoken, repairTok).isMatch) {
            nextMap[manualCoord.key] = 'correct';
            nextMistakes = nextMistakes.filter(
              (m) => !(m.ayahNumber === repairAyah.ayah.n && m.expectedWord === repairTok.raw),
            );
            newlyVerifiedNorms.push(normalizeQuranWord(spoken));
            if (manualCoord.ayahIdx === aIdx && manualCoord.wordIdx === wIdx) {
              advanceCursor();
            }
            manualRepairCoordRef.current = null;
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

        if (!check.isMatch) {
          const muqattaatCount = matchSpelledMuqattaatTokens(tokensToProcess, tIdx, expected.norm);
          if (muqattaatCount > 0) {
            check = {isMatch: true, wrongLetterHint: null};
            extraTokensConsumed = muqattaatCount - 1;
          }
        }

        if (!check.isMatch && tIdx + 1 < tokensToProcess.length) {
          const joinedCheck = checkWordMatch(`${spoken}${tokensToProcess[tIdx + 1]}`, expected);
          if (joinedCheck.isMatch) {
            check = joinedCheck;
            extraTokensConsumed = 1;
          }
        }

        const key = `${aIdx}-${wIdx}`;

        if (check.isMatch) {
          if (nextMap[key] === 'wrong') {
            nextMistakes = nextMistakes.filter(
              (m) => !(m.ayahNumber === targetAyah.ayah.n && m.expectedWord === expected.raw),
            );
          }
          nextMap[key] = 'correct';
          newlyVerifiedNorms.push(normalizeQuranWord(spoken));
          manualRepairCoordRef.current = null;
          pendingResyncRef.current = null;
          lastErr = null;
          if (extraTokensConsumed > 0) tIdx += extraTokensConsumed;
          advanceCursor();
        } else {
          const spokenNorm = normalizeQuranWord(spoken);
          if (
            tIdx === tokensToProcess.length - 1 &&
            spokenNorm.length >= 2 &&
            ((expected.norm.startsWith(spokenNorm) && spokenNorm.length < expected.norm.length) ||
              isPartialMuqattaatPrefix(tokensToProcess, tIdx, expected.norm))
          ) {
            break;
          }

          // Multi-word lookahead
          let lookaheadMatched = false;
          let probeA = aIdx;
          let probeW = wIdx;
          const skippedCoords: Array<{a: number; w: number; k: string}> = [];

          for (let offset = 1; offset <= 8; offset++) {
            skippedCoords.push({a: probeA, w: probeW, k: `${probeA}-${probeW}`});
            probeW++;
            while (probeA < preparedAyahs.length && probeW >= preparedAyahs[probeA].tokens.length) {
              probeA++;
              probeW = 0;
            }
            if (probeA >= preparedAyahs.length) break;

            const aheadToken = preparedAyahs[probeA].tokens[probeW];
            const aheadCheck = checkWordMatch(spoken, aheadToken);
            if (!aheadCheck.isMatch) continue;

            for (const sc of skippedCoords) {
              if (nextMap[sc.k] !== 'wrong') {
                nextMap[sc.k] = 'wrong';
                const sEntry = preparedAyahs[sc.a];
                const sTok = sEntry.tokens[sc.w];
                nextMistakes.push({
                  ayahNumber: sEntry.ayah.n,
                  expectedWord: sTok.raw,
                  spokenWord: '—',
                  hint: 'سقطت الكلمة أو أخطأت فيها',
                });
              }
            }
            const matchedKey = `${probeA}-${probeW}`;
            nextMap[matchedKey] = 'correct';
            newlyVerifiedNorms.push(normalizeQuranWord(spoken));
            aIdx = probeA;
            wIdx = probeW;
            advanceCursor();
            lookaheadMatched = true;
            break;
          }

          if (!lookaheadMatched) {
            // Mistake encountered: mark red + vibrate 100ms
            if (nextMap[key] !== 'wrong') {
              nextMap[key] = 'wrong';
              try {
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                  navigator.vibrate(100);
                }
              } catch {}
              const errItem: MistakeLog = {
                ayahNumber: targetAyah.ayah.n,
                expectedWord: expected.raw,
                spokenWord: spoken,
                hint: check.wrongLetterHint,
              };
              nextMistakes.push(errItem);
              lastErr = errItem;
            }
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

      // Auto-skip filler/non-Quran chatter when not matching anything in this surah
      const filteredTokens = tokensToProcess.filter((tok) => {
        const n = normalizeQuranWord(tok);
        if (!n) return false;
        const curTarget = preparedAyahs[aIdx]?.tokens[wIdx];
        if (curTarget && checkWordMatch(tok, curTarget).isMatch) return true;
        // Keep words present in the active surah or close length so genuine mistakes highlight red,
        // while ignoring unrelated background noise words if surah tokens exist
        if (surahAllNormsSet.has(n)) return true;
        return curTarget ? Math.abs(n.length - curTarget.norm.length) <= 3 : true;
      });

      const runTokens = filteredTokens.length > 0 ? filteredTokens : tokensToProcess;
      tokensToProcess = runTokens;

      verifyCursorRef.current = {
        ayahIdx: finishedAll ? preparedAyahs.length : aIdx,
        wordIdx: finishedAll ? 0 : wIdx,
      };

      const nextDisplayA = finishedAll ? Math.max(0, preparedAyahs.length - 1) : aIdx;
      const nextDisplayW = finishedAll ? 0 : wIdx;

      stateRef.current.revealedMap = nextMap;
      stateRef.current.mistakes = nextMistakes;
      stateRef.current.latestMistake = lastErr;
      stateRef.current.ayahIdx = nextDisplayA;
      stateRef.current.wordIdx = nextDisplayW;

      setRevealedMap(nextMap);
      setMistakes(nextMistakes);
      setLatestMistake(lastErr);
      setAyahIdx(nextDisplayA);
      setWordIdx(nextDisplayW);
      if (finishedAll) {
        setCompletedAllSurah(true);
      }
    },
    [preparedAyahs, surahAllNormsSet],
  );

  const processWordsRef = useRef(processWords);
  processWordsRef.current = processWords;

  const startTarteelMicSession = useCallback(async () => {
    setMicError(null);
    pausedByUserRef.current = false;
    shouldKeepListeningRef.current = true;

    if (tarteelMicRef.current) {
      tarteelMicRef.current.stop();
      tarteelMicRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    speechProcessedCountRef.current.clear();

    // 1. Real-time instant Arabic Web SpeechRecognition (interim + final, zero server delay)
    const SpeechRecCtor =
      typeof window !== 'undefined'
        ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).webkitSpeechRecognition ||
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).SpeechRecognition
        : null;

    let hasBrowserSpeechRec = Boolean(SpeechRecCtor);

    if (SpeechRecCtor) {
      const launchWebSpeech = () => {
        if (
          !shouldKeepListeningRef.current ||
          pausedByUserRef.current ||
          stateRef.current.finishedScore !== null
        ) {
          return;
        }
        try {
          const rec = new SpeechRecCtor();
          rec.lang = 'ar-SA';
          rec.continuous = true;
          rec.interimResults = true;
          rec.maxAlternatives = 1;
          speechProcessedCountRef.current.clear();

          rec.onaudiostart = () => {
            if (!shouldKeepListeningRef.current) return;
            listeningRef.current = true;
            setListening(true);
          };

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          rec.onresult = (event: any) => {
            if (
              !shouldKeepListeningRef.current ||
              ignoreMicAudioRef.current ||
              stateRef.current.isPaused ||
              stateRef.current.finishedScore !== null
            ) {
              return;
            }
            const newTokens: string[] = [];
            let latestText = '';
            for (let rIdx = event.resultIndex; rIdx < event.results.length; rIdx++) {
              const res = event.results[rIdx];
              const transcript = String(res?.[0]?.transcript || '').trim();
              if (!transcript) continue;
              latestText = transcript;
              const words = transcript.split(/\s+/).filter(Boolean);
              const alreadyCount = speechProcessedCountRef.current.get(rIdx) || 0;
              if (words.length > alreadyCount) {
                for (let k = alreadyCount; k < words.length; k++) {
                  newTokens.push(words[k]);
                }
                speechProcessedCountRef.current.set(rIdx, words.length);
              }
            }
            if (latestText) {
              setLiveHeardSnippet(latestText);
            }
            if (newTokens.length > 0) {
              processWordsRef.current(newTokens);
            }
          };

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          rec.onerror = (ev: any) => {
            const err = String(ev?.error || '');
            if (err === 'not-allowed' || err === 'service-not-allowed') {
              setMicError('يرجى السماح بصلاحية الميكروفون للتسميع');
            }
          };

          rec.onend = () => {
            if (
              shouldKeepListeningRef.current &&
              !pausedByUserRef.current &&
              stateRef.current.finishedScore === null
            ) {
              window.setTimeout(() => {
                launchWebSpeech();
              }, 160);
            }
          };

          speechRecRef.current = rec;
          rec.start();
        } catch {
          hasBrowserSpeechRec = false;
        }
      };

      launchWebSpeech();
    }

    // 2. Keep silent Tarteel audio wave visualizer active (and cloud fallback when Web Speech unavailable)
    const controller = await startTarteelMic({
      enableCloudTranscription: !hasBrowserSpeechRec,
      shouldIgnoreAudio: () =>
        ignoreMicAudioRef.current ||
        stateRef.current.isPaused ||
        stateRef.current.finishedScore !== null,
      onTranscript: (arabicText) => {
        const clean = arabicText.trim();
        if (!clean) return;
        setLiveHeardSnippet(clean);
        const tokens = clean.split(/\s+/).filter(Boolean);
        if (tokens.length > 0) {
          processWordsRef.current(tokens);
        }
      },
      onVoiceFrame: (frame) => {
        setVoiceLevel(frame.level);
        setWaveLevels(frame.waveBars);
        setIsSpeakingNow(frame.isSpeaking);
      },
      onStateChange: (active) => {
        listeningRef.current = active || Boolean(speechRecRef.current);
        setListening(listeningRef.current);
      },
      onError: (_kind, message) => {
        if (!hasBrowserSpeechRec) {
          setMicError(message);
        }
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
  }, [preparedAyahs]);

  const handleStartSilently = useCallback(() => {
    setMicError(null);
    setAudioErr(null);
    setIsPaused(false);
    pausedByUserRef.current = false;
    stopSheikhWordPlayback();
    audioRef.current?.pause();
    setTasmeeStarted(true);
    void startTarteelMicSession();
  }, [startTarteelMicSession]);

  const handleTogglePauseResume = useCallback(() => {
    if (!isPaused) {
      pausedByUserRef.current = true;
      shouldKeepListeningRef.current = false;
      setIsPaused(true);
      releaseMic();
    } else {
      stopSheikhWordPlayback();
      audioRef.current?.pause();
      ignoreMicAudioRef.current = false;
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
      pausedByUserRef.current = false;
      setIsPaused(false);
      void startTarteelMicSession();
    }
  }, [releaseMic, startTarteelMicSession]);

  // Click red word to hear it pronounced by the selected Sheikh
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
    }

    const activeObj = getReciterById(correctionSheikh);
    setIsPlayingCorrection(true);
    setCorrectingNotice(
      `الشيخ ${activeObj.shortNameAr} ينطق: «${expectedWord}» — كررها بعده لتصحيحها`,
    );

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
        setAudioErr(`تعذر نطق الكلمة الآن — الكلمة الصح: «${expectedWord}»`);
        releaseWordMute();
      },
    });
  };

  const playCorrectionAyah = (
    reciterId: ReciterId,
    ayahOverride?: AyahEntry,
    wordToExplain?: string,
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
    ignoreMicAudioRef.current = true;
    liveLeadRef.current = null;
    setActiveWordReveal(null);

    const activeObj = getReciterById(reciterId);
    setCorrectingNotice(`تلاوة الآية ${toArabicDigits(target.ayah.n)} بصوت الشيخ ${activeObj.shortNameAr}`);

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
      ignoreMicAudioRef.current = false;
      setIsPlayingCorrection(false);
      setCorrectingNotice(null);
    };

    const rawUrl = getAyahAudioUrl(reciterId, target.surah.n, target.ayah.n);
    setIsPlayingCorrection(true);
    void resolveOfflinePlayableUrl(rawUrl).then((playableUrl) => {
      if (correctionReleased) return;
      audio.src = playableUrl;
      audio.onended = releaseMute;
      audio.onerror = () => {
        releaseMute();
      };
      audio.play().catch(() => {
        releaseMute();
      });
    });
  };

  const handleSheikhCorrectMe = () => {
    const targetMistake =
      latestMistake || (mistakes.length > 0 ? mistakes[mistakes.length - 1] : null);
    if (targetMistake) {
      const targetIdx = preparedAyahs.findIndex(
        (a) => a.ayah.n === targetMistake.ayahNumber,
      );
      const resolvedIdx = targetIdx >= 0 ? targetIdx : ayahIdx;
      const targetEntry = preparedAyahs[resolvedIdx] || currentAyah || preparedAyahs[0];
      if (targetEntry) {
        playCorrectionAyah(
          correctionSheikh,
          targetEntry,
          targetMistake.expectedWord,
          resolvedIdx,
        );
        return;
      }
    }
    const fallbackEntry = currentAyah || preparedAyahs[0];
    if (!fallbackEntry) return;
    playCorrectionAyah(correctionSheikh, fallbackEntry, undefined, ayahIdx);
  };

  const resetTest = () => {
    pausedByUserRef.current = false;
    releaseMic();
    stopSheikhWordPlayback();
    audioRef.current?.pause();
    verifyCursorRef.current = {ayahIdx: 0, wordIdx: 0};
    lastVerifiedTailRef.current = {norms: [], at: 0};
    manualRepairCoordRef.current = null;
    pendingResyncRef.current = null;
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
    setFinishedScore(null);
    setCompletedAllSurah(false);
    setElapsedSec(0);
    setVoiceLevel(0);
    setIsSpeakingNow(false);
  };

  const selectSurahById = (surahId: number) => {
    resetTest();
    setSelectedSurahNum(surahId);
    setStartAyahNum(1);
    setIndexModalOpen(false);
    setSurahSearchInput('');
  };

  const goNextPassage = () => {
    resetTest();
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
      RECITERS_50.filter(
        (r) => !['alafasy', 'husary', 'minshawi', 'abdulbasit', 'muaiqly'].includes(r.id),
      ),
    [],
  );

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-y-auto bg-[#000000] text-white"
    >
      {/* HEADER */}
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
                aria-label="بحث"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#C9A227] bg-[#120E04] px-2.5 py-1 text-[11px] font-bold text-[#FCE38A]"
              >
                <Search className="h-3.5 w-3.5 text-[#C9A227]" />
                <span>بحث</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* TOP ACTION BUTTONS */}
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

              <div className="rounded-2xl border border-[#C9A227]/40 bg-[#0B0802] p-4 text-right">
                <h3 className="text-xs font-bold text-[#FCE38A]">
                  ملخص الأخطاء ({toArabicDigits(mistakes.length)}):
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
                onClick={handleStartSilently}
                className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#FCE38A] bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] px-5 text-base font-extrabold text-black shadow-[0_0_28px_rgba(201,162,39,0.45)] active:scale-[0.98]"
              >
                <Mic className="h-5 w-5 stroke-[2.5]" />
                <span>ابدأ القراءة والتسميع</span>
              </button>
              <p className="text-[11px] font-semibold text-zinc-400">
                مكرفون ترتيل الصامت جاهز — يلتقط صوتك حتى لو كان منخفضاً أو همساً
              </p>
            </div>
          </div>
        ) : (
          /* ACTIVE RECITATION SCREEN */
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Top Status Strip with wave bars */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/35 bg-[#0A0802] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold">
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
                <span className="text-[11px] font-bold text-emerald-400">
                  {isSpeakingNow ? 'جاري الاستماع لصوتك...' : 'مستعد، اقرأ الآيات...'}
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono-num text-xs font-bold text-[#C9A227]">
                <span>الآية {toArabicDigits(currentAyah?.ayah.n || startAyahNum)}</span>
                <span>·</span>
                <span className="font-extrabold text-emerald-400">
                  المقروء: {toArabicDigits(revealedCount)}
                </span>
              </div>
            </div>

            {liveHeardSnippet && (
              <div className="shrink-0 border-b border-[#C9A227]/20 bg-[#070602] px-4 py-1.5 text-center text-xs text-zinc-300">
                <span className="font-bold text-[#C9A227]">المسموع الآن: </span>
                <span className="font-quran text-sm text-emerald-300">{liveHeardSnippet}</span>
              </div>
            )}

            {/* Mushaf Word Stream Display with voice tracking */}
            <div className="min-h-0 flex-1 overflow-y-auto touch-pan-y p-4">
              <div className="rounded-2xl border border-[#C9A227]/45 bg-[#080602] p-5 shadow-inner">
                <div className="mb-4 border-b border-[#C9A227]/30 pb-2 text-center">
                  <span className="font-quran text-lg font-bold text-[#FCE38A]">
                    {currentSurahObj?.name}
                  </span>
                </div>

                <div
                  dir="rtl"
                  className="font-quran flex flex-wrap items-center gap-x-2.5 gap-y-3.5 text-[26px] leading-[2.2] text-white sm:text-[28px]"
                >
                  {visibleMushafAyahs.map((group) => (
                    <React.Fragment key={`live-ayah-${group.ayahEntry.ayah.id}`}>
                      {group.words.map((w) => {
                        if (w.status === 'wrong') {
                          const wrongMistakeObj = mistakes.find(
                            (m) =>
                              m.ayahNumber === group.ayahEntry.ayah.n &&
                              m.expectedWord === w.raw,
                          );
                          return (
                            <span
                              key={w.key}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/80 bg-rose-950/70 px-2 py-0.5 font-bold text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.4)]"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  playSingleCorrectWord(
                                    group.ayahEntry,
                                    w.wordIdx,
                                    w.raw,
                                    wrongMistakeObj?.hint,
                                    wrongMistakeObj?.spokenWord,
                                    group.ayahIdx,
                                  )
                                }
                                className="cursor-pointer text-right focus:outline-none"
                                title="اضغط لسماع النطق الصحيح بصوت الشيخ"
                              >
                                {w.raw}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  playSingleCorrectWord(
                                    group.ayahEntry,
                                    w.wordIdx,
                                    w.raw,
                                    wrongMistakeObj?.hint,
                                    wrongMistakeObj?.spokenWord,
                                    group.ayahIdx,
                                  )
                                }
                                aria-label="استماع"
                                className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-[#FCE38A] bg-[#161103] px-2 text-[11px] font-extrabold text-[#FCE38A] shadow hover:bg-[#C9A227] hover:text-black active:scale-90"
                              >
                                <Volume2 className="h-3 w-3" />
                                <span>استماع</span>
                              </button>
                            </span>
                          );
                        }

                        if (w.status === 'active') {
                          const revealPct = Math.min(100, Math.max(0, w.pct ?? 100));
                          return (
                            <span key={w.key} className="relative inline-block font-bold">
                              <span aria-hidden="true" className="select-none text-[#C9A227]/25">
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

                        if (w.status === 'correct') {
                          return (
                            <span
                              key={w.key}
                              className="font-bold text-emerald-400 drop-shadow-[0_0_5px_rgba(16,185,129,0.35)]"
                            >
                              {w.raw}
                            </span>
                          );
                        }

                        return (
                          <span
                            key={w.key}
                            aria-hidden="true"
                            className="inline-block select-none px-1 text-lg font-normal tracking-widest text-[#C9A227]/30"
                          >
                            ····
                          </span>
                        );
                      })}

                      <span
                        className={`font-mono-num inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-extrabold ${
                          group.isAyahComplete
                            ? 'border-2 border-[#FCE38A] bg-[#C9A227] text-black shadow-[0_0_12px_rgba(201,162,39,0.45)]'
                            : group.isCurrentActiveAyah
                              ? 'border-2 border-[#FCE38A] bg-[#1C1504] text-[#FCE38A]'
                              : 'border border-[#C9A227]/55 bg-[#110D03] text-[#C9A227]/80'
                        }`}
                      >
                        {toArabicDigits(group.ayahEntry.ayah.n)}
                      </span>
                    </React.Fragment>
                  ))}
                </div>

                {completedAllSurah && (
                  <div className="mt-4 rounded-2xl border border-[#C9A227] bg-[#141004] p-3 text-center text-xs font-bold text-[#FCE38A]">
                    ما شاء الله! أتممت السورة — اضغط «انهاء الاختبار» لعرض النتيجة الكاملة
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

            {/* BOTTOM CONTROLS */}
            <footer className="shrink-0 border-t border-[#C9A227]/50 bg-[#060502] px-4 py-3.5">
              <div dir="rtl" className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => finishTest(mistakes, revealedMap)}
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
                        resetTest();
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
