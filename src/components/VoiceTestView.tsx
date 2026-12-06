import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderHeart,
  History,
  Loader2,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {CompactSurah, ReciterId} from '../types';
import {INITIAL_QURAN_SEED} from '../data/initialSeedData';
import {loadOfflineJson} from '../utils/offlineAudioCache';
import {
  deleteMushafiRecord,
  listMushafiRecords,
  MushafiRecord,
  saveMushafiRecord,
} from '../utils/offlineDb';
import {enhanceQuranVoice} from '../utils/voiceEnhancer';

interface VoiceTestViewProps {
  preferredReciter?: ReciterId;
}

export const ALL_114_SURAHS: Array<{number: number; nameAr: string; ayahsCount: number}> = [
  {number: 1, nameAr: 'الفاتحة', ayahsCount: 7},
  {number: 2, nameAr: 'البقرة', ayahsCount: 286},
  {number: 3, nameAr: 'آل عمران', ayahsCount: 200},
  {number: 4, nameAr: 'النساء', ayahsCount: 176},
  {number: 5, nameAr: 'المائدة', ayahsCount: 120},
  {number: 6, nameAr: 'الأنعام', ayahsCount: 165},
  {number: 7, nameAr: 'الأعراف', ayahsCount: 206},
  {number: 8, nameAr: 'الأنفال', ayahsCount: 75},
  {number: 9, nameAr: 'التوبة', ayahsCount: 129},
  {number: 10, nameAr: 'يونس', ayahsCount: 109},
  {number: 11, nameAr: 'هود', ayahsCount: 123},
  {number: 12, nameAr: 'يوسف', ayahsCount: 111},
  {number: 13, nameAr: 'الرعد', ayahsCount: 43},
  {number: 14, nameAr: 'إبراهيم', ayahsCount: 52},
  {number: 15, nameAr: 'الحجر', ayahsCount: 99},
  {number: 16, nameAr: 'النحل', ayahsCount: 128},
  {number: 17, nameAr: 'الإسراء', ayahsCount: 111},
  {number: 18, nameAr: 'الكهف', ayahsCount: 110},
  {number: 19, nameAr: 'مريم', ayahsCount: 98},
  {number: 20, nameAr: 'طه', ayahsCount: 135},
  {number: 21, nameAr: 'الأنبياء', ayahsCount: 112},
  {number: 22, nameAr: 'الحج', ayahsCount: 78},
  {number: 23, nameAr: 'المؤمنون', ayahsCount: 118},
  {number: 24, nameAr: 'النور', ayahsCount: 64},
  {number: 25, nameAr: 'الفرقان', ayahsCount: 77},
  {number: 26, nameAr: 'الشعراء', ayahsCount: 227},
  {number: 27, nameAr: 'النمل', ayahsCount: 93},
  {number: 28, nameAr: 'القصص', ayahsCount: 88},
  {number: 29, nameAr: 'العنكبوت', ayahsCount: 69},
  {number: 30, nameAr: 'الروم', ayahsCount: 60},
  {number: 31, nameAr: 'لقمان', ayahsCount: 34},
  {number: 32, nameAr: 'السجدة', ayahsCount: 30},
  {number: 33, nameAr: 'الأحزاب', ayahsCount: 73},
  {number: 34, nameAr: 'سبأ', ayahsCount: 54},
  {number: 35, nameAr: 'فاطر', ayahsCount: 45},
  {number: 36, nameAr: 'يس', ayahsCount: 83},
  {number: 37, nameAr: 'الصافات', ayahsCount: 182},
  {number: 38, nameAr: 'ص', ayahsCount: 88},
  {number: 39, nameAr: 'الزمر', ayahsCount: 75},
  {number: 40, nameAr: 'غافر', ayahsCount: 85},
  {number: 41, nameAr: 'فصلت', ayahsCount: 54},
  {number: 42, nameAr: 'الشورى', ayahsCount: 53},
  {number: 43, nameAr: 'الزخرف', ayahsCount: 89},
  {number: 44, nameAr: 'الدخان', ayahsCount: 59},
  {number: 45, nameAr: 'الجاثية', ayahsCount: 37},
  {number: 46, nameAr: 'الأحقاف', ayahsCount: 35},
  {number: 47, nameAr: 'محمد', ayahsCount: 38},
  {number: 48, nameAr: 'الفتح', ayahsCount: 29},
  {number: 49, nameAr: 'الحجرات', ayahsCount: 18},
  {number: 50, nameAr: 'ق', ayahsCount: 45},
  {number: 51, nameAr: 'الذاريات', ayahsCount: 60},
  {number: 52, nameAr: 'الطور', ayahsCount: 49},
  {number: 53, nameAr: 'النجم', ayahsCount: 62},
  {number: 54, nameAr: 'القمر', ayahsCount: 55},
  {number: 55, nameAr: 'الرحمن', ayahsCount: 78},
  {number: 56, nameAr: 'الواقعة', ayahsCount: 96},
  {number: 57, nameAr: 'الحديد', ayahsCount: 29},
  {number: 58, nameAr: 'المجادلة', ayahsCount: 22},
  {number: 59, nameAr: 'الحشر', ayahsCount: 24},
  {number: 60, nameAr: 'الممتحنة', ayahsCount: 13},
  {number: 61, nameAr: 'الصف', ayahsCount: 14},
  {number: 62, nameAr: 'الجمعة', ayahsCount: 11},
  {number: 63, nameAr: 'المنافقون', ayahsCount: 11},
  {number: 64, nameAr: 'التغابن', ayahsCount: 18},
  {number: 65, nameAr: 'الطلاق', ayahsCount: 12},
  {number: 66, nameAr: 'التحريم', ayahsCount: 12},
  {number: 67, nameAr: 'الملك', ayahsCount: 30},
  {number: 68, nameAr: 'القلم', ayahsCount: 52},
  {number: 69, nameAr: 'الحاقة', ayahsCount: 52},
  {number: 70, nameAr: 'المعارج', ayahsCount: 44},
  {number: 71, nameAr: 'نوح', ayahsCount: 28},
  {number: 72, nameAr: 'الجن', ayahsCount: 28},
  {number: 73, nameAr: 'المزمل', ayahsCount: 20},
  {number: 74, nameAr: 'المدثر', ayahsCount: 56},
  {number: 75, nameAr: 'القيامة', ayahsCount: 40},
  {number: 76, nameAr: 'الإنسان', ayahsCount: 31},
  {number: 77, nameAr: 'المرسلات', ayahsCount: 50},
  {number: 78, nameAr: 'النبأ', ayahsCount: 40},
  {number: 79, nameAr: 'النازعات', ayahsCount: 46},
  {number: 80, nameAr: 'عبس', ayahsCount: 42},
  {number: 81, nameAr: 'التكوير', ayahsCount: 29},
  {number: 82, nameAr: 'الانفطار', ayahsCount: 19},
  {number: 83, nameAr: 'المطففين', ayahsCount: 36},
  {number: 84, nameAr: 'الانشقاق', ayahsCount: 25},
  {number: 85, nameAr: 'البروج', ayahsCount: 22},
  {number: 86, nameAr: 'الطارق', ayahsCount: 17},
  {number: 87, nameAr: 'الأعلى', ayahsCount: 19},
  {number: 88, nameAr: 'الغاشية', ayahsCount: 26},
  {number: 89, nameAr: 'الفجر', ayahsCount: 30},
  {number: 90, nameAr: 'البلد', ayahsCount: 20},
  {number: 91, nameAr: 'الشمس', ayahsCount: 15},
  {number: 92, nameAr: 'الليل', ayahsCount: 21},
  {number: 93, nameAr: 'الضحى', ayahsCount: 11},
  {number: 94, nameAr: 'الشرح', ayahsCount: 8},
  {number: 95, nameAr: 'التين', ayahsCount: 8},
  {number: 96, nameAr: 'العلق', ayahsCount: 19},
  {number: 97, nameAr: 'القدر', ayahsCount: 5},
  {number: 98, nameAr: 'البينة', ayahsCount: 8},
  {number: 99, nameAr: 'الزلزلة', ayahsCount: 8},
  {number: 100, nameAr: 'العاديات', ayahsCount: 11},
  {number: 101, nameAr: 'القارعة', ayahsCount: 11},
  {number: 102, nameAr: 'التكاثر', ayahsCount: 8},
  {number: 103, nameAr: 'العصر', ayahsCount: 3},
  {number: 104, nameAr: 'الهمزة', ayahsCount: 9},
  {number: 105, nameAr: 'الفيل', ayahsCount: 5},
  {number: 106, nameAr: 'قريش', ayahsCount: 4},
  {number: 107, nameAr: 'الماعون', ayahsCount: 7},
  {number: 108, nameAr: 'الكوثر', ayahsCount: 3},
  {number: 109, nameAr: 'الكافرون', ayahsCount: 6},
  {number: 110, nameAr: 'النصر', ayahsCount: 3},
  {number: 111, nameAr: 'المسد', ayahsCount: 5},
  {number: 112, nameAr: 'الإخلاص', ayahsCount: 4},
  {number: 113, nameAr: 'الفلق', ayahsCount: 5},
  {number: 114, nameAr: 'الناس', ayahsCount: 6},
];

