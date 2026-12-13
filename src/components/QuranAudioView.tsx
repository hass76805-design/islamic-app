import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Download,
  Headphones,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import {getSurahAudioUrl, RECITERS_50} from '../data/reciters';
import {ReciterId, ReciterInfo} from '../types';
import {registerExclusiveAudio} from '../utils/audioFocus';
import {useHardwareBack} from '../utils/backNavigation';
import {
  cacheAudioUrl,
  countCachedSurahsForReciter,
  downloadReciterCompleteQuranOffline,
  downloadTopThreeRecitersQuranAudioOffline,
  isAudioCached,
  loadOfflineJson,
  resolveOfflinePlayableUrl,
  TOP_THREE_OFFLINE_RECITERS,
} from '../utils/offlineAudioCache';

interface SurahMetaItem {
  n: number;
  name: string;
  type: 'Meccan' | 'Medinan';
  ayahsCount: number;
}

const SURAH_META_114: SurahMetaItem[] = [
  {n: 1, name: 'سُورَةُ ٱلْفَاتِحَةِ', type: 'Meccan', ayahsCount: 7},
  {n: 2, name: 'سُورَةُ البَقَرَةِ', type: 'Medinan', ayahsCount: 286},
  {n: 3, name: 'سُورَةُ آلِ عِمْرَانَ', type: 'Medinan', ayahsCount: 200},
  {n: 4, name: 'سُورَةُ النِّسَاءِ', type: 'Medinan', ayahsCount: 176},
  {n: 5, name: 'سُورَةُ المَائِدَةِ', type: 'Medinan', ayahsCount: 120},
  {n: 6, name: 'سُورَةُ الأَنْعَامِ', type: 'Meccan', ayahsCount: 165},
  {n: 7, name: 'سُورَةُ الأَعْرَافِ', type: 'Meccan', ayahsCount: 206},
  {n: 8, name: 'سُورَةُ الأَنْفَالِ', type: 'Medinan', ayahsCount: 75},
  {n: 9, name: 'سُورَةُ التَّوْبَةِ', type: 'Medinan', ayahsCount: 129},
  {n: 10, name: 'سُورَةُ يُونُسَ', type: 'Meccan', ayahsCount: 109},
  {n: 11, name: 'سُورَةُ هُودٍ', type: 'Meccan', ayahsCount: 123},
  {n: 12, name: 'سُورَةُ يُوسُفَ', type: 'Meccan', ayahsCount: 111},
  {n: 13, name: 'سُورَةُ الرَّعْدِ', type: 'Medinan', ayahsCount: 43},
  {n: 14, name: 'سُورَةُ إِبْرَاهِيمَ', type: 'Meccan', ayahsCount: 52},
  {n: 15, name: 'سُورَةُ الحِجْرِ', type: 'Meccan', ayahsCount: 99},
  {n: 16, name: 'سُورَةُ النَّحْلِ', type: 'Meccan', ayahsCount: 128},
  {n: 17, name: 'سُورَةُ الإِسْرَاءِ', type: 'Meccan', ayahsCount: 111},
  {n: 18, name: 'سُورَةُ الكَهْفِ', type: 'Meccan', ayahsCount: 110},
  {n: 19, name: 'سُورَةُ مَرْيَمَ', type: 'Meccan', ayahsCount: 98},
  {n: 20, name: 'سُورَةُ طه', type: 'Meccan', ayahsCount: 135},
  {n: 21, name: 'سُورَةُ الأَنْبِيَاءِ', type: 'Meccan', ayahsCount: 112},
  {n: 22, name: 'سُورَةُ الحَجِّ', type: 'Medinan', ayahsCount: 78},
  {n: 23, name: 'سُورَةُ المُؤْمِنُونَ', type: 'Meccan', ayahsCount: 118},
  {n: 24, name: 'سُورَةُ النُّورِ', type: 'Medinan', ayahsCount: 64},
  {n: 25, name: 'سُورَةُ الفُرْقَانِ', type: 'Meccan', ayahsCount: 77},
  {n: 26, name: 'سُورَةُ الشُّعَرَاءِ', type: 'Meccan', ayahsCount: 227},
  {n: 27, name: 'سُورَةُ النَّمْلِ', type: 'Meccan', ayahsCount: 93},
  {n: 28, name: 'سُورَةُ القَصَصِ', type: 'Meccan', ayahsCount: 88},
  {n: 29, name: 'سُورَةُ العَنْكَبُوتِ', type: 'Meccan', ayahsCount: 69},
  {n: 30, name: 'سُورَةُ الرُّومِ', type: 'Meccan', ayahsCount: 60},
  {n: 31, name: 'سُورَةُ لُقْمَانَ', type: 'Meccan', ayahsCount: 34},
  {n: 32, name: 'سُورَةُ السَّجْدَةِ', type: 'Meccan', ayahsCount: 30},
  {n: 33, name: 'سُورَةُ الأَحْزَابِ', type: 'Medinan', ayahsCount: 73},
  {n: 34, name: 'سُورَةُ سَبَإٍ', type: 'Meccan', ayahsCount: 54},
  {n: 35, name: 'سُورَةُ فَاطِرٍ', type: 'Meccan', ayahsCount: 45},
  {n: 36, name: 'سُورَةُ يسٓ', type: 'Meccan', ayahsCount: 83},
  {n: 37, name: 'سُورَةُ الصَّافَّاتِ', type: 'Meccan', ayahsCount: 182},
  {n: 38, name: 'سُورَةُ صٓ', type: 'Meccan', ayahsCount: 88},
  {n: 39, name: 'سُورَةُ الزُّمَرِ', type: 'Meccan', ayahsCount: 75},
  {n: 40, name: 'سُورَةُ غَافِرٍ', type: 'Meccan', ayahsCount: 85},
  {n: 41, name: 'سُورَةُ فُصِّلَتْ', type: 'Meccan', ayahsCount: 54},
  {n: 42, name: 'سُورَةُ الشُّورَىٰ', type: 'Meccan', ayahsCount: 53},
  {n: 43, name: 'سُورَةُ الزُّخْرُفِ', type: 'Meccan', ayahsCount: 89},
  {n: 44, name: 'سُورَةُ الدُّخَانِ', type: 'Meccan', ayahsCount: 59},
  {n: 45, name: 'سُورَةُ الجَاثِيَةِ', type: 'Meccan', ayahsCount: 37},
  {n: 46, name: 'سُورَةُ الأَحْقَافِ', type: 'Meccan', ayahsCount: 35},
  {n: 47, name: 'سُورَةُ مُحَمَّدٍ', type: 'Medinan', ayahsCount: 38},
  {n: 48, name: 'سُورَةُ الفَتْحِ', type: 'Medinan', ayahsCount: 29},
  {n: 49, name: 'سُورَةُ الحُجُرَاتِ', type: 'Medinan', ayahsCount: 18},
  {n: 50, name: 'سُورَةُ قٓ', type: 'Meccan', ayahsCount: 45},
  {n: 51, name: 'سُورَةُ الذَّارِيَاتِ', type: 'Meccan', ayahsCount: 60},
  {n: 52, name: 'سُورَةُ الطُّورِ', type: 'Meccan', ayahsCount: 49},
  {n: 53, name: 'سُورَةُ النَّجْمِ', type: 'Meccan', ayahsCount: 62},
  {n: 54, name: 'سُورَةُ القَمَرِ', type: 'Meccan', ayahsCount: 55},
  {n: 55, name: 'سُورَةُ الرَّحْمَٰن', type: 'Medinan', ayahsCount: 78},
  {n: 56, name: 'سُورَةُ الوَاقِعَةِ', type: 'Meccan', ayahsCount: 96},
  {n: 57, name: 'سُورَةُ الحَدِيدِ', type: 'Medinan', ayahsCount: 29},
  {n: 58, name: 'سُورَةُ المُجَادَلَةِ', type: 'Medinan', ayahsCount: 22},
  {n: 59, name: 'سُورَةُ الحَشْرِ', type: 'Medinan', ayahsCount: 24},
  {n: 60, name: 'سُورَةُ المُمْتَحَنَةِ', type: 'Medinan', ayahsCount: 13},
  {n: 61, name: 'سُورَةُ الصَّفِّ', type: 'Medinan', ayahsCount: 14},
  {n: 62, name: 'سُورَةُ الجُمُعَةِ', type: 'Medinan', ayahsCount: 11},
  {n: 63, name: 'سُورَةُ المُنَافِقُونَ', type: 'Medinan', ayahsCount: 11},
  {n: 64, name: 'سُورَةُ التَّغَابُنِ', type: 'Medinan', ayahsCount: 18},
  {n: 65, name: 'سُورَةُ الطَّلَاقِ', type: 'Medinan', ayahsCount: 12},
  {n: 66, name: 'سُورَةُ التَّحْرِيمِ', type: 'Medinan', ayahsCount: 12},
  {n: 67, name: 'سُورَةُ المُلْكِ', type: 'Meccan', ayahsCount: 30},
  {n: 68, name: 'سُورَةُ القَلَمِ', type: 'Meccan', ayahsCount: 52},
  {n: 69, name: 'سُورَةُ الحَاقَّةِ', type: 'Meccan', ayahsCount: 52},
  {n: 70, name: 'سُورَةُ المَعَارِجِ', type: 'Meccan', ayahsCount: 44},
  {n: 71, name: 'سُورَةُ نُوحٍ', type: 'Meccan', ayahsCount: 28},
  {n: 72, name: 'سُورَةُ الجِنِّ', type: 'Meccan', ayahsCount: 28},
  {n: 73, name: 'سُورَةُ المُزَّمِّلِ', type: 'Meccan', ayahsCount: 20},
  {n: 74, name: 'سُورَةُ المُدَّثِّرِ', type: 'Meccan', ayahsCount: 56},
  {n: 75, name: 'سُورَةُ القِيَامَةِ', type: 'Meccan', ayahsCount: 40},
  {n: 76, name: 'سُورَةُ الإِنْسَانِ', type: 'Medinan', ayahsCount: 31},
  {n: 77, name: 'سُورَةُ المُرْسَلَاتِ', type: 'Meccan', ayahsCount: 50},
  {n: 78, name: 'سُورَةُ النَّبَإِ', type: 'Meccan', ayahsCount: 40},
  {n: 79, name: 'سُورَةُ النَّازِعَاتِ', type: 'Meccan', ayahsCount: 46},
  {n: 80, name: 'سُورَةُ عَبَسَ', type: 'Meccan', ayahsCount: 42},
  {n: 81, name: 'سُورَةُ التَّكْوِيرِ', type: 'Meccan', ayahsCount: 29},
  {n: 82, name: 'سُورَةُ الانْفِطَارِ', type: 'Meccan', ayahsCount: 19},
  {n: 83, name: 'سُورَةُ المُطَفِّفِينَ', type: 'Meccan', ayahsCount: 36},
  {n: 84, name: 'سُورَةُ الانْشِقَاقِ', type: 'Meccan', ayahsCount: 25},
  {n: 85, name: 'سُورَةُ البُرُوجِ', type: 'Meccan', ayahsCount: 22},
  {n: 86, name: 'سُورَةُ الطَّارِقِ', type: 'Meccan', ayahsCount: 17},
  {n: 87, name: 'سُورَةُ الأَعْلَىٰ', type: 'Meccan', ayahsCount: 19},
  {n: 88, name: 'سُورَةُ الغَاشِيَةِ', type: 'Meccan', ayahsCount: 26},
  {n: 89, name: 'سُورَةُ الفَجْرِ', type: 'Meccan', ayahsCount: 30},
  {n: 90, name: 'سُورَةُ البَلَدِ', type: 'Meccan', ayahsCount: 20},
  {n: 91, name: 'سُورَةُ الشَّمْسِ', type: 'Meccan', ayahsCount: 15},
  {n: 92, name: 'سُورَةُ اللَّيْلِ', type: 'Meccan', ayahsCount: 21},
  {n: 93, name: 'سُورَةُ الضُّحَىٰ', type: 'Meccan', ayahsCount: 11},
  {n: 94, name: 'سُورَةُ الشَّرْحِ', type: 'Meccan', ayahsCount: 8},
  {n: 95, name: 'سُورَةُ التِّينِ', type: 'Meccan', ayahsCount: 8},
  {n: 96, name: 'سُورَةُ العَلَقِ', type: 'Meccan', ayahsCount: 19},
  {n: 97, name: 'سُورَةُ القَدْرِ', type: 'Meccan', ayahsCount: 5},
  {n: 98, name: 'سُورَةُ البَيِّنَةِ', type: 'Medinan', ayahsCount: 8},
  {n: 99, name: 'سُورَةُ الزَّلْزَلَةِ', type: 'Medinan', ayahsCount: 8},
  {n: 100, name: 'سُورَةُ العَادِيَاتِ', type: 'Meccan', ayahsCount: 11},
  {n: 101, name: 'سُورَةُ القَارِعَةِ', type: 'Meccan', ayahsCount: 11},
  {n: 102, name: 'سُورَةُ التَّكَاثُرِ', type: 'Meccan', ayahsCount: 8},
  {n: 103, name: 'سُورَةُ العَصْرِ', type: 'Meccan', ayahsCount: 3},
  {n: 104, name: 'سُورَةُ الهُمَزَةِ', type: 'Meccan', ayahsCount: 9},
  {n: 105, name: 'سُورَةُ الفِيلِ', type: 'Meccan', ayahsCount: 5},
  {n: 106, name: 'سُورَةُ قُرَيْشٍ', type: 'Meccan', ayahsCount: 4},
  {n: 107, name: 'سُورَةُ المَاعُونِ', type: 'Meccan', ayahsCount: 7},
  {n: 108, name: 'سُورَةُ الكَوْثَرِ', type: 'Meccan', ayahsCount: 3},
  {n: 109, name: 'سُورَةُ الكَافِرُونَ', type: 'Meccan', ayahsCount: 6},
  {n: 110, name: 'سُورَةُ النَّصْرِ', type: 'Medinan', ayahsCount: 3},
  {n: 111, name: 'سُورَةُ المَسَدِ', type: 'Meccan', ayahsCount: 5},
  {n: 112, name: 'سُورَةُ الإِخْلَاصِ', type: 'Meccan', ayahsCount: 4},
  {n: 113, name: 'سُورَةُ الفَلَقِ', type: 'Meccan', ayahsCount: 5},
  {n: 114, name: 'سُورَةُ النَّاسِ', type: 'Meccan', ayahsCount: 6},
];

function normalizeArabicQuery(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim()
    .toLowerCase();
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface QuranAudioViewProps {
  preferredReciter?: ReciterId;
}

export const QuranAudioView: React.FC<QuranAudioViewProps> = ({
  preferredReciter = 'alafasy',
}) => {
  const [selectedSheikh, setSelectedSheikh] = useState<ReciterInfo | null>(null);
  const [sheikhSearch, setSheikhSearch] = useState('');
  const [surahSearch, setSurahSearch] = useState('');
  const [revelationFilter, setRevelationFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [surahsList, setSurahsList] = useState<SurahMetaItem[]>(SURAH_META_114);

  // Active MP3 Player state
  const [activeTrack, setActiveTrack] = useState<{
    sheikh: ReciterInfo;
    surah: SurahMetaItem;
  } | null>(null);
  const [fullScreenPlayerOpen, setFullScreenPlayerOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [repeatSurah, setRepeatSurah] = useState(false);
  const [shuffleMode, setShuffleMode] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [cachedSurahsMap, setCachedSurahsMap] = useState<Record<string, boolean>>({});
  const [topThreeCounts, setTopThreeCounts] = useState<Partial<Record<ReciterId, number>>>({});
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [bulkDownloadProgress, setBulkDownloadProgress] = useState<{
    mode: 'single' | 'top3';
    reciterId: ReciterId;
    done: number;
    total: number;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioSessionRef = useRef(0);
  const repeatRef = useRef(repeatSurah);
  repeatRef.current = repeatSurah;
  const shuffleRef = useRef(shuffleMode);
  shuffleRef.current = shuffleMode;
  const playedHistoryRef = useRef<number[]>([]);
  const surahsListRef = useRef(surahsList);
  surahsListRef.current = surahsList;
  const bulkAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  useHardwareBack(fullScreenPlayerOpen, () => {
    setFullScreenPlayerOpen(false);
  });

  useHardwareBack(!fullScreenPlayerOpen && Boolean(selectedSheikh), () => {
    setSelectedSheikh(null);
    setSurahSearch('');
  });

  // Enrich surah list from /data/quran.json when cached/loaded
  useEffect(() => {
    let active = true;
    loadOfflineJson<
      Array<{n: number; name: string; type: 'Meccan' | 'Medinan'; ayahs?: unknown[]}>
    >('/data/quran.json')
      .then((raw) => {
        if (!active || !Array.isArray(raw) || raw.length < 114) return;
        setSurahsList(
          raw.map((s) => ({
            n: s.n,
            name: s.name,
            type: s.type === 'Medinan' ? 'Medinan' : 'Meccan',
            ayahsCount: Array.isArray(s.ayahs) ? s.ayahs.length : 0,
          })),
        );
      })
      .catch(() => {
        // Keep static 114-surah fallback list
      });
    return () => {
      active = false;
    };
  }, []);

  // Check cached status for active sheikh's surahs
  useEffect(() => {
    const checkSheikh = selectedSheikh || activeTrack?.sheikh;
    if (!checkSheikh) return;
    let cancelled = false;
    const check = async () => {
      const updates: Record<string, boolean> = {};
      for (const s of surahsList) {
        if (cancelled) return;
        const url = getSurahAudioUrl(checkSheikh.id, s.n);
        const key = `${checkSheikh.id}:${s.n}`;
        if (await isAudioCached(url)) {
          updates[key] = true;
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setCachedSurahsMap((prev) => ({...prev, ...updates}));
      }
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, [selectedSheikh, activeTrack?.sheikh, surahsList]);

  const stopAndCleanAudio = () => {
    audioSessionRef.current += 1;
    const cur = audioRef.current;
    if (cur) {
      cur.onended = null;
      cur.onerror = null;
      cur.ontimeupdate = null;
      cur.onloadedmetadata = null;
      cur.onwaiting = null;
      cur.oncanplay = null;
      cur.pause();
      try {
        cur.removeAttribute('src');
        cur.load();
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    setIsPlaying(false);
    setIsLoadingAudio(false);
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      bulkAbortRef.current?.abort();
      stopAndCleanAudio();
    };
  }, []);

  const refreshTopThreeCounts = async () => {
    const entries = await Promise.all(
      TOP_THREE_OFFLINE_RECITERS.map(async (recId) => {
        const res = await countCachedSurahsForReciter(recId);
        return [recId, res.cachedCount] as const;
      }),
    );
    if (!isMountedRef.current) return;
    setTopThreeCounts((prev) => {
      const next = {...prev};
      for (const [id, count] of entries) {
        next[id] = count;
      }
      return next;
    });
  };

  useEffect(() => {
    void refreshTopThreeCounts();
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const pickRandomSurah = (currentSurahNumber?: number): SurahMetaItem => {
    const all = surahsListRef.current;
    const recent = new Set(playedHistoryRef.current);
    if (currentSurahNumber) recent.add(currentSurahNumber);

    let candidates = all.filter((s) => !recent.has(s.n));
    if (candidates.length === 0) {
      playedHistoryRef.current = currentSurahNumber ? [currentSurahNumber] : [];
      candidates = all.filter((s) => s.n !== currentSurahNumber);
    }
    if (candidates.length === 0) return all[0];
    return candidates[Math.floor(Math.random() * candidates.length)];
  };

  const playSurah = async (
    sheikh: ReciterInfo,
    surah: SurahMetaItem,
    options?: {openFullScreen?: boolean; forceStartNew?: boolean},
  ) => {
    if (options?.openFullScreen !== false) {
      setFullScreenPlayerOpen(true);
    }

    // Toggle pause/resume if tapping currently active track
    if (
      !options?.forceStartNew &&
      activeTrack?.sheikh.id === sheikh.id &&
      activeTrack?.surah.n === surah.n &&
      audioRef.current
    ) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        setAudioError(null);
        try {
          await audioRef.current.play();
          setIsPlaying(true);
        } catch {
          setAudioError('تعذر استئناف التلاوة — تحقق من الاتصال أو التوافق الصوتي.');
        }
      }
      return;
    }

    stopAndCleanAudio();
    const session = ++audioSessionRef.current;

    if (!playedHistoryRef.current.includes(surah.n)) {
      playedHistoryRef.current.push(surah.n);
    }

    setActiveTrack({sheikh, surah});
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);
    setIsLoadingAudio(true);

    const rawUrl = getSurahAudioUrl(sheikh.id, surah.n);
    try {
      const playable = await resolveOfflinePlayableUrl(rawUrl);
      if (audioSessionRef.current !== session) return;

      const audio = new Audio();
      audio.preload = 'auto';
      audio.playbackRate = playbackRate;
      audio.src = playable;
      audioRef.current = audio;
      registerExclusiveAudio(audio, () => {
        setIsPlaying(false);
        setIsLoadingAudio(false);
      });

      audio.onloadedmetadata = () => {
        if (audioSessionRef.current !== session) return;
        setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      };
      audio.ontimeupdate = () => {
        if (audioSessionRef.current !== session) return;
        setCurrentTime(audio.currentTime || 0);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      };
      audio.onwaiting = () => {
        if (audioSessionRef.current !== session) return;
        setIsLoadingAudio(true);
      };
      audio.oncanplay = () => {
        if (audioSessionRef.current !== session) return;
        setIsLoadingAudio(false);
      };
      audio.onended = () => {
        if (audioSessionRef.current !== session) return;
        if (repeatRef.current) {
          audio.currentTime = 0;
          void audio.play();
          return;
        }
        if (shuffleRef.current) {
          const randomSurah = pickRandomSurah(surah.n);
          void playSurah(sheikh, randomSurah, {
            openFullScreen: false,
            forceStartNew: true,
          });
          return;
        }
        if (surah.n < 114) {
          const nextSurah = surahsListRef.current.find((item) => item.n === surah.n + 1);
          if (nextSurah) {
            void playSurah(sheikh, nextSurah, {
              openFullScreen: false,
              forceStartNew: true,
            });
            return;
          }
        }
        setIsPlaying(false);
      };
      audio.onerror = () => {
        if (audioSessionRef.current !== session) return;
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setAudioError('هذه السورة غير محفوظة في الذاكرة المحلية بعد — يمكنك الضغط على «حفظ أوفلاين» عند توفر الشبكة.');
      };

      await audio.play();
      if (audioSessionRef.current !== session) return;
      setIsLoadingAudio(false);
      setIsPlaying(true);
    } catch {
      if (audioSessionRef.current !== session) return;
      setIsLoadingAudio(false);
      setIsPlaying(false);
      setAudioError('هذه السورة غير محفوظة في الذاكرة المحلية بعد.');
    }
  };

  const handleStartShufflePlay = (sheikh: ReciterInfo) => {
    setShuffleMode(true);
    shuffleRef.current = true;
    const picked = pickRandomSurah(activeTrack?.surah.n);
    void playSurah(sheikh, picked, {
      openFullScreen: true,
      forceStartNew: true,
    });
  };

  const handleStepSurah = (dir: -1 | 1) => {
    if (!activeTrack) return;
    if (shuffleMode) {
      const randomSurah = pickRandomSurah(activeTrack.surah.n);
      void playSurah(activeTrack.sheikh, randomSurah, {
        openFullScreen: false,
        forceStartNew: true,
      });
      return;
    }
    const nextNum = activeTrack.surah.n + dir;
    if (nextNum < 1 || nextNum > 114) return;
    const target = surahsList.find((s) => s.n === nextNum);
    if (target) {
      void playSurah(activeTrack.sheikh, target, {
        openFullScreen: false,
        forceStartNew: true,
      });
    }
  };

  const handleSeek = (val: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = val;
    setCurrentTime(val);
  };

  const handleDownloadSurah = async (sheikh: ReciterInfo, surah: SurahMetaItem) => {
    const key = `${sheikh.id}:${surah.n}`;
    if (downloadingKey === key) return;
    setDownloadingKey(key);
    const ok = await cacheAudioUrl(getSurahAudioUrl(sheikh.id, surah.n));
    if (!isMountedRef.current) return;
    setDownloadingKey((prev) => (prev === key ? null : prev));
    if (ok) {
      setCachedSurahsMap((prev) => ({...prev, [key]: true}));
      if (TOP_THREE_OFFLINE_RECITERS.includes(sheikh.id)) {
        void refreshTopThreeCounts();
      }
    }
  };

  const cancelBulkDownload = () => {
    bulkAbortRef.current?.abort();
    bulkAbortRef.current = null;
    setBulkDownloadProgress(null);
  };

  const startSingleReciterOfflineDownload = async (reciterId: ReciterId) => {
    if (bulkDownloadProgress) return;
    const controller = new AbortController();
    bulkAbortRef.current = controller;
    setBulkDownloadProgress({mode: 'single', reciterId, done: 0, total: 114});

    await downloadReciterCompleteQuranOffline(
      reciterId,
      (done, total) => {
        if (!isMountedRef.current || controller.signal.aborted) return;
        setBulkDownloadProgress({mode: 'single', reciterId, done, total});
      },
      controller.signal,
    );

    if (!isMountedRef.current) return;
    const updates: Record<string, boolean> = {};
    for (const s of surahsList) {
      if (await isAudioCached(getSurahAudioUrl(reciterId, s.n))) {
        updates[`${reciterId}:${s.n}`] = true;
      }
    }
    if (!isMountedRef.current) return;
    setCachedSurahsMap((prev) => ({...prev, ...updates}));
    if (TOP_THREE_OFFLINE_RECITERS.includes(reciterId)) {
      await refreshTopThreeCounts();
    }
    bulkAbortRef.current = null;
    setBulkDownloadProgress(null);
  };

  const startTopThreeOfflineDownload = async () => {
    if (bulkDownloadProgress) return;
    const controller = new AbortController();
    bulkAbortRef.current = controller;
    setBulkDownloadProgress({
      mode: 'top3',
      reciterId: TOP_THREE_OFFLINE_RECITERS[0],
      done: 0,
      total: TOP_THREE_OFFLINE_RECITERS.length * 114,
    });

    await downloadTopThreeRecitersQuranAudioOffline(
      ({done, total, currentReciterId}) => {
        if (!isMountedRef.current || controller.signal.aborted) return;
        setBulkDownloadProgress({
          mode: 'top3',
          reciterId: currentReciterId,
          done,
          total,
        });
      },
      controller.signal,
    );

    if (!isMountedRef.current) return;
    await refreshTopThreeCounts();
    bulkAbortRef.current = null;
    setBulkDownloadProgress(null);
  };

  const filteredSheikhs = useMemo(() => {
    const q = normalizeArabicQuery(sheikhSearch);
    return RECITERS_50.map((reciter, idx) => ({reciter, order: idx + 1})).filter(
      ({reciter, order}) => {
        if (!q) return true;
        const hay = normalizeArabicQuery(
          `${reciter.nameAr} ${reciter.shortNameAr} ${reciter.styleAr} ${order}`,
        );
        return hay.includes(q);
      },
    );
  }, [sheikhSearch]);

  const filteredSurahs = useMemo(() => {
    const q = normalizeArabicQuery(surahSearch);
    return surahsList.filter((s) => {
      if (revelationFilter !== 'all' && s.type !== revelationFilter) return false;
      if (!q) return true;
      const hay = normalizeArabicQuery(`${s.n} ${s.name}`);
      return hay.includes(q);
    });
  }, [surahsList, surahSearch, revelationFilter]);

  const activeCacheKey = activeTrack
    ? `${activeTrack.sheikh.id}:${activeTrack.surah.n}`
    : '';
  const isActiveCached = Boolean(activeCacheKey && cachedSurahsMap[activeCacheKey]);
  const isActiveDownloading = Boolean(
    activeCacheKey && downloadingKey === activeCacheKey,
  );

  return (
    <div className="space-y-4 pb-6">
      {/* FULL-SCREEN MP3 PLAYER OVERLAY */}
      {activeTrack && fullScreenPlayerOpen && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="مشغل القرآن MP3 الكامل"
          className="fixed inset-0 z-50 flex h-dvh w-screen flex-col justify-between overflow-y-auto bg-[#050505] px-5 pt-4 pb-6 text-white"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setFullScreenPlayerOpen(false)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 bg-[#0D0B04] px-3 text-xs font-extrabold text-[#FCE38A] active:scale-95"
            >
              <ChevronDown className="h-4 w-4" />
              <span>قائمة السور</span>
            </button>

            <div className="min-w-0 text-center">
              <p className="text-[11px] font-bold text-[#C9A227]">
                مشغل MP3 الكامل
              </p>
              <p className="truncate text-xs font-extrabold text-zinc-200">
                الشيخ {activeTrack.sheikh.nameAr}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                stopAndCleanAudio();
                setActiveTrack(null);
                setFullScreenPlayerOpen(false);
              }}
              aria-label="إيقاف وإغلاق المشغل"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/50 bg-[#0D0B04] text-[#FCE38A] active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Center Artwork & Surah Title */}
          <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
            <div
              className={`relative flex h-48 w-48 items-center justify-center rounded-full border-2 border-[#C9A227] bg-gradient-to-b from-[#1A1304] via-[#0B0903] to-black shadow-[0_0_60px_rgba(201,162,39,0.22)] sm:h-56 sm:w-56 ${
                isPlaying ? 'ring-4 ring-[#C9A227]/25' : ''
              }`}
            >
              <div className="flex flex-col items-center justify-center px-4">
                <span className="font-mono-num text-xs font-extrabold text-[#C9A227]">
                  سورة رقم {activeTrack.surah.n}
                </span>
                <p className="font-quran mt-2 text-3xl font-bold leading-snug text-[#FCE38A] sm:text-4xl">
                  {activeTrack.surah.name}
                </p>
                <span className="mt-2 text-[11px] font-semibold text-zinc-400">
                  {activeTrack.surah.type === 'Medinan' ? 'مدنية' : 'مكية'} ·{' '}
                  {activeTrack.surah.ayahsCount} آية
                </span>
              </div>
            </div>

            <div className="mt-6 space-y-1">
              <h2 className="text-xl font-extrabold text-white">
                {activeTrack.surah.name}
              </h2>
              <p className="text-sm font-bold text-[#C9A227]">
                بصوت الشيخ {activeTrack.sheikh.nameAr}
              </p>
              <p className="text-xs text-zinc-400">
                {activeTrack.sheikh.styleAr}
                {shuffleMode ? ' · تشغيل عشوائي مفعّل' : ''}
                {repeatSurah ? ' · تكرار السورة مفعّل' : ''}
              </p>
            </div>
          </div>

          {/* Bottom Controls */}
          <div className="mx-auto w-full max-w-md space-y-4">
            {audioError && (
              <p className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-center text-xs font-bold text-rose-200">
                {audioError}
              </p>
            )}

            {/* Seek Scrubber */}
            <div className="space-y-1.5">
              <input
                type="range"
                dir="ltr"
                min={0}
                max={duration > 0 ? duration : 100}
                step={1}
                value={duration > 0 ? Math.min(currentTime, duration) : 0}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="موضع التلاوة"
                className="h-2 w-full cursor-pointer accent-[#C9A227]"
              />
              <div
                dir="ltr"
                className="font-mono-num flex justify-between text-xs font-bold text-[#FCE38A]"
              >
                <span>{formatSeconds(currentTime)}</span>
                <span>{duration > 0 ? formatSeconds(duration) : '--:--'}</span>
              </div>
            </div>

            {/* Primary Transport Row: Shuffle · Prev · Play/Pause · Next · Repeat */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShuffleMode((s) => !s)}
                aria-label="تشغيل عشوائي"
                title="تشغيل عشوائي"
                className={`flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-2xl border px-2.5 text-xs font-extrabold transition active:scale-95 ${
                  shuffleMode
                    ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 bg-[#0D0B04] text-zinc-300'
                }`}
              >
                <Shuffle className="h-4 w-4" />
                <span>عشوائي</span>
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleStepSurah(-1)}
                  disabled={!shuffleMode && activeTrack.surah.n <= 1}
                  aria-label="السورة السابقة"
                  className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C9A227]/60 bg-[#0D0B04] text-[#FCE38A] active:scale-95 disabled:opacity-35"
                >
                  <SkipForward className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void playSurah(activeTrack.sheikh, activeTrack.surah, {
                      openFullScreen: true,
                    })
                  }
                  aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] text-black shadow-[0_0_28px_rgba(201,162,39,0.45)] active:scale-95"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-7 w-7" />
                  ) : (
                    <Play className="h-7 w-7 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleStepSurah(1)}
                  disabled={!shuffleMode && activeTrack.surah.n >= 114}
                  aria-label={shuffleMode ? 'سورة عشوائية تالية' : 'السورة التالية'}
                  className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C9A227]/60 bg-[#0D0B04] text-[#FCE38A] active:scale-95 disabled:opacity-35"
                >
                  <SkipBack className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setRepeatSurah((r) => !r)}
                aria-label="تكرار السورة"
                title="تكرار السورة"
                className={`flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-2xl border px-2.5 text-xs font-extrabold transition active:scale-95 ${
                  repeatSurah
                    ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 bg-[#0D0B04] text-zinc-300'
                }`}
              >
                <Repeat className="h-4 w-4" />
                <span>تكرار</span>
              </button>
            </div>

            {/* Secondary Action Row: Playback Rate + Random Pick Now + Offline Cache */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  setPlaybackRate((prev) =>
                    prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1,
                  )
                }
                className="font-mono-num flex min-h-[44px] items-center justify-center rounded-xl border border-[#C9A227]/45 bg-[#0D0B04] text-xs font-extrabold text-[#FCE38A] active:scale-95"
              >
                السرعة {playbackRate}x
              </button>

              <button
                type="button"
                onClick={() => handleStartShufflePlay(activeTrack.sheikh)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#C9A227] bg-[#C9A227]/15 text-xs font-extrabold text-[#FCE38A] active:scale-95"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>سورة عشوائية</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleDownloadSurah(activeTrack.sheikh, activeTrack.surah)
                }
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold active:scale-95 ${
                  isActiveCached
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#C9A227]/45 bg-[#0D0B04] text-[#FCE38A]'
                }`}
              >
                {isActiveDownloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isActiveCached ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{isActiveCached ? 'محفوظة' : 'حفظ أوفلاين'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-3xl border-2 border-[#C9A227] bg-[#050505] p-4 text-white">
        {selectedSheikh ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedSheikh(null);
                  setSurahSearch('');
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A227] bg-black px-3 text-xs font-extrabold text-[#FCE38A] active:scale-95"
              >
                <ArrowRight className="h-4 w-4" />
                <span>الـ 50 شيخًا</span>
              </button>

              <button
                type="button"
                onClick={() => handleStartShufflePlay(selectedSheikh)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C9A227] px-3.5 text-xs font-extrabold text-black active:scale-95"
              >
                <Shuffle className="h-4 w-4" />
                <span>تشغيل عشوائي</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/20 text-[#FCE38A]">
                <Volume2 className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-extrabold text-[#FCE38A]">
                  الشيخ {selectedSheikh.nameAr}
                </h2>
                <p className="text-xs text-zinc-300">
                  {selectedSheikh.styleAr} · 114 سورة MP3 كاملة
                </p>
              </div>
            </div>

            {bulkDownloadProgress?.mode === 'single' &&
            bulkDownloadProgress.reciterId === selectedSheikh.id ? (
              <div className="space-y-2 rounded-xl border border-[#C9A227] bg-[#141004] p-3">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#FCE38A]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    جاري حفظ القرآن كامل بدون نت ({bulkDownloadProgress.done} /{' '}
                    {bulkDownloadProgress.total} سورة)
                  </span>
                  <button
                    type="button"
                    onClick={cancelBulkDownload}
                    className="rounded-lg border border-rose-500/60 bg-rose-950/50 px-2.5 py-1 text-[11px] font-bold text-rose-200"
                  >
                    إلغاء
                  </button>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-[#C9A227] transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((bulkDownloadProgress.done / Math.max(1, bulkDownloadProgress.total)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={bulkDownloadProgress !== null}
                onClick={() => void startSingleReciterOfflineDownload(selectedSheikh.id)}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#C9A227] bg-[#141004] px-3 text-xs font-extrabold text-[#FCE38A] active:scale-[0.99] disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                <span>
                  حفظ المصحف كامل بدون نت لهذا الشيخ (
                  {
                    surahsList.filter(
                      (s) => cachedSurahsMap[`${selectedSheikh.id}:${s.n}`],
                    ).length
                  }
                  /114 سورة)
                </span>
              </button>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
              <input
                type="text"
                value={surahSearch}
                onChange={(e) => setSurahSearch(e.target.value)}
                placeholder="ابحث باسم السورة أو رقمها (البقرة، الكهف، 36)..."
                className="w-full rounded-xl border border-[#C9A227]/60 bg-[#0D0D0D] py-2.5 pr-9 pl-9 text-sm text-white outline-none focus:border-[#C9A227]"
              />
              {surahSearch && (
                <button
                  type="button"
                  onClick={() => setSurahSearch('')}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex gap-2">
              {(
                [
                  ['all', 'كل السور (114)'],
                  ['Meccan', 'مكية'],
                  ['Medinan', 'مدنية'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRevelationFilter(key)}
                  className={`min-h-[38px] flex-1 rounded-xl border text-xs font-extrabold transition ${
                    revelationFilter === key
                      ? 'border-[#C9A227] bg-[#C9A227] text-black'
                      : 'border-[#C9A227]/40 text-zinc-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#FCE38A]">
                  <Headphones className="h-6 w-6" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#FCE38A]">
                    القرآن بصوت ({RECITERS_50.length} شيخًا)
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-300">
                    اختر الشيخ ثم اختر السورة أو ابدأ التشغيل العشوائي بملء الشاشة
                  </p>
                </div>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
              <input
                type="text"
                value={sheikhSearch}
                onChange={(e) => setSheikhSearch(e.target.value)}
                placeholder="ابحث باسم الشيخ (العفاسي، المنشاوي، السديس، الدوسري)..."
                className="w-full rounded-xl border border-[#C9A227]/60 bg-[#0D0D0D] py-2.5 pr-9 pl-9 text-sm text-white outline-none focus:border-[#C9A227]"
              />
              {sheikhSearch && (
                <button
                  type="button"
                  onClick={() => setSheikhSearch('')}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Minimized Player Bar when Full-Screen MP3 is minimized */}
      {activeTrack && !fullScreenPlayerOpen && (
        <div className="sticky top-2 z-20 flex items-center justify-between gap-2 rounded-2xl border-2 border-[#C9A227] bg-[#0B0903] p-3 text-white shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
          <button
            type="button"
            onClick={() => setFullScreenPlayerOpen(true)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C9A227]/20 text-[#FCE38A]">
              <Maximize2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-[#FCE38A]">
                {activeTrack.surah.n}. {activeTrack.surah.name}
              </p>
              <p className="truncate text-xs text-zinc-300">
                الشيخ {activeTrack.sheikh.nameAr}
                {shuffleMode ? ' · عشوائي' : ''}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                void playSurah(activeTrack.sheikh, activeTrack.surah, {
                  openFullScreen: false,
                })
              }
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#C9A227] text-black active:scale-95"
            >
              {isLoadingAudio ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleStepSurah(1)}
              aria-label="التالي"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#FCE38A] active:scale-95"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setFullScreenPlayerOpen(true)}
              aria-label="ملء الشاشة"
              className="inline-flex h-10 items-center rounded-xl border border-[#C9A227] bg-[#C9A227]/15 px-2.5 text-xs font-bold text-[#FCE38A]"
            >
              تكبير
            </button>
          </div>
        </div>
      )}

      {/* Main Content: Either 50 Sheikhs Vertical List OR Selected Sheikh 114 Surah MP3 List */}
      {!selectedSheikh ? (
        <div className="flex flex-col space-y-3">
          {/* Dedicated Top-3 Reciters Full Offline Quran Manager */}
          <div className="rounded-3xl border-2 border-[#C9A227] bg-[#0B0903] p-4 text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#FCE38A]">
                  القرآن كامل بدون نت — التلت شيوخ
                </h3>
                <p className="mt-0.5 text-[11px] text-zinc-300">
                  المنشاوي · عبد الباسط · العفاسي — حمل 114 سورة لكل شيخ للاستماع بدون إنترنت بالكامل
                </p>
              </div>
              {bulkDownloadProgress?.mode === 'top3' ? (
                <button
                  type="button"
                  onClick={cancelBulkDownload}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/60 bg-rose-950/60 px-3 text-xs font-extrabold text-rose-200"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>إلغاء التحميل</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={bulkDownloadProgress !== null}
                  onClick={() => void startTopThreeOfflineDownload()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تحميل الثلاثة (342 سورة)</span>
                </button>
              )}
            </div>

            {bulkDownloadProgress && (
              <div className="mt-3 space-y-1.5 rounded-xl border border-[#C9A227]/50 bg-black/70 p-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#FCE38A]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    الشيخ{' '}
                    {RECITERS_50.find((r) => r.id === bulkDownloadProgress.reciterId)
                      ?.shortNameAr || ''}
                  </span>
                  <span className="font-mono-num">
                    {bulkDownloadProgress.done} / {bulkDownloadProgress.total} سورة
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-[#C9A227] transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((bulkDownloadProgress.done / Math.max(1, bulkDownloadProgress.total)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {TOP_THREE_OFFLINE_RECITERS.map((recId) => {
                const rec = RECITERS_50.find((r) => r.id === recId);
                if (!rec) return null;
                const count = topThreeCounts[recId] ?? 0;
                const isFull = count >= 114;
                const isThisDownloading =
                  bulkDownloadProgress?.reciterId === recId &&
                  bulkDownloadProgress.mode === 'single';
                return (
                  <div
                    key={recId}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 ${
                      isFull
                        ? 'border-emerald-500/60 bg-emerald-950/25'
                        : 'border-[#C9A227]/45 bg-black/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSheikh(rec)}
                      className="min-w-0 flex-1 text-right"
                    >
                      <p className="truncate text-xs font-extrabold text-[#FCE38A]">
                        {rec.shortNameAr}
                      </p>
                      <p className="font-mono-num text-[11px] text-zinc-300">
                        {isFull ? '114/114 سورة ✓' : `${count}/114 سورة محفوظة`}
                      </p>
                    </button>
                    {isThisDownloading ? (
                      <button
                        type="button"
                        onClick={cancelBulkDownload}
                        className="shrink-0 rounded-xl border border-rose-500/60 bg-rose-950/50 px-2.5 py-1.5 text-[11px] font-bold text-rose-200"
                      >
                        إيقاف
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={bulkDownloadProgress !== null}
                        onClick={() => void startSingleReciterOfflineDownload(recId)}
                        className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold ${
                          isFull
                            ? 'border border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                            : 'bg-[#C9A227] text-black disabled:opacity-50'
                        }`}
                      >
                        {isFull ? 'مكتمل ✓' : 'تحميل الكل'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col space-y-2">
          {filteredSheikhs.length === 0 ? (
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-6 text-center text-sm font-bold text-slate-700 dark:bg-[#050505] dark:text-zinc-300">
              لا يوجد شيخ مطابق للبحث.
            </div>
          ) : (
            filteredSheikhs.map(({reciter, order}) => {
              const isPreferred = reciter.id === preferredReciter;
              const isCurrentlyPlaying =
                activeTrack?.sheikh.id === reciter.id && isPlaying;
              const isTopThree = TOP_THREE_OFFLINE_RECITERS.includes(reciter.id);
              const cachedCount = topThreeCounts[reciter.id] ?? 0;
              return (
                <button
                  key={reciter.id}
                  type="button"
                  onClick={() => setSelectedSheikh(reciter)}
                  className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-right transition active:scale-[0.99] ${
                    isCurrentlyPlaying
                      ? 'border-[#FCE38A] bg-[#171203] text-white'
                      : isPreferred
                        ? 'border-[#C9A227] bg-[#C9A227]/12 text-slate-900 dark:text-white'
                        : 'border-[#C9A227]/55 bg-white text-slate-900 hover:border-[#C9A227] dark:bg-[#050505] dark:text-white'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/70 bg-[#C9A227]/15 text-xs font-extrabold text-[#9A7415] dark:text-[#FCE38A]">
                      {order}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold">
                        الشيخ {reciter.nameAr}
                        {isPreferred ? ' · المفضل' : ''}
                      </p>
                      <p className="truncate text-[11px] text-slate-600 dark:text-zinc-400">
                        {reciter.styleAr} · 114 سورة
                        {isTopThree
                          ? cachedCount >= 114
                            ? ' · أوفلاين بالكامل (114/114) ✓'
                            : cachedCount > 0
                              ? ` · محفوظ ${cachedCount}/114 أوفلاين`
                              : ' · 0/114 متاح للتحميل أوفلاين'
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#C9A227]">
                    <span>فتح</span>
                    <ChevronLeft className="h-4 w-4" />
                  </div>
                </button>
              );
            })
          )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col space-y-2">
          {filteredSurahs.length === 0 ? (
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-6 text-center text-sm font-bold text-slate-700 dark:bg-[#050505] dark:text-zinc-300">
              لا توجد سورة مطابقة للبحث.
            </div>
          ) : (
            filteredSurahs.map((surah) => {
              const isSelected =
                activeTrack?.sheikh.id === selectedSheikh.id &&
                activeTrack?.surah.n === surah.n;
              const cacheKey = `${selectedSheikh.id}:${surah.n}`;
              const isCached = Boolean(cachedSurahsMap[cacheKey]);
              const isDownloading = downloadingKey === cacheKey;

              return (
                <div
                  key={surah.n}
                  className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2.5 transition ${
                    isSelected
                      ? 'border-[#FCE38A] bg-[#161204] text-white'
                      : 'border-[#C9A227]/45 bg-white text-slate-900 dark:bg-[#050505] dark:text-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      void playSurah(selectedSheikh, surah, {openFullScreen: true})
                    }
                    className="flex min-w-0 flex-1 items-center gap-3 text-right"
                  >
                    <span
                      className={`font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                        isSelected
                          ? 'bg-[#C9A227] text-black'
                          : 'border border-[#C9A227]/60 bg-[#C9A227]/12 text-[#9A7415] dark:text-[#FCE38A]'
                      }`}
                    >
                      {isSelected && isLoadingAudio ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isSelected && isPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        surah.n
                      )}
                    </span>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold">
                        {surah.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {surah.type === 'Medinan' ? 'مدنية' : 'مكية'} ·{' '}
                        {surah.ayahsCount} آية · MP3
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSurah(selectedSheikh, surah)}
                      aria-label={`حفظ ${surah.name} بدون نت`}
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border text-xs font-bold ${
                        isCached
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                          : 'border-[#C9A227]/45 text-[#C9A227] hover:bg-[#C9A227]/15'
                      }`}
                    >
                      {isDownloading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isCached ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void playSurah(selectedSheikh, surah, {openFullScreen: true})
                      }
                      className={`inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-extrabold ${
                        isSelected && isPlaying
                          ? 'bg-[#FCE38A] text-black'
                          : 'bg-[#C9A227] text-black'
                      }`}
                    >
                      {isSelected && isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>إيقاف</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>تشغيل</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