interface QuranAyahItem {
  n: number;
  text: string;
}

interface DraftSession {
  surahNumber: number;
  surahName: string;
  currentAyahIndex: number;
  elapsedSec: number;
  mode: 'ayah' | 'surah';
  timestamp: number;
}

export const VoiceTestView: React.FC<VoiceTestViewProps> = () => {
  // Main Navigation: Record or My Mus'haf
  const [activeTab, setActiveTab] = useState<'record' | 'mushafi'>('record');

  // Surah & Mode selection
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [recitationMode, setRecitationMode] = useState<'ayah' | 'surah'>('ayah');

  // Ayahs content
  const [ayahsList, setAyahsList] = useState<QuranAyahItem[]>([]);
  const [currentAyahIndex, setCurrentAyahIndex] = useState<number>(0);
  const [loadingAyahs, setLoadingAyahs] = useState<boolean>(false);

  // Recording State
  const [recordingState, setRecordingState] = useState<
    'idle' | 'recording' | 'paused' | 'finished'
  >('idle');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [micActive, setMicActive] = useState<boolean>(false);
  const [applyEnhancement, setApplyEnhancement] = useState<boolean>(true);

  // Resume Draft State
  const [savedDraft, setSavedDraft] = useState<DraftSession | null>(null);

  // Audio Preview & Enhancement Modal
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState<boolean>(false);
  const [enhancerModalOpen, setEnhancerModalOpen] = useState<boolean>(false);
  const [isProcessingEnhancement, setIsProcessingEnhancement] = useState<boolean>(false);
  const [enhancedPreviewUrl, setEnhancedPreviewUrl] = useState<string | null>(null);
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null);

  // Finished Session Audio
  const [finishedAudioUrl, setFinishedAudioUrl] = useState<string | null>(null);
  const [finishedBlob, setFinishedBlob] = useState<Blob | null>(null);

  // Mus'haf saved list
  const [mushafiList, setMushafiList] = useState<MushafiRecord[]>([]);
  const [activeMushafiPlaying, setActiveMushafiPlaying] = useState<string | null>(null);

  // References - CRITICAL: Single MediaStream & Single MediaRecorder
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const previewAudioElRef = useRef<HTMLAudioElement | null>(null);

  const selectedSurahInfo = useMemo(() => {
    return (
      ALL_114_SURAHS.find((s) => s.number === selectedSurahNumber) ||
      ALL_114_SURAHS[0]
    );
  }, [selectedSurahNumber]);

  // Load Mushafi recordings from IndexedDB
  const refreshMushafi = useCallback(async () => {
    try {
      const records = await listMushafiRecords();
      setMushafiList(records);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshMushafi();
  }, [refreshMushafi]);

  // Check saved draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem('alzahabi_quran_rec_draft');
      if (raw) {
        const parsed = JSON.parse(raw) as DraftSession;
        if (parsed?.surahNumber && parsed?.surahName) {
          setSavedDraft(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch Ayahs from api.alquran.cloud with local JSON fallback
  const loadAyahs = useCallback(async (surahNum: number) => {
    setLoadingAyahs(true);
    try {
      // 1. Try https://api.alquran.cloud/v1/surah/{number}
      const res = await fetch(`https://api.alquran.cloud/v1/surah/${surahNum}`);
      if (res.ok) {
        const json = await res.json();
        if (json?.data?.ayahs && Array.isArray(json.data.ayahs)) {
          const list: QuranAyahItem[] = json.data.ayahs.map(
            (a: {numberInSurah: number; text: string}) => ({
              n: a.numberInSurah,
              text: a.text,
            }),
          );
          setAyahsList(list);
          setLoadingAyahs(false);
          return;
        }
      }
    } catch {
      // fallback
    }

    // 2. Fallback to /data/quran.json or INITIAL_QURAN_SEED
    try {
      const local = await loadOfflineJson<CompactSurah[]>('/data/quran.json');
      const found = local?.find((s) => s.n === surahNum);
      if (found && found.ayahs?.length) {
        setAyahsList(found.ayahs.map((a) => ({n: a.n, text: a.t})));
        setLoadingAyahs(false);
        return;
      }
    } catch {
      // ignore
    }

    const seed = INITIAL_QURAN_SEED.find((s) => s.n === surahNum);
    if (seed && seed.ayahs?.length) {
      setAyahsList(seed.ayahs.map((a) => ({n: a.n, text: a.t})));
    } else {
      setAyahsList([
        {n: 1, text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'},
      ]);
    }
    setLoadingAyahs(false);
  }, []);

  useEffect(() => {
    void loadAyahs(selectedSurahNumber);
  }, [selectedSurahNumber, loadAyahs]);

  // Auto-save draft every 5 seconds while active
  useEffect(() => {
    if (recordingState === 'recording' || recordingState === 'paused') {
      const interval = window.setInterval(() => {
        const draft: DraftSession = {
          surahNumber: selectedSurahNumber,
          surahName: selectedSurahInfo.nameAr,
          currentAyahIndex,
          elapsedSec,
          mode: recitationMode,
          timestamp: Date.now(),
        };
        try {
          localStorage.setItem('alzahabi_quran_rec_draft', JSON.stringify(draft));
        } catch {
          // ignore
        }
      }, 5000);
      return () => window.clearInterval(interval);
    }
  }, [
    recordingState,
    selectedSurahNumber,
    selectedSurahInfo.nameAr,
    currentAyahIndex,
    elapsedSec,
    recitationMode,
  ]);

  // Clean up audio & stream when unmounting
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (previewAudioElRef.current) {
        previewAudioElRef.current.pause();
      }
    };
  }, []);

  // Timer helper
  const startTimer = () => {
    if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
  };

  const pauseTimer = () => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  // Helper format 00:00
  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // ========================================================
  // 1. START RECORDING - OPENS MIC ONCE ONLY
  // ========================================================
  const startRecordingSession = async (resumeFromDraft?: DraftSession) => {
    try {
      if (resumeFromDraft) {
        setSelectedSurahNumber(resumeFromDraft.surahNumber);
        setCurrentAyahIndex(resumeFromDraft.currentAyahIndex);
        setElapsedSec(resumeFromDraft.elapsedSec);
        setRecitationMode(resumeFromDraft.mode);
        setSavedDraft(null);
      } else {
        setElapsedSec(0);
        setCurrentAyahIndex(0);
      }

      audioChunksRef.current = [];

      // Request microphone ONCE only
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      streamRef.current = stream;
      setMicActive(true);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : 'audio/webm';

      const recorder = new MediaRecorder(stream, {mimeType});

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      // 1-second timeslices so data chunks accumulate continuously
      recorder.start(1000);
      mediaRecorderRef.current = recorder;

      setRecordingState('recording');
      startTimer();
    } catch {
      alert('يرجى السماح بصلاحية الميكروفون لبدء تسجيل قراءتك.');
    }
  };

  // ========================================================
  // 2. PAUSE / RESUME - NEVER CLOSES MIC STREAM
  // ========================================================
  const togglePauseResume = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;

    if (recordingState === 'recording') {
      // Pause recorder only - stream stays alive
      rec.pause();
      pauseTimer();
      setRecordingState('paused');
    } else if (recordingState === 'paused') {
      // Resume recorder on SAME file
      rec.resume();
      startTimer();
      setRecordingState('recording');
    }
  };

  // ========================================================
  // 3. LISTEN TO CURRENT RECORDING SO FAR
  // ========================================================
  const handleListenSoFar = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.requestData();
      } catch {
        // ignore
      }
    }

    if (audioChunksRef.current.length === 0) {
      alert('لم يتم تسجيل أي صوت بعد.');
      return;
    }

    const currentBlob = new Blob(audioChunksRef.current, {
      type: rec?.mimeType || 'audio/webm',
    });
    const url = URL.createObjectURL(currentBlob);
    setPreviewAudioUrl(url);

    if (previewAudioElRef.current) {
      previewAudioElRef.current.pause();
      previewAudioElRef.current.src = url;
      previewAudioElRef.current
        .play()
        .then(() => setIsPlayingPreview(true))
        .catch(() => {});
    }
  };

  // ========================================================
  // 4. AUDIO ENHANCEMENT (Web Audio API without AI)
  // ========================================================
  const handleOpenAudioEnhancement = async () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.requestData();
      } catch {
        // ignore
      }
    }

    if (audioChunksRef.current.length === 0) {
      alert('سجل بضع ثوانٍ أولاً لمعاينة التعديل الصوتي.');
      return;
    }

    setEnhancerModalOpen(true);
    setIsProcessingEnhancement(true);

    try {
      const currentBlob = new Blob(audioChunksRef.current, {
        type: rec?.mimeType || 'audio/webm',
      });
      const result = await enhanceQuranVoice(currentBlob);
      setRawPreviewUrl(result.originalUrl);
      setEnhancedPreviewUrl(result.enhancedUrl);
    } catch {
      // fallback
    } finally {
      setIsProcessingEnhancement(false);
    }
  };

  // ========================================================
  // 5. FINISH SURAH - THE ONLY TIME MIC STREAM STOPS
  // ========================================================
  const handleFinishSurah = async () => {
    pauseTimer();
    const rec = mediaRecorderRef.current;

    if (rec && rec.state !== 'inactive') {
      try {
        rec.requestData();
        rec.stop();
      } catch {
        // ignore
      }
    }

    // Stop all microphone tracks once user clicks finished
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setMicActive(false);

    let finalRawBlob = new Blob(audioChunksRef.current, {
      type: rec?.mimeType || 'audio/webm',
    });

    let resultBlob = finalRawBlob;
    let finalUrl = URL.createObjectURL(finalRawBlob);

    // Apply Web Audio DSP enhancement if enabled
    if (applyEnhancement && finalRawBlob.size > 0) {
      try {
        const enhanced = await enhanceQuranVoice(finalRawBlob);
        resultBlob = enhanced.enhancedBlob;
        finalUrl = enhanced.enhancedUrl;
      } catch {
        // ignore
      }
    }

    setFinishedBlob(resultBlob);
    setFinishedAudioUrl(finalUrl);
    setRecordingState('finished');

    // Save into IndexedDB in section "مصحفي"
    const newRecord: MushafiRecord = {
      id: `${Date.now()}_surah_${selectedSurahNumber}`,
      createdAt: Date.now(),
      surahNumber: selectedSurahNumber,
      surahName: selectedSurahInfo.nameAr,
      recitationMode,
      totalAyahs: ayahsList.length,
      durationSec: elapsedSec,
      isEnhanced: applyEnhancement,
      audioBlob: resultBlob,
    };

    await saveMushafiRecord(newRecord);
    await refreshMushafi();

    // Clear auto-save draft
    localStorage.removeItem('alzahabi_quran_rec_draft');
    setSavedDraft(null);
  };

  const handleResetToNew = () => {
    if (
      (recordingState === 'recording' || recordingState === 'paused') &&
      !window.confirm('هل تريد إلغاء التسجيل الحالي والبدء من جديد؟')
    ) {
      return;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setMicActive(false);
    pauseTimer();
    setRecordingState('idle');
    setElapsedSec(0);
    setCurrentAyahIndex(0);
    audioChunksRef.current = [];
    setPreviewAudioUrl(null);
    setFinishedAudioUrl(null);
    setFinishedBlob(null);
    localStorage.removeItem('alzahabi_quran_rec_draft');
    setSavedDraft(null);
  };

  const handleDeleteMushafiItem = async (id: string) => {
    if (window.confirm('هل تريد حذف هذه التلاوة من مصحفك؟')) {
      await deleteMushafiRecord(id);
      await refreshMushafi();
    }
  };

  const currentAyah = ayahsList[currentAyahIndex] || ayahsList[0];

  return (
    <div
      dir="rtl"
      className="mx-auto max-w-2xl space-y-4 rounded-3xl bg-[#FAF7EE] p-4 text-[#2C2311] shadow-2xl border-2 border-[#D4AF37]/50 font-['Amiri',serif]"
    >
      {/* Hidden audio element for previews */}
      <audio
        ref={previewAudioElRef}
        onEnded={() => setIsPlayingPreview(false)}
        className="hidden"
      />

      {/* Top Header */}
      <div className="flex items-center justify-between border-b-2 border-[#D4AF37]/30 pb-3">
        <div>
          <h2 className="text-2xl font-black text-[#8A6710]">
            سجل القران بصوتي
          </h2>
          <p className="text-xs font-bold text-stone-600 font-sans">
            قراءة مباركة بصوتك مع معالجة الصدى وحفظ كامل في مصحفي
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 rounded-2xl border border-[#D4AF37]/40 bg-white p-1 shadow-sm font-sans">
          <button
            type="button"
            onClick={() => setActiveTab('record')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition-all ${
              activeTab === 'record'
                ? 'bg-[#C9A227] text-black shadow'
                : 'text-stone-700 hover:bg-amber-50'
            }`}
          >
            <Mic className="h-4 w-4" />
            <span>تسجيل</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mushafi')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition-all ${
              activeTab === 'mushafi'
                ? 'bg-[#C9A227] text-black shadow'
                : 'text-stone-700 hover:bg-amber-50'
            }`}
          >
            <FolderHeart className="h-4 w-4" />
            <span>مصحفي ({mushafiList.length})</span>
          </button>
        </div>
      </div>

      {/* Draft Resume Notice */}
      {savedDraft && recordingState === 'idle' && (
        <div className="rounded-2xl border-2 border-[#C9A227] bg-[#FFFDF5] p-3.5 shadow-md">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-[#9A7415] mt-0.5" />
            <div className="space-y-2">
              <p className="text-sm font-black text-slate-900 font-sans">
                كنت بتسجل {savedDraft.surahName} - وقفت عند{' '}
                {formatTimer(savedDraft.elapsedSec)} - المايك مقفول
              </p>
              <div className="flex flex-wrap items-center gap-2 font-sans">
                <button
                  type="button"
                  onClick={() => startRecordingSession(savedDraft)}
                  className="rounded-xl bg-gradient-to-l from-[#C9A227] to-[#E5C158] px-4 py-1.5 text-xs font-black text-black shadow active:scale-95"
                >
                  دوس كمل عشان نفتح المايك مرة واحدة وتكمل من مكان ما وقفت
                </button>
                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem('alzahabi_quran_rec_draft');
                    setSavedDraft(null);
                  }}
                  className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-bold text-stone-600 hover:bg-white"
                >
                  ابدأ من جديد
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 1: RECORDING FLOW
      ======================================================== */}
      {activeTab === 'record' && (
        <div className="space-y-4">
          {/* STEP 1: SETUP SCREEN (When Idle) */}
          {recordingState === 'idle' && (
            <div className="space-y-4 rounded-2xl border-2 border-[#D4AF37]/30 bg-white p-4 shadow-sm">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* 1. Surah Select */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 font-sans mb-1">
                    اختر السورة الكريمة:
                  </label>
                  <select
                    value={selectedSurahNumber}
                    onChange={(e) => setSelectedSurahNumber(Number(e.target.value))}
                    className="w-full rounded-xl border-2 border-[#D4AF37]/50 bg-[#FFFDF9] p-2.5 text-base font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                  >
                    {ALL_114_SURAHS.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. سورة {s.nameAr} ({s.ayahsCount} آية)
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Recitation Mode */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 font-sans mb-1">
                    طريقة القراءة والتسجيل:
                  </label>
                  <div className="grid grid-cols-2 gap-2 font-sans">
                    <button
                      type="button"
                      onClick={() => setRecitationMode('ayah')}
                      className={`min-h-[42px] rounded-xl border-2 text-xs font-black transition-all ${
                        recitationMode === 'ayah'
                          ? 'border-[#C9A227] bg-[#C9A227] text-black shadow'
                          : 'border-[#D4AF37]/40 bg-[#FFFDF9] text-stone-800'
                      }`}
                    >
                      آية آية (عرض مرتب)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecitationMode('surah')}
                      className={`min-h-[42px] rounded-xl border-2 text-xs font-black transition-all ${
                        recitationMode === 'surah'
                          ? 'border-[#C9A227] bg-[#C9A227] text-black shadow'
                          : 'border-[#D4AF37]/40 bg-[#FFFDF9] text-stone-800'
                      }`}
                    >
                      سورة كاملة (متصلة)
                    </button>
                  </div>
                </div>
              </div>

              {/* Start Big Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => startRecordingSession()}
                  className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-600 via-[#1FA47A] to-emerald-600 text-lg font-black text-white shadow-lg shadow-emerald-700/30 active:scale-95 transition-all font-sans"
                >
                  <Mic className="h-6 w-6" />
                  <span>ابدأ التسجيل (فتح المايك مرة واحدة)</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: ACTIVE / PAUSED RECORDING VIEW */}
          {(recordingState === 'recording' || recordingState === 'paused') && (
            <div className="space-y-4">
              {/* TOP BAR: Timer & Status & Ayah Nav */}
              <div className="flex items-center justify-between rounded-2xl border-2 border-[#D4AF37]/40 bg-[#FFFDF9] px-4 py-2.5 shadow-sm font-sans">
                {/* Timer & Status */}
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-4 w-4 items-center justify-center rounded-full ${
                      recordingState === 'recording'
                        ? 'bg-rose-500 animate-ping'
                        : 'bg-amber-500'
                    }`}
                  />
                  <div>
                    <span className="text-xl font-black font-mono text-stone-900">
                      {formatTimer(elapsedSec)}
                    </span>
                    <span className="mr-2 text-xs font-bold text-stone-600">
                      {recordingState === 'recording'
                        ? 'جاري التسجيل...'
                        : 'موقوف مؤقتًا'}
                    </span>
                  </div>
                </div>

                {/* Mic Status Indicator */}
                <div className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
                  <Mic className="h-3.5 w-3.5 animate-bounce" />
                  <span>المايك مفتوح</span>
                </div>

                {/* Surah & Ayah Indicator */}
                <div className="text-left font-['Amiri',serif]">
                  <p className="text-sm font-black text-[#8A6710]">
                    سورة {selectedSurahInfo.nameAr}
                  </p>
                  <p className="text-xs font-bold text-stone-600 font-sans">
                    الآية {currentAyahIndex + 1} من {ayahsList.length}
                  </p>
                </div>
              </div>

              {/* CENTER: AYAH READING BOX */}
              <div className="rounded-3xl border-2 border-[#D4AF37] bg-white p-6 shadow-md text-center">
                {loadingAyahs ? (
                  <div className="flex flex-col items-center justify-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin text-[#C9A227]" />
                    <p className="mt-2 text-xs font-bold text-stone-600 font-sans">
                      جارٍ تحميل الآيات الكريمة...
                    </p>
                  </div>
                ) : (
                  <div>
                    {/* Bismillah Header (except Tawbah or first ayah already has it) */}
                    {selectedSurahNumber !== 9 &&
                      currentAyahIndex === 0 &&
                      !currentAyah?.text?.includes('بِسْمِ ٱللَّهِ') && (
                        <p className="mb-4 text-xl font-bold text-stone-700">
                          بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                        </p>
                      )}

                    {/* Mode A: Ayah-by-Ayah display */}
                    {recitationMode === 'ayah' ? (
                      <div className="space-y-4">
                        <p className="text-2xl md:text-3xl font-black leading-loose text-stone-950">
                          {currentAyah?.text}
                          <span className="mx-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37] text-xs font-black text-[#9A7415] bg-amber-50">
                            {currentAyah?.n}
                          </span>
                        </p>

                        {/* Navigation for Ayahs (Mic stays open!) */}
                        <div className="flex items-center justify-between pt-2 border-t border-amber-100 font-sans">
                          <button
                            type="button"
                            disabled={currentAyahIndex === 0}
                            onClick={() => setCurrentAyahIndex((i) => Math.max(0, i - 1))}
                            className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-bold text-stone-700 disabled:opacity-30"
                          >
                            <ChevronRight className="h-4 w-4" />
                            <span>الآية السابقة</span>
                          </button>

                          <span className="text-xs font-bold text-stone-500">
                            {currentAyahIndex + 1} / {ayahsList.length}
                          </span>

                          <button
                            type="button"
                            disabled={currentAyahIndex >= ayahsList.length - 1}
                            onClick={() =>
                              setCurrentAyahIndex((i) =>
                                Math.min(ayahsList.length - 1, i + 1),
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 border border-amber-300 px-3 py-1.5 text-xs font-black text-amber-900 disabled:opacity-30"
                          >
                            <span>الآية التالية</span>
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Mode B: Full Surah continuous reading */
                      <div className="max-h-80 overflow-y-auto px-2 space-y-2 text-justify">
                        <p className="text-xl md:text-2xl font-bold leading-loose text-stone-950">
                          {ayahsList.map((a, idx) => (
                            <span
                              key={a.n}
                              onClick={() => setCurrentAyahIndex(idx)}
                              className={`cursor-pointer rounded px-1 transition-colors ${
                                currentAyahIndex === idx
                                  ? 'bg-[#C9A227]/30 text-stone-950 font-black ring-1 ring-[#C9A227]'
                                  : 'hover:bg-amber-50'
                              }`}
                            >
                              {a.text}
                              <span className="mx-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#D4AF37] text-[10px] font-bold text-[#9A7415]">
                                {a.n}
                              </span>
                            </span>
                          ))}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* INLINE AUDIO PREVIEW BAR (When listening so far) */}
              {previewAudioUrl && (
                <div className="flex items-center justify-between rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 py-2 font-sans shadow-sm">
                  <div className="flex items-center gap-2 text-emerald-900 text-xs font-black">
                    <Volume2 className="h-4 w-4 animate-pulse" />
                    <span>تستمع الآن لما سجلته حتى الآن (المايك لا يزال مفتوحًا)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (previewAudioElRef.current) previewAudioElRef.current.pause();
                      setPreviewAudioUrl(null);
                      setIsPlayingPreview(false);
                    }}
                    className="text-stone-500 hover:text-stone-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* ========================================================
                  BOTTOM BAR: 5 FIXED BUTTONS ALWAYS AVAILABLE
              ======================================================== */}
              <div className="rounded-3xl border-2 border-[#D4AF37] bg-[#FFFDF7] p-3 shadow-lg space-y-2 font-sans">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {/* Button a: ايقاف مؤقت / كمل */}
                  <button
                    type="button"
                    onClick={togglePauseResume}
                    className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-2 text-xs font-black shadow transition-all active:scale-95 ${
                      recordingState === 'recording'
                        ? 'bg-amber-500 text-white hover:bg-amber-600'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 animate-pulse'
                    }`}
                  >
                    {recordingState === 'recording' ? (
                      <>
                        <Pause className="h-4 w-4" />
                        <span>⏸️ ايقاف مؤقت</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        <span>▶️ كمل التسجيل</span>
                      </>
                    )}
                  </button>

                  {/* Button b: اسمع اللي سجلته لحد دلوقتي */}
                  <button
                    type="button"
                    onClick={handleListenSoFar}
                    className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border-2 border-[#C9A227] bg-white px-2 text-xs font-black text-stone-900 shadow hover:bg-amber-50 active:scale-95 transition-all"
                  >
                    <Volume2 className="h-4 w-4 text-[#9A7415]" />
                    <span>▶️ اسمع اللي سجلته</span>
                  </button>

                  {/* Button c: تعديل صوتي */}
                  <button
                    type="button"
                    onClick={handleOpenAudioEnhancement}
                    className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border-2 border-[#C9A227] bg-gradient-to-l from-amber-100 to-amber-50 px-2 text-xs font-black text-[#8A6710] shadow hover:bg-amber-100 active:scale-95 transition-all"
                  >
                    <Sparkles className="h-4 w-4 text-[#9A7415]" />
                    <span>✨ تعديل صوتي</span>
                  </button>

                  {/* Reset/Cancel */}
                  <button
                    type="button"
                    onClick={handleResetToNew}
                    className="flex min-h-[48px] items-center justify-center gap-1 rounded-2xl border border-stone-300 bg-white px-2 text-xs font-bold text-stone-600 hover:bg-stone-100 active:scale-95"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>إلغاء وبدء جديد</span>
                  </button>
                </div>

                {/* Button d: ✅ خلصت السورة (Stops mic & saves to مصحفي) */}
                <button
                  type="button"
                  onClick={handleFinishSurah}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-600 via-[#1FA47A] to-emerald-600 text-base font-black text-white shadow-lg shadow-emerald-700/30 active:scale-95 transition-all"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  <span>✅ خلصت السورة (حفظ في مصحفي وقفل المايك)</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: FINISHED SCREEN */}
          {recordingState === 'finished' && (
            <div className="space-y-4 rounded-3xl border-2 border-[#D4AF37] bg-white p-6 shadow-xl text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <Award className="h-9 w-9" />
              </div>

              <div>
                <h3 className="text-2xl font-black text-[#8A6710]">
                  مبارك! تم تسجيل سورة {selectedSurahInfo.nameAr} كاملة بصوتك
                </h3>
                <p className="mt-1 text-sm font-bold text-stone-600 font-sans">
                  تم حفظ التسجيل بنجاح في قسم «مصحفي» على جهازك
                </p>
              </div>

              {/* Playback Box */}
              {finishedAudioUrl && (
                <div className="rounded-2xl border-2 border-[#D4AF37]/40 bg-[#FFFDF8] p-4 shadow-sm font-sans space-y-3">
                  <div className="flex items-center justify-center gap-2 text-xs font-black text-[#8A6710]">
                    <Music className="h-4 w-4" />
                    <span>استمع إلى تلاوتك بصوتك:</span>
                  </div>
                  <audio
                    controls
                    src={finishedAudioUrl}
                    className="w-full rounded-xl"
                  />
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <a
                      href={finishedAudioUrl}
                      download={`surah_${selectedSurahInfo.nameAr}_${Date.now()}.wav`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A227] px-4 py-2 text-xs font-black text-black shadow active:scale-95"
                    >
                      <Download className="h-4 w-4" />
                      <span>تحميل التسجيل الصوتي</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveTab('mushafi')}
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#C9A227] bg-white px-4 py-2 text-xs font-black text-stone-900 shadow active:scale-95"
                    >
                      <FolderHeart className="h-4 w-4 text-[#9A7415]" />
                      <span>عرض في مصحفي</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Record another button */}
              <div className="pt-2 font-sans">
                <button
                  type="button"
                  onClick={handleResetToNew}
                  className="rounded-2xl border-2 border-stone-300 bg-stone-50 px-6 py-2.5 text-sm font-black text-stone-800 hover:bg-white"
                >
                  تسجيل سورة أخرى
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          TAB 2: "مصحفي" (MY AUDIO MUS'HAF)
      ======================================================== */}
      {activeTab === 'mushafi' && (
        <div className="space-y-3">
          <div className="rounded-2xl border-2 border-[#D4AF37]/40 bg-white p-3.5 shadow-sm font-sans flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderHeart className="h-5 w-5 text-[#9A7415]" />
              <div>
                <h3 className="text-sm font-black text-stone-900">
                  قسم «مصحفي» - تلاواتك المسجلة بصوتك
                </h3>
                <p className="text-[11px] text-stone-500">
                  محفوظة محليًا على هاتفك وجهازك وتعمل بدون إنترنت
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('record')}
              className="rounded-xl bg-[#C9A227] px-3 py-1.5 text-xs font-black text-black shadow active:scale-95"
            >
              + تسجيل سورة
            </button>
          </div>

          {mushafiList.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#D4AF37]/50 bg-white p-8 text-center font-sans space-y-2">
              <MicOff className="mx-auto h-8 w-8 text-stone-400" />
              <p className="text-sm font-bold text-stone-700">
                لا توجد سور مسجلة بعد في مصحفك
              </p>
              <p className="text-xs text-stone-500">
                ابدأ بتسجيل سورة الفاتحة أو أي سورة كريمة بصوتك الآن
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('record')}
                className="mt-2 rounded-xl bg-[#C9A227] px-4 py-2 text-xs font-black text-black shadow"
              >
                ابدأ أول تسجيل
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {mushafiList.map((item) => {
                const itemAudioUrl = item.audioBlob
                  ? URL.createObjectURL(item.audioBlob)
                  : '';
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border-2 border-[#D4AF37]/40 bg-white p-4 shadow-sm space-y-2 font-sans"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-sm font-black text-[#9A7415]">
                          {item.surahNumber}
                        </span>
                        <div>
                          <p className="text-base font-black text-stone-900 font-['Amiri',serif]">
                            سورة {item.surahName}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {new Date(item.createdAt).toLocaleDateString('ar-EG', {
                              weekday: 'short',
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            · {formatTimer(item.durationSec)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.isEnhanced && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-[#8A6710]">
                            صدى مسجد ✨
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteMushafiItem(item.id)}
                          aria-label="حذف التلاوة"
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Audio Player */}
                    {itemAudioUrl && (
                      <div className="pt-1">
                        <audio
                          controls
                          src={itemAudioUrl}
                          className="w-full h-9 rounded-lg"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          MODAL: AUDIO ENHANCEMENT (Before / After Comparison)
      ======================================================== */}
      {enhancerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm font-sans">
          <div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-5 shadow-2xl border-2 border-[#D4AF37]">
            <div className="flex items-center justify-between border-b border-amber-200 pb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#9A7415]" />
                <h3 className="text-base font-black text-stone-900">
                  معالجة نقاء الصوت وصدى المسجد
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEnhancerModalOpen(false)}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-stone-600">
              معالجة نقية عبر Web Audio API تزيل الوشوشة والهواء، وتوضح نبرة
              صوتك الحقيقية مع إضافة صدى مسجد خفيف ومهيب (بدون أي ذكاء اصطناعي أو
              تغيير لصوت شيخ آخر).
            </p>

            {isProcessingEnhancement ? (
              <div className="flex flex-col items-center justify-center py-6">
                <Loader2 className="h-8 w-8 animate-spin text-[#C9A227]" />
                <p className="mt-2 text-xs font-bold text-stone-600">
                  جارٍ معالجة الصوت بالخلفية...
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* 1. Play Raw */}
                <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-800">
                      الصوت الأصلي (المباشر من المايك)
                    </span>
                    {rawPreviewUrl && (
                      <audio controls src={rawPreviewUrl} className="h-8" />
                    )}
                  </div>
                </div>

                {/* 2. Play Enhanced */}
                <div className="rounded-2xl border-2 border-[#C9A227] bg-[#FFFDF5] p-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#8A6710]">
                      الصوت بعد التعديل (صدى مسجد ونقاء)
                    </span>
                    {enhancedPreviewUrl && (
                      <audio controls src={enhancedPreviewUrl} className="h-8" />
                    )}
                  </div>
                </div>

                {/* Decision Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setApplyEnhancement(true);
                      setEnhancerModalOpen(false);
                    }}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-emerald-600 to-[#1FA47A] px-2 text-xs font-black text-white shadow active:scale-95"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>اعتمد التعديل وكمل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setApplyEnhancement(false);
                      setEnhancerModalOpen(false);
                    }}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-stone-300 bg-white px-2 text-xs font-bold text-stone-700 hover:bg-stone-50 active:scale-95"
                  >
                    <span>ارجع للاصلي وكمل</span>
                  </button>
                </div>

                <p className="text-[11px] text-center font-bold text-emerald-700">
                  المايك لا يزال مفتوحًا وجاهز للمتابعة فورًا
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
