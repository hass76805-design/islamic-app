import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import imamQiyamImg from '../assets/images/imam_qiyam_standing_1795907618903.jpg';
import imamRukuImg from '../assets/images/imam_ruku_bow_1795907618531.jpg';
import imamSujoodImg from '../assets/images/imam_sujood_rug_1795907620123.jpg';
import imamTashahhudImg from '../assets/images/imam_tashahhud_sit_1795907620279.jpg';
import imamMinbarImg from '../assets/images/imam_minbar_khutbah_1795907621205.jpg';
import {
  getAyahAudioUrl,
  getSurahAudioUrl,
} from '../data/reciters';
import {QURAN_SURAHS_META} from '../data/quran';
import {AppSettings, CompactSurah, ReciterId} from '../types';
import {registerExclusiveAudio} from '../utils/audioFocus';
import {useHardwareBack} from '../utils/backNavigation';
import {loadOfflineJson, resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';
import {resolveSheikhHumanVoiceUrl} from '../utils/rafiqiVoice';

interface ElectronicRugViewProps {
  settings: AppSettings;
  onUpdateSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  onBack: () => void;
}

type PrayerType =
  | 'fajr'
  | 'dhuhr'
  | 'asr'
  | 'maghrib'
  | 'isha'
  | 'sunrise'
  | 'qiyam'
  | 'jumuah'
  | 'meyyit';

type PrayerStage =
  | 'select_prayer'
  | 'select_duration'
  | 'jumuah_setup'
  | 'praying'
  | 'post_prayer_adhkar';

type PrayerPosture =
  | 'standing'
  | 'takbeer'
  | 'ruku'
  | 'i_tidal'
  | 'sujood_1'
  | 'jalsa'
  | 'sujood_2'
  | 'tashahhud'
  | 'tasleem_right'
  | 'tasleem_left'
  | 'khutbah'
  | 'khutbah_sit';

type DurationPreset = 5 | 10 | 20;

interface UnifiedSheikhProfile {
  reciterId: ReciterId;
  nameAr: string;
  titleAr: string;
  adhanVoiceId: string;
  khateebQuery: string;
}

// الشيخ ناصر القطامي مخصص حصرياً للإقامة الثابتة ولا يظهر في قائمة أئمة الصلاة
const FIXED_QATAMI_IQAMAH_URL =
  'https://archive.org/download/azan-iqamah/%D8%A7%D9%82%D8%A7%D9%85%D8%A9.mp3';
const FIXED_QATAMI_IQAMAH_FALLBACK = '/audio/iqamah-makkah.mp3';
const FULL_IQAMAH_TEXT_AR =
  'اللَّهُ أَكْبَرُ اللَّهُ أَكْبَرُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ، أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ، حَيَّ عَلَى الصَّلَاةِ، حَيَّ عَلَى الْفَلَاحِ، قَدْ قَامَتِ الصَّلَاةُ قَدْ قَامَتِ الصَّلَاةُ، اللَّهُ أَكْبَرُ اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ';

const UNIFIED_SHEIKHS: UnifiedSheikhProfile[] = [
  {
    reciterId: 'sudais',
    nameAr: 'الشيخ عبد الرحمن السديس',
    titleAr: 'إمام الحرم المكي',
    adhanVoiceId: 'adhan-sudais',
    khateebQuery: 'السديس',
  },
  {
    reciterId: 'alafasy',
    nameAr: 'الشيخ مشاري راشد العفاسي',
    titleAr: 'دولة الكويت',
    adhanVoiceId: 'adhan-alafasy',
    khateebQuery: 'السديس',
  },
  {
    reciterId: 'muaiqly',
    nameAr: 'الشيخ ماهر المعيقلي',
    titleAr: 'إمام الحرم المكي',
    adhanVoiceId: 'adhan-muaiqly',
    khateebQuery: 'المعيقلي',
  },
  {
    reciterId: 'dosari',
    nameAr: 'الشيخ ياسر الدوسري',
    titleAr: 'إمام الحرم المكي',
    adhanVoiceId: 'adhan-dosari',
    khateebQuery: 'الدوسري',
  },
  {
    reciterId: 'shuraim',
    nameAr: 'الشيخ سعود الشريم',
    titleAr: 'إمام الحرم المكي',
    adhanVoiceId: 'adhan-shuraim',
    khateebQuery: 'الشريم',
  },
  {
    reciterId: 'hudhaify',
    nameAr: 'الشيخ علي الحذيفي',
    titleAr: 'إمام المسجد النبوي',
    adhanVoiceId: 'adhan-ayyub',
    khateebQuery: 'الحذيفي',
  },
  {
    reciterId: 'abdulbasit',
    nameAr: 'الشيخ عبد الباسط عبد الصمد',
    titleAr: 'مصر',
    adhanVoiceId: 'adhan-abdulbasit',
    khateebQuery: 'السديس',
  },
  {
    reciterId: 'minshawi',
    nameAr: 'الشيخ محمد صديق المنشاوي',
    titleAr: 'مصر',
    adhanVoiceId: 'adhan-minshawi',
    khateebQuery: 'السديس',
  },
  {
    reciterId: 'husary',
    nameAr: 'الشيخ محمود خليل الحصري',
    titleAr: 'شيخ المقارئ المصرية',
    adhanVoiceId: 'adhan-husary',
    khateebQuery: 'السديس',
  },
  {
    reciterId: 'ghamdi',
    nameAr: 'الشيخ سعد الغامدي',
    titleAr: 'السعودية',
    adhanVoiceId: 'adhan-ghamdi',
    khateebQuery: 'الغامدي',
  },
];

const JUMUAH_KHATEEB_PRESETS: Array<{id: string; nameAr: string; query: string}> = [
  {id: 'sudais', nameAr: 'الشيخ عبد الرحمن السديس', query: 'السديس'},
  {id: 'muaiqly', nameAr: 'الشيخ ماهر المعيقلي', query: 'المعيقلي'},
  {id: 'dosari', nameAr: 'الشيخ ياسر الدوسري', query: 'الدوسري'},
  {id: 'shuraim', nameAr: 'الشيخ سعود الشريم', query: 'الشريم'},
  {id: 'hudhaify', nameAr: 'الشيخ علي الحذيفي', query: 'الحذيفي'},
  {id: 'hassan', nameAr: 'الشيخ محمد حسان', query: 'محمد حسان'},
];

interface PrayerStepItem {
  id: string;
  rakaat: number;
  posture: PrayerPosture;
  labelAr: string;
  actorAr: string;
  dhikrAr: string;
  spokenPhraseAr?: string;
  isJahr: boolean;
  durationMs: number;
  audioUrl?: string;
  fallbackAudioUrl?: string;
  audioStartSec?: number;
  audioEndSec?: number;
  quranSurahNumber?: number;
}

interface PrayerMetadata {
  nameAr: string;
  rakaat: number;
  jahrSummaryAr: string;
}

const PRAYER_META: Record<PrayerType, PrayerMetadata> = {
  fajr: {
    nameAr: 'الفجر',
    rakaat: 2,
    jahrSummaryAr: 'ركعتان جهرًا',
  },
  dhuhr: {
    nameAr: 'الظهر',
    rakaat: 4,
    jahrSummaryAr: '4 ركعات سرًا',
  },
  asr: {
    nameAr: 'العصر',
    rakaat: 4,
    jahrSummaryAr: '4 ركعات سرًا',
  },
  maghrib: {
    nameAr: 'المغرب',
    rakaat: 3,
    jahrSummaryAr: 'ركعتان جهرًا · الثالثة سرًا',
  },
  isha: {
    nameAr: 'العشاء',
    rakaat: 4,
    jahrSummaryAr: 'ركعتان جهرًا · الثالثة والرابعة سرًا',
  },
  sunrise: {
    nameAr: 'الشروق',
    rakaat: 2,
    jahrSummaryAr: 'ركعتان نافلة',
  },
  qiyam: {
    nameAr: 'قيام الليل',
    rakaat: 2,
    jahrSummaryAr: 'ركعتان جهرًا خاشعًا',
  },
  jumuah: {
    nameAr: 'الجمعة',
    rakaat: 2,
    jahrSummaryAr: 'خطبتان · إقامة القطامي · ركعتان جهرًا',
  },
  meyyit: {
    nameAr: 'صلاة الميت',
    rakaat: 1,
    jahrSummaryAr: '4 تكبيرات وقوفًا بدون ركوع أو سجود',
  },
};

const FATIHA_AYAHS_AR = [
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
  'الرَّحْمَٰنِ الرَّحِيمِ',
  'مَالِكِ يَوْمِ الدِّينِ',
  'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
  'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ',
  'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْمْ وَلَا الضَّالِّينَ',
];

const BUILTIN_SURAH_AYAHS: Record<number, string[]> = {
  112: [
    'قُلْ هُوَ اللَّهُ أَحَدٌ',
    'اللَّهُ الصَّمَدُ',
    'لَمْ يَلِدْ وَلَمْ يُولَدْ',
    'وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ',
  ],
  108: [
    'إِنَّا أَعْطَيْنَاكَ الْكَوثَرَ',
    'فَصَلِّ لِرَبِّكَ وَانْحَرْ',
    'إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ',
  ],
};

const ISTIFTAH_DUA_AR =
  'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، وَتَبَارَكَ اسْمُكَ، وَتَعَالَى جَدُّكَ، وَلَا إِلَهَ غَيْرُكَ';

const TASHAHHUD_MID_AR =
  'التَّحِيَّاتُ لِلَّهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ، السَّلَامُ عَلَيْكَ أَيُّهَا النَّبِيُّ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ، السَّلَامُ عَلَيْنَا وَعَلَى عِبَادِ اللَّهِ الصَّالِحِينَ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ.';

const TASHAHHUD_FULL_AR =
  'التَّحِيَّاتُ لِلَّهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ، السَّلَامُ عَلَيْكَ أَيُّهَا النَّبِيُّ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ، السَّلَامُ عَلَيْنَا وَعَلَى عِبَادِ اللَّهِ الصَّالِحِينَ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ. اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ.';

const PRAYER_DHIKR_PHRASES = [
  'اللَّهُ أَكْبَرُ',
  ISTIFTAH_DUA_AR,
  'سُبْحَانَ رَبِّيَ الْعَظِيمِ، سُبْحَانَ رَبِّيَ الْعَظِيمِ، سُبْحَانَ رَبِّيَ الْعَظِيمِ',
  'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ، رَبَّنَا وَلَكَ الْحَمْدُ',
  'سُبْحَانَ رَبِّيَ الْأَعْلَى، سُبْحَانَ رَبِّيَ الْأَعْلَى، سُبْحَانَ رَبِّيَ الْأَعْلَى',
  'رَبِّ اغْفِرْ لِي، رَبِّ اغْفِرْ لِي',
  TASHAHHUD_MID_AR,
  TASHAHHUD_FULL_AR,
  'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
];

interface PostPrayerDuaCard {
  id: string;
  titleAr: string;
  countBadgeAr: string;
  textAr: string;
  kind: 'tts' | 'ayat_kursi' | 'ikhlas';
}

const POST_PRAYER_DUA_CARDS: PostPrayerDuaCard[] = [
  {
    id: 'istighfar',
    titleAr: 'الاستغفار بعد السلام',
    countBadgeAr: '3 مرات',
    textAr: 'أَسْتَغْفِرُ اللَّهَ، أَسْتَغْفِرُ اللَّهَ، أَسْتَغْفِرُ اللَّهَ',
    kind: 'tts',
  },
  {
    id: 'salam',
    titleAr: 'اللهم أنت السلام',
    countBadgeAr: 'مرة واحدة',
    textAr:
      'اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
    kind: 'tts',
  },
  {
    id: 'tahlil',
    titleAr: 'التهليل والتوحيد',
    countBadgeAr: 'مرة واحدة',
    textAr:
      'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ وَلَا مُعْطِيَ لِمَا مَنَعْتَ وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ',
    kind: 'tts',
  },
  {
    id: 'kursi',
    titleAr: 'آية الكرسي',
    countBadgeAr: 'سورة البقرة 255',
    textAr:
      'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ',
    kind: 'ayat_kursi',
  },
  {
    id: 'tasbih33',
    titleAr: 'التسبيح والتحميد والتكبير',
    countBadgeAr: '33 مرة لكل منها',
    textAr:
      'سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَاللَّهُ أَكْبَرُ، ثَلَاثًا وَثَلَاثِينَ مَرَّةً، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    kind: 'tts',
  },
  {
    id: 'ikhlas',
    titleAr: 'سورة الإخلاص',
    countBadgeAr: 'تلاوة الشيخ',
    textAr:
      'قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ',
    kind: 'ikhlas',
  },
];

interface KhutbahSearchResponse {
  ok?: boolean;
  title?: string;
  part1Url?: string;
  part2Url?: string | null;
  durationSec?: number;
}

async function fetchFullJumuahKhutbah(khateebQuery: string): Promise<{
  title: string;
  part1Url: string;
  part2Url: string | null;
  durationSec: number;
}> {
  try {
    const res = await fetch(
      `/api/khutbah-search?q=${encodeURIComponent(khateebQuery)}`,
      {signal: AbortSignal.timeout(10000)},
    );
    if (res.ok) {
      const data = (await res.json()) as KhutbahSearchResponse;
      if (data.ok && data.part1Url) {
        return {
          title: data.title || `خطبة الجمعة — ${khateebQuery}`,
          part1Url: data.part1Url,
          part2Url: data.part2Url || null,
          durationSec: data.durationSec || 900,
        };
      }
    }
  } catch {
    // Fallback to verified Haram Khutbah MP3
  }
  return {
    title: 'خطبة الجمعة من المسجد الحرام — الشيخ عبد الرحمن السديس',
    part1Url:
      'https://archive.org/download/3-1445/%D8%A7%D9%86%20%D8%AA%D9%86%D8%B5%D8%B1%D9%88%D8%A7%20%D8%A7%D9%84%D9%84%D9%87%20%D9%8A%D9%86%D8%B5%D8%B1%D9%83%D9%85%20%D8%AE%D8%B7%D8%A8%D8%A9%20%D8%A7%D9%84%D8%AC%D9%85%D8%B9%D8%A9%203%20%D8%AC%D9%85%D8%A7%D8%AF%D9%89%20%D8%A7%D9%84%D8%A3%D9%88%D9%84%D9%89%201445%D9%87%D9%80%20%D9%85%D9%86%20%D8%A7%D9%84%D8%AD%D8%B1%D9%85%20%D8%A7%D9%84%D9%85%D9%83%D9%8A%20%D9%84%D9%85%D8%B9%D8%A7%D9%84%D9%8A%20%D8%A7%D9%84%D8%B4%D9%8A%D8%AE%20%D8%A3%D8%AF%20%D8%B9%D8%A8%D8%AF%D8%A7%D9%84%D8%B1%D8%AD%D9%85%D9%86%20%D8%A7%D9%84%D8%B3%D8%AF%D9%8A%D8%B3%20%D8%AD%D9%81%D8%B8%D9%87%20%D8%A7%D9%84%D9%84%D9%87.mp3',
    part2Url: null,
    durationSec: 1397,
  };
}

function getSurahNameAr(surahNumber: number): string {
  return (
    QURAN_SURAHS_META.find((s) => s.n === surahNumber)?.name ||
    `سورة رقم ${surahNumber}`
  );
}

function getAutomaticSurahsForDuration(duration: DurationPreset): [number, number] {
  if (duration === 5) return [112, 108]; // سريعة: الإخلاص والكوثر
  if (duration === 10) return [87, 88]; // متوسطة: الأعلى والغاشية
  return [12, 2]; // طويلة خاشعة: يوسف والبقرة
}

function getPostureVisualKey(posture: PrayerPosture): 'qiyam' | 'ruku' | 'sujood' | 'tashahhud' | 'minbar' {
  switch (posture) {
    case 'ruku':
      return 'ruku';
    case 'sujood_1':
    case 'sujood_2':
      return 'sujood';
    case 'jalsa':
    case 'tashahhud':
    case 'tasleem_right':
    case 'tasleem_left':
    case 'khutbah_sit':
      return 'tashahhud';
    case 'khutbah':
      return 'minbar';
    default:
      return 'qiyam';
  }
}

export const ElectronicRugView: React.FC<ElectronicRugViewProps> = ({
  settings,
  onUpdateSettings,
  onBack,
}) => {
  const [stage, setStage] = useState<PrayerStage>('select_prayer');
  const [selectedPrayer, setSelectedPrayer] = useState<PrayerType>('fajr');
  const [durationMinutes, setDurationMinutes] = useState<DurationPreset>(5);
  const [khateebQuery, setKhateebQuery] = useState<string>('السديس');
  const [khutbahLoading, setKhutbahLoading] = useState<boolean>(false);
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);

  const [quranSurahsCache, setQuranSurahsCache] = useState<Record<number, string[]>>({});
  const [steps, setSteps] = useState<PrayerStepItem[]>([]);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [statusCaption, setStatusCaption] = useState<string>(
    'السلام عليكم، اختر شيخك ثم اختر الفرض لنبدأ الصلاة معاً.',
  );
  const [currentAyahProgress, setCurrentAyahProgress] = useState<{
    surahNumber: number;
    ayahNumber: number;
    totalAyahs: number;
  } | null>(null);

  // Post-prayer Adhkar per-card audio playback state
  const [playingDuaId, setPlayingDuaId] = useState<string | null>(null);
  const [loadingDuaId, setLoadingDuaId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const duaAudioRef = useRef<HTMLAudioElement | null>(null);
  const cancelledRef = useRef<boolean>(false);
  const pausedRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(false);

  pausedRef.current = isPaused;
  mutedRef.current = isMuted;

  // Pick unified prayer Sheikh (default to Al-Sudais if stored reciter was Qatami)
  const activeSheikh = useMemo(() => {
    return (
      UNIFIED_SHEIKHS.find((s) => s.reciterId === settings.preferredReciter) ||
      UNIFIED_SHEIKHS[0]
    );
  }, [settings.preferredReciter]);

  const handleSelectSheikh = (reciterId: ReciterId) => {
    const profile =
      UNIFIED_SHEIKHS.find((s) => s.reciterId === reciterId) || UNIFIED_SHEIKHS[0];
    onUpdateSettings((prev) => ({
      ...prev,
      preferredReciter: profile.reciterId,
      preferredAdhan: profile.adhanVoiceId,
      // الإقامة ثابتة دائماً بالشيخ ناصر القطامي
      preferredIqamah: 'iqamah-qatami',
    }));
    setKhateebQuery(profile.khateebQuery);
  };

  const stopAllAudio = useCallback(() => {
    cancelledRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.removeAttribute('src');
    }
    if (duaAudioRef.current) {
      duaAudioRef.current.pause();
      duaAudioRef.current.onended = null;
      duaAudioRef.current.onerror = null;
      duaAudioRef.current.removeAttribute('src');
    }
    setPlayingDuaId(null);
    setLoadingDuaId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  useHardwareBack(true, () => {
    if (stage !== 'select_prayer') {
      stopAllAudio();
      setStage('select_prayer');
    } else {
      stopAllAudio();
      onBack();
    }
  });

  const prewarmPrayerVoicePhrases = useCallback(
    (sheikh: UnifiedSheikhProfile) => {
      void Promise.all(
        PRAYER_DHIKR_PHRASES.map((phrase) =>
          resolveSheikhHumanVoiceUrl(phrase, sheikh.reciterId, sheikh.nameAr),
        ),
      );
    },
    [],
  );

  const loadSurahTexts = useCallback(
    async (surahNum: number): Promise<string[]> => {
      if (surahNum === 1) return FATIHA_AYAHS_AR;
      if (quranSurahsCache[surahNum]) return quranSurahsCache[surahNum];
      if (BUILTIN_SURAH_AYAHS[surahNum]) return BUILTIN_SURAH_AYAHS[surahNum];

      try {
        const localSurahs = await loadOfflineJson<CompactSurah[]>('/data/quran.json');
        const found = localSurahs?.find((s) => s.n === surahNum);
        if (found?.ayahs?.length) {
          const texts = found.ayahs.map((ay) => ay.t);
          setQuranSurahsCache((prev) => ({...prev, [surahNum]: texts}));
          return texts;
        }
      } catch {
        // Fallback to API
      }

      try {
        const res = await fetch(`https://api.alquran.cloud/v1/surah/${surahNum}`, {
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data?: {ayahs?: Array<{text?: string}>};
          };
          const texts = (json.data?.ayahs || [])
            .map((a) => a.text || '')
            .filter(Boolean);
          if (texts.length > 0) {
            setQuranSurahsCache((prev) => ({...prev, [surahNum]: texts}));
            return texts;
          }
        }
      } catch {
        // Fallback to placeholder lines
      }

      const meta = QURAN_SURAHS_META.find((s) => s.n === surahNum);
      const count = meta?.ayahsCount || 7;
      return Array.from({length: count}, (_, i) => `الآية ${i + 1} من ${meta?.name || 'السورة'}`);
    },
    [quranSurahsCache],
  );

  /**
   * Plays a full audio stream cleanly WITHOUT ever truncating early by fixed timeout.
   * Resolves only on natural end, optional `endAtSec` segment boundary, or genuine load stall.
   */
  const playFullAudio = useCallback(
    async (options: {
      primaryUrl: string;
      fallbackUrl?: string;
      volume: number;
      startSec?: number;
      endSec?: number;
      onTimeUpdate?: (currentTime: number, duration: number) => void;
    }): Promise<boolean> => {
      if (cancelledRef.current) return false;
      const playablePrimary = await resolveOfflinePlayableUrl(options.primaryUrl);
      if (cancelledRef.current) return false;

      const attempt = (url: string): Promise<boolean> =>
        new Promise((resolve) => {
          if (cancelledRef.current) {
            resolve(false);
            return;
          }
          if (!audioRef.current) {
            audioRef.current = new Audio();
            audioRef.current.preload = 'auto';
          }
          const el = audioRef.current;
          el.pause();
          el.onended = null;
          el.onerror = null;
          el.ontimeupdate = null;
          el.onloadedmetadata = null;
          registerExclusiveAudio(el);
          el.volume = mutedRef.current ? 0 : Math.min(1, Math.max(0.05, options.volume));
          el.src = url;
          el.load();

          let settled = false;
          let lastProgressTs = Date.now();
          let lastMediaTime = -1;

          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            window.clearInterval(stallWatch);
            el.onended = null;
            el.onerror = null;
            el.ontimeupdate = null;
            el.onloadedmetadata = null;
            resolve(ok);
          };

          // Safety stall check ONLY (25s with zero time advance while NOT paused) — never interrupts normal playback!
          const stallWatch = window.setInterval(() => {
            if (cancelledRef.current) {
              finish(false);
              return;
            }
            if (pausedRef.current) {
              lastProgressTs = Date.now();
              return;
            }
            if (el.currentTime !== lastMediaTime) {
              lastMediaTime = el.currentTime;
              lastProgressTs = Date.now();
            } else if (Date.now() - lastProgressTs > 25000) {
              finish(false);
            }
          }, 1500);

          el.onloadedmetadata = () => {
            if (options.startSec && options.startSec > 0 && options.startSec < el.duration) {
              el.currentTime = options.startSec;
            }
          };

          el.ontimeupdate = () => {
            lastProgressTs = Date.now();
            if (options.onTimeUpdate && el.duration > 0) {
              options.onTimeUpdate(el.currentTime, el.duration);
            }
            if (options.endSec && el.currentTime >= options.endSec) {
              el.pause();
              finish(true);
            }
          };

          el.onended = () => finish(true);
          el.onerror = () => finish(false);

          if (!pausedRef.current) {
            el.play().catch(() => {
              // If autoplay fails immediately before user gesture or network error
              finish(false);
            });
          }
        });

      const ok = await attempt(playablePrimary);
      if (!ok && options.fallbackUrl && !cancelledRef.current) {
        const playableFb = await resolveOfflinePlayableUrl(options.fallbackUrl);
        return attempt(playableFb);
      }
      return ok;
    },
    [],
  );

  const waitMsRespectingPause = useCallback(async (ms: number) => {
    let remaining = ms;
    while (remaining > 0) {
      if (cancelledRef.current) return;
      if (!pausedRef.current) {
        const slice = Math.min(200, remaining);
        await new Promise((r) => window.setTimeout(r, slice));
        remaining -= slice;
      } else {
        await new Promise((r) => window.setTimeout(r, 250));
      }
    }
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (isPaused) {
      el.pause();
    } else if (stage === 'praying' && el.src && el.paused && !el.ended) {
      el.play().catch(() => {});
    }
  }, [isPaused, stage]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const activeStep = steps[stepIndex];
    const targetVol = activeStep?.isJahr === false ? 0.28 : 1.0;
    el.volume = isMuted ? 0 : targetVol;
  }, [isMuted, stepIndex, steps]);

  const buildPrayerSteps = useCallback(
    (
      prayer: PrayerType,
      paceMinutes: DurationPreset,
      sheikh: UnifiedSheikhProfile,
      khutbahData?: {
        title: string;
        part1Url: string;
        part2Url: string | null;
        durationSec: number;
      },
      khateebLabel?: string,
    ): PrayerStepItem[] => {
      const paceScale = paceMinutes === 5 ? 0.9 : paceMinutes === 10 ? 1.15 : 1.45;
      const moveMs = Math.round(3200 * paceScale);
      const sujoodMs = Math.round(4000 * paceScale);
      const meta = PRAYER_META[prayer];
      const list: PrayerStepItem[] = [];

      const [surahR1, surahR2] = getAutomaticSurahsForDuration(paceMinutes);

      const addRakaat = (
        rakaatNum: number,
        totalRakaat: number,
        isJahr: boolean,
        surahForRakaat: number,
      ) => {
        // 1. Takbeer
        list.push({
          id: `r${rakaatNum}-takbeer`,
          rakaat: rakaatNum,
          posture: rakaatNum === 1 ? 'takbeer' : 'standing',
          labelAr: rakaatNum === 1 ? 'تكبيرة الإحرام' : `القيام للركعة ${rakaatNum}`,
          actorAr: sheikh.nameAr,
          dhikrAr: 'اللَّهُ أَكْبَرُ',
          spokenPhraseAr: 'اللَّهُ أَكْبَرُ',
          isJahr,
          durationMs: 2200,
        });

        // 1b. Dua Al-Istiftah (Rakaat 1 only)
        if (rakaatNum === 1) {
          list.push({
            id: 'r1-istiftah',
            rakaat: 1,
            posture: 'standing',
            labelAr: 'دعاء الاستفتاح',
            actorAr: sheikh.nameAr,
            dhikrAr: ISTIFTAH_DUA_AR,
            spokenPhraseAr: ISTIFTAH_DUA_AR,
            isJahr: false, // يُقال هادئًا سرًا قبل الفاتحة
            durationMs: 4200,
          });
        }

        // 2. Al-Fatiha (complete continuous recitation in Jahr, silent visual display in Sirr)
        list.push({
          id: `r${rakaatNum}-fatiha`,
          rakaat: rakaatNum,
          posture: 'standing',
          labelAr: `سورة الفاتحة (${isJahr ? 'جهرًا' : 'قراءة سرية'})`,
          actorAr: sheikh.nameAr,
          dhikrAr: `سورة الفاتحة كاملة`,
          isJahr,
          durationMs: 2000,
          quranSurahNumber: 1,
        });

        // 3. Surah in Rakaat 1 & 2 (complete continuous recitation in Jahr, silent visual display in Sirr)
        if (rakaatNum <= 2) {
          list.push({
            id: `r${rakaatNum}-surah`,
            rakaat: rakaatNum,
            posture: 'standing',
            labelAr: `${getSurahNameAr(surahForRakaat)} (${isJahr ? 'جهرًا' : 'قراءة سرية'})`,
            actorAr: sheikh.nameAr,
            dhikrAr: `${getSurahNameAr(surahForRakaat)} كاملة`,
            isJahr,
            durationMs: 2000,
            quranSurahNumber: surahForRakaat,
          });
        }

        // 4. Ruku
        list.push({
          id: `r${rakaatNum}-to-ruku`,
          rakaat: rakaatNum,
          posture: 'ruku',
          labelAr: 'الانتقال للركوع',
          actorAr: sheikh.nameAr,
          dhikrAr: 'اللَّهُ أَكْبَرُ',
          spokenPhraseAr: 'اللَّهُ أَكْبَرُ',
          isJahr,
          durationMs: 1800,
        });

        list.push({
          id: `r${rakaatNum}-ruku`,
          rakaat: rakaatNum,
          posture: 'ruku',
          labelAr: 'الركوع',
          actorAr: sheikh.nameAr,
          dhikrAr: 'سُبْحَانَ رَبِّيَ الْعَظِيمِ (3 مرات)',
          spokenPhraseAr:
            'سُبْحَانَ رَبِّيَ الْعَظِيمِ، سُبْحَانَ رَبِّيَ الْعَظِيمِ، سُبْحَانَ رَبِّيَ الْعَظِيمِ',
          isJahr,
          durationMs: moveMs,
        });

        // 5. I'tidal
        list.push({
          id: `r${rakaatNum}-itidal`,
          rakaat: rakaatNum,
          posture: 'i_tidal',
          labelAr: 'الرفع من الركوع',
          actorAr: sheikh.nameAr,
          dhikrAr: 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ · رَبَّنَا وَلَكَ الْحَمْدُ',
          spokenPhraseAr: 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ، رَبَّنَا وَلَكَ الْحَمْدُ',
          isJahr,
          durationMs: moveMs,
        });

        // 6. Sujood 1
        list.push({
          id: `r${rakaatNum}-to-sujood1`,
          rakaat: rakaatNum,
          posture: 'sujood_1',
          labelAr: 'السجود الأول',
          actorAr: sheikh.nameAr,
          dhikrAr: 'اللَّهُ أَكْبَرُ',
          spokenPhraseAr: 'اللَّهُ أَكْبَرُ',
          isJahr,
          durationMs: 1800,
        });

        list.push({
          id: `r${rakaatNum}-sujood1`,
          rakaat: rakaatNum,
          posture: 'sujood_1',
          labelAr: 'تسبيح السجود الأول',
          actorAr: sheikh.nameAr,
          dhikrAr: 'سُبْحَانَ رَبِّيَ الْأَعْلَى (3 مرات)',
          spokenPhraseAr:
            'سُبْحَانَ رَبِّيَ الْأَعْلَى، سُبْحَانَ رَبِّيَ الْأَعْلَى، سُبْحَانَ رَبِّيَ الْأَعْلَى',
          isJahr,
          durationMs: sujoodMs,
        });

        // 7. Jalsa
        list.push({
          id: `r${rakaatNum}-to-jalsa`,
          rakaat: rakaatNum,
          posture: 'jalsa',
          labelAr: 'الرفع للجلوس',
          actorAr: sheikh.nameAr,
          dhikrAr: 'اللَّهُ أَكْبَرُ',
          spokenPhraseAr: 'اللَّهُ أَكْبَرُ',
          isJahr,
          durationMs: 1600,
        });

        list.push({
          id: `r${rakaatNum}-jalsa`,
          rakaat: rakaatNum,
          posture: 'jalsa',
          labelAr: 'الجلسة بين السجدتين',
          actorAr: sheikh.nameAr,
          dhikrAr: 'رَبِّ اغْفِرْ لِي، رَبِّ اغْفِرْ لِي',
          spokenPhraseAr: 'رَبِّ اغْفِرْ لِي، رَبِّ اغْفِرْ لِي',
          isJahr,
          durationMs: moveMs,
        });

        // 8. Sujood 2
        list.push({
          id: `r${rakaatNum}-to-sujood2`,
          rakaat: rakaatNum,
          posture: 'sujood_2',
          labelAr: 'السجود الثاني',
          actorAr: sheikh.nameAr,
          dhikrAr: 'اللَّهُ أَكْبَرُ',
          spokenPhraseAr: 'اللَّهُ أَكْبَرُ',
          isJahr,
          durationMs: 1600,
        });

        list.push({
          id: `r${rakaatNum}-sujood2`,
          rakaat: rakaatNum,
          posture: 'sujood_2',
          labelAr: 'تسبيح السجود الثاني',
          actorAr: sheikh.nameAr,
          dhikrAr: 'سُبْحَانَ رَبِّيَ الْأَعْلَى (3 مرات)',
          spokenPhraseAr:
            'سُبْحَانَ رَبِّيَ الْأَعْلَى، سُبْحَانَ رَبِّيَ الْأَعْلَى، سُبْحَانَ رَبِّيَ الْأَعْلَى',
          isJahr,
          durationMs: sujoodMs,
        });

        // 9. Tashahhud
        if (rakaatNum === 2 && totalRakaat > 2) {
          list.push({
            id: `r${rakaatNum}-tashahhud-mid`,
            rakaat: rakaatNum,
            posture: 'tashahhud',
            labelAr: 'التشهد الأوسط',
            actorAr: sheikh.nameAr,
            dhikrAr: TASHAHHUD_MID_AR,
            spokenPhraseAr: TASHAHHUD_MID_AR,
            isJahr: false,
            durationMs: 5500,
          });
        } else if (rakaatNum === totalRakaat) {
          list.push({
            id: `r${rakaatNum}-tashahhud-final`,
            rakaat: rakaatNum,
            posture: 'tashahhud',
            labelAr: 'التشهد الأخير والتحيات والصلاة الإبراهيمية',
            actorAr: sheikh.nameAr,
            dhikrAr: TASHAHHUD_FULL_AR,
            spokenPhraseAr: TASHAHHUD_FULL_AR,
            isJahr: true,
            durationMs: 8000,
          });
          list.push({
            id: 'tasleem-right',
            rakaat: rakaatNum,
            posture: 'tasleem_right',
            labelAr: 'التسليم يميناً',
            actorAr: sheikh.nameAr,
            dhikrAr: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
            spokenPhraseAr: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
            isJahr: true,
            durationMs: 2500,
          });
          list.push({
            id: 'tasleem-left',
            rakaat: rakaatNum,
            posture: 'tasleem_left',
            labelAr: 'التسليم يساراً',
            actorAr: sheikh.nameAr,
            dhikrAr: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
            spokenPhraseAr: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
            isJahr: true,
            durationMs: 2500,
          });
        }
      };

      // ================================================================
      // 6. صلاة الجمعة بالترتيب الصح الكامل (بدون أذان عند البدء):
      // الخطبة الأولى كاملة -> جلسة استراحة -> الخطبة الثانية كاملة ->
      // الإقامة بصوت ناصر القطامي -> ركعتين جهر بصوت الشيخ المختار
      // ================================================================
      if (prayer === 'jumuah') {
        const khateebDisplay = khateebLabel || sheikh.nameAr;
        const khutbahTitle = khutbahData?.title || `خطبة الجمعة — ${khateebDisplay}`;
        const hasTwoFiles = Boolean(khutbahData?.part2Url);
        const totalDur = khutbahData?.durationSec || 900;
        const splitSec = Math.round(totalDur * 0.72);

        list.push({
          id: 'jumuah-khutbah-1',
          rakaat: 0,
          posture: 'khutbah',
          labelAr: 'الخطبة الأولى كاملة',
          actorAr: khateebDisplay,
          dhikrAr: khutbahTitle,
          isJahr: true,
          durationMs: 10000,
          audioUrl: khutbahData?.part1Url,
          audioStartSec: 0,
          audioEndSec: hasTwoFiles ? undefined : splitSec,
        });

        list.push({
          id: 'jumuah-khutbah-sit',
          rakaat: 0,
          posture: 'khutbah_sit',
          labelAr: 'جلسة الاستراحة بين الخطبتين',
          actorAr: khateebDisplay,
          dhikrAr: 'جلسة استراحة ودعاء بين الخطبتين',
          spokenPhraseAr: 'رَبِّ اغْفِرْ لِي، رَبِّ اغْفِرْ لِي',
          isJahr: true,
          durationMs: 4000,
        });

        list.push({
          id: 'jumuah-khutbah-2',
          rakaat: 0,
          posture: 'khutbah',
          labelAr: 'الخطبة الثانية كاملة والدعاء',
          actorAr: khateebDisplay,
          dhikrAr: `الخطبة الثانية كاملة — ${khateebDisplay}`,
          isJahr: true,
          durationMs: 10000,
          audioUrl: hasTwoFiles ? khutbahData!.part2Url! : khutbahData?.part1Url,
          audioStartSec: hasTwoFiles ? 0 : splitSec,
        });

        list.push({
          id: 'jumuah-iqamah-qatami',
          rakaat: 0,
          posture: 'standing',
          labelAr: 'إقامة الصلاة (ثابت)',
          actorAr: 'الشيخ ناصر القطامي',
          dhikrAr: FULL_IQAMAH_TEXT_AR,
          isJahr: true,
          durationMs: 5000,
          audioUrl: FIXED_QATAMI_IQAMAH_URL,
          fallbackAudioUrl: FIXED_QATAMI_IQAMAH_FALLBACK,
        });

        // ركعتين جهر بصوت الشيخ المختار (الأعلى + الغاشية)
        addRakaat(1, 2, true, 87);
        addRakaat(2, 2, true, 88);
        return list;
      }

      // JANAZAH (MEYYIT) — 4 Takbirat standing, no Ruku/Sujood
      if (prayer === 'meyyit') {
        list.push({
          id: 'meyyit-t1',
          rakaat: 1,
          posture: 'takbeer',
          labelAr: 'التكبيرة الأولى — الفاتحة',
          actorAr: sheikh.nameAr,
          dhikrAr: 'اللَّهُ أَكْبَرُ · سورة الفاتحة كاملة',
          spokenPhraseAr: 'اللَّهُ أَكْبَرُ',
          isJahr: true,
          durationMs: 2000,
          quranSurahNumber: 1,
        });
        list.push({
          id: 'meyyit-t2',
          rakaat: 1,
          posture: 'standing',
          labelAr: 'التكبيرة الثانية — الصلاة الإبراهيمية',
          actorAr: sheikh.nameAr,
          dhikrAr: TASHAHHUD_FULL_AR,
          spokenPhraseAr: TASHAHHUD_FULL_AR,
          isJahr: true,
          durationMs: 8000,
        });
        list.push({
          id: 'meyyit-t3',
          rakaat: 1,
          posture: 'standing',
          labelAr: 'التكبيرة الثالثة — الدعاء للميت',
          actorAr: sheikh.nameAr,
          dhikrAr:
            'اللَّهُ أَكْبَرُ · اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ وَعَافِهِ وَاعْفُ عَنْهُ وَأَكْرِمْ نُزُلَهُ',
          spokenPhraseAr:
            'اللَّهُ أَكْبَرُ، اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ وَعَافِهِ وَاعْفُ عَنْهُ',
          isJahr: true,
          durationMs: 6000,
        });
        list.push({
          id: 'meyyit-t4',
          rakaat: 1,
          posture: 'tasleem_right',
          labelAr: 'التكبيرة الرابعة والتسليم',
          actorAr: sheikh.nameAr,
          dhikrAr: 'اللَّهُ أَكْبَرُ · السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
          spokenPhraseAr: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
          isJahr: true,
          durationMs: 4000,
        });
        return list;
      }

      // FARD PRAYERS (Fajr, Dhuhr, Asr, Maghrib, Isha):
      // Start immediately with Full Iqamah by FIXED Sheikh Nasser Al-Qatami -> Rakaat 1..N (No Adhan!)
      if (
        prayer === 'fajr' ||
        prayer === 'dhuhr' ||
        prayer === 'asr' ||
        prayer === 'maghrib' ||
        prayer === 'isha'
      ) {
        list.push({
          id: 'fard-iqamah-qatami',
          rakaat: 0,
          posture: 'standing',
          labelAr: 'إقامة الصلاة كاملة (ثابت)',
          actorAr: 'الشيخ ناصر القطامي',
          dhikrAr: FULL_IQAMAH_TEXT_AR,
          isJahr: true,
          durationMs: 5000,
          audioUrl: FIXED_QATAMI_IQAMAH_URL,
          fallbackAudioUrl: FIXED_QATAMI_IQAMAH_FALLBACK,
        });
      }

      for (let r = 1; r <= meta.rakaat; r++) {
        let rJahr = false;
        if (prayer === 'fajr' || prayer === 'qiyam') rJahr = true;
        else if (prayer === 'maghrib' || prayer === 'isha') rJahr = r <= 2;
        else rJahr = false; // الظهر والعصر والشروق سرية

        const rSurah = r === 1 ? surahR1 : surahR2;
        addRakaat(r, meta.rakaat, rJahr, rSurah);
      }

      return list;
    },
    [],
  );

  const startPrayerTimeline = useCallback(
    async (prayerSteps: PrayerStepItem[]) => {
      stopAllAudio();
      cancelledRef.current = false;
      setSteps(prayerSteps);
      setStepIndex(0);
      setIsPaused(false);
      setStage('praying');
      prewarmPrayerVoicePhrases(activeSheikh);

      for (let i = 0; i < prayerSteps.length; i++) {
        if (cancelledRef.current) return;
        const step = prayerSteps[i];
        setStepIndex(i);
        setStatusCaption(step.dhikrAr);
        setCurrentAyahProgress(null);

        const vol = step.isJahr ? 1.0 : 0.28;

        // 1. Spoken Takbeer / Istiftah / Dhikr / Tashahhud / Tasleem in the chosen Sheikh's voice
        if (step.spokenPhraseAr) {
          const phraseUrl = await resolveSheikhHumanVoiceUrl(
            step.spokenPhraseAr,
            activeSheikh.reciterId,
            activeSheikh.nameAr,
          );
          if (cancelledRef.current) return;
          if (phraseUrl) {
            await playFullAudio({
              primaryUrl: phraseUrl,
              volume: vol,
            });
          } else {
            await waitMsRespectingPause(step.durationMs);
          }
        }

        if (cancelledRef.current) return;

        // 2. Quran Recitation (Al-Fatiha & Automatic Surah)
        if (step.quranSurahNumber) {
          const texts = await loadSurahTexts(step.quranSurahNumber);
          if (cancelledRef.current) return;
          const totalAyahs = texts.length || 4;

          if (step.isJahr) {
            // JAHR: Play ONE continuous uninterrupted MP3 of the full Surah (no chopping/gaps between ayahs!)
            const fullSurahUrl = getSurahAudioUrl(
              activeSheikh.reciterId,
              step.quranSurahNumber,
            );
            setCurrentAyahProgress({
              surahNumber: step.quranSurahNumber,
              ayahNumber: 1,
              totalAyahs,
            });
            setStatusCaption(texts[0] || step.dhikrAr);

            const fullOk = await playFullAudio({
              primaryUrl: fullSurahUrl,
              volume: 1.0,
              onTimeUpdate: (curr, dur) => {
                if (dur <= 0 || totalAyahs <= 0) return;
                const idx = Math.min(
                  totalAyahs - 1,
                  Math.max(0, Math.floor((curr / dur) * totalAyahs)),
                );
                setCurrentAyahProgress({
                  surahNumber: step.quranSurahNumber!,
                  ayahNumber: idx + 1,
                  totalAyahs,
                });
                if (texts[idx]) {
                  setStatusCaption(texts[idx]);
                }
              },
            });

            // Fallback to sequential EveryAyah ONLY if continuous Surah MP3 fails
            if (!fullOk && !cancelledRef.current) {
              for (let a = 1; a <= totalAyahs; a++) {
                if (cancelledRef.current) return;
                setCurrentAyahProgress({
                  surahNumber: step.quranSurahNumber,
                  ayahNumber: a,
                  totalAyahs,
                });
                setStatusCaption(texts[a - 1] || `الآية ${a}`);
                await playFullAudio({
                  primaryUrl: getAyahAudioUrl(
                    activeSheikh.reciterId,
                    step.quranSurahNumber,
                    a,
                  ),
                  volume: 1.0,
                });
              }
            }
            setCurrentAyahProgress(null);
          } else {
            // SIRR (الظهر / العصر / الركعة 3 المغرب / 3-4 العشاء):
            // لا صوت تلاوة عالي — الإمام يتحرك بصمت وتظهر الآيات مكتوبة على الشاشة للمتابعة بخشوع
            const msPerAyah = step.quranSurahNumber === 1 ? 2300 : 1800;
            const visibleCount = Math.min(totalAyahs, 14);
            for (let a = 0; a < visibleCount; a++) {
              if (cancelledRef.current) return;
              setCurrentAyahProgress({
                surahNumber: step.quranSurahNumber,
                ayahNumber: a + 1,
                totalAyahs,
              });
              setStatusCaption(texts[a] || `الآية ${a + 1}`);
              await waitMsRespectingPause(msPerAyah);
            }
            setCurrentAyahProgress(null);
          }
        } else if (step.audioUrl) {
          // 3. Full Adhan / Fixed Qatami Iqamah / Real Jumuah Khutbah MP3
          await playFullAudio({
            primaryUrl: step.audioUrl,
            fallbackUrl: step.fallbackAudioUrl,
            volume: 1.0,
            startSec: step.audioStartSec,
            endSec: step.audioEndSec,
          });
        } else if (!step.spokenPhraseAr) {
          await waitMsRespectingPause(step.durationMs);
        }
      }

      if (!cancelledRef.current) {
        // مباشرة بعد التسليم -> أذكار بعد الصلاة في بطاقات فردية!
        setStatusCaption('تقبل الله صلاتكم · أذكار ما بعد الصلاة');
        setStage('post_prayer_adhkar');
      }
    },
    [
      activeSheikh,
      loadSurahTexts,
      playFullAudio,
      prewarmPrayerVoicePhrases,
      stopAllAudio,
      waitMsRespectingPause,
    ],
  );

  const handleSelectPrayerType = (pKey: PrayerType) => {
    setSelectedPrayer(pKey);
    const meta = PRAYER_META[pKey];
    setStatusCaption(
      `صلاة ${meta.nameAr} (${meta.jahrSummaryAr}) بإمامة ${activeSheikh.nameAr}`,
    );

    if (pKey === 'jumuah') {
      // صلاة الجمعة: لا يوجد اختيار وقت — نختار الخطيب قبل البدء فقط
      setStage('jumuah_setup');
    } else if (pKey === 'meyyit') {
      const built = buildPrayerSteps('meyyit', 5, activeSheikh);
      void startPrayerTimeline(built);
    } else {
      // باقي الصلوات: اختيار الوقت فقط (5 / 10 / 20 دقيقة) بدون اختيار سورة
      setStage('select_duration');
    }
  };

  const handleStartTimedPrayer = () => {
    const built = buildPrayerSteps(selectedPrayer, durationMinutes, activeSheikh);
    void startPrayerTimeline(built);
  };

  const handleStartJumuahNow = async () => {
    setKhutbahLoading(true);
    const khutbah = await fetchFullJumuahKhutbah(khateebQuery);
    setKhutbahLoading(false);

    const matchedPreset = JUMUAH_KHATEEB_PRESETS.find((k) => k.query === khateebQuery);
    const khateebLabel = matchedPreset?.nameAr || `الشيخ ${khateebQuery}`;

    const built = buildPrayerSteps(
      'jumuah',
      10,
      activeSheikh,
      khutbah,
      khateebLabel,
    );
    void startPrayerTimeline(built);
  };

  const handleTogglePostPrayerDua = async (card: PostPrayerDuaCard) => {
    if (playingDuaId === card.id) {
      if (duaAudioRef.current) {
        duaAudioRef.current.pause();
        duaAudioRef.current.removeAttribute('src');
      }
      setPlayingDuaId(null);
      return;
    }

    if (duaAudioRef.current) {
      duaAudioRef.current.pause();
      duaAudioRef.current.removeAttribute('src');
    }
    setPlayingDuaId(null);
    setLoadingDuaId(card.id);

    let url: string | null = null;
    if (card.kind === 'ayat_kursi') {
      url = await resolveOfflinePlayableUrl(
        getAyahAudioUrl(activeSheikh.reciterId, 2, 255),
      );
    } else if (card.kind === 'ikhlas') {
      url = await resolveOfflinePlayableUrl(
        getSurahAudioUrl(activeSheikh.reciterId, 112),
      );
    } else {
      url = await resolveSheikhHumanVoiceUrl(
        card.textAr,
        activeSheikh.reciterId,
        activeSheikh.nameAr,
      );
    }

    setLoadingDuaId(null);
    if (!url) return;

    if (!duaAudioRef.current) {
      duaAudioRef.current = new Audio();
      duaAudioRef.current.preload = 'auto';
    }
    const el = duaAudioRef.current;
    registerExclusiveAudio(el, () => setPlayingDuaId(null));
    el.src = url;
    el.volume = isMuted ? 0 : 1.0;
    el.onended = () => setPlayingDuaId(null);
    el.onerror = () => setPlayingDuaId(null);

    setPlayingDuaId(card.id);
    el.play().catch(() => setPlayingDuaId(null));
  };

  const currentStep = steps[stepIndex];
  const currentPosture: PrayerPosture =
    stage === 'praying' && currentStep ? currentStep.posture : 'standing';
  const activeVisual = getPostureVisualKey(currentPosture);
  const currentMeta = PRAYER_META[selectedPrayer];

  const isHumbleMotion =
    activeVisual === 'ruku' || activeVisual === 'sujood' || activeVisual === 'tashahhud';
  const motionClass =
    currentPosture === 'tasleem_right'
      ? 'translate-x-2 scale-[1.03]'
      : currentPosture === 'tasleem_left'
        ? '-translate-x-2 scale-[1.03]'
        : currentPosture === 'takbeer'
          ? '-translate-y-1.5 scale-[1.04]'
          : stage === 'praying' && !isPaused
            ? isHumbleMotion
              ? 'animate-imam-humble'
              : 'animate-imam-living'
            : '';

  const postureLayers: Array<{key: 'qiyam' | 'ruku' | 'sujood' | 'tashahhud' | 'minbar'; src: string; alt: string}> = [
    {key: 'qiyam', src: imamQiyamImg, alt: 'الإمام واقف على المصلية الإلكترونية'},
    {key: 'ruku', src: imamRukuImg, alt: 'الإمام يركع بخشوع'},
    {key: 'sujood', src: imamSujoodImg, alt: 'الإمام ساجد على المصلية'},
    {key: 'tashahhud', src: imamTashahhudImg, alt: 'الإمام جالس للتشهد'},
    {key: 'minbar', src: imamMinbarImg, alt: 'الخطيب على المنبر الذهبي'},
  ];

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] h-dvh w-full overflow-hidden bg-black text-white select-none"
    >
      {/* FULL-SCREEN STACKED CROSSFADING REAL IMAM STAGE */}
      <div className="absolute inset-0 h-full w-full overflow-hidden">
        {postureLayers.map((layer) => (
          <img
            key={layer.key}
            src={layer.src}
            alt={layer.alt}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-700 ease-in-out ${
              activeVisual === layer.key ? `opacity-100 ${motionClass}` : 'opacity-0 pointer-events-none'
            }`}
          />
        ))}
      </div>

      {/* Subtle Edge Scrims for High-Contrast Legibility Over Full-Screen Imam */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/85 via-black/45 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-black/95 via-black/75 to-transparent" />

      {/* TOP FLOATING BAR: Single Sheikh Selector + Exit / Live Status */}
      <div className="absolute inset-x-0 top-0 z-20 flex flex-col gap-2 px-3 pt-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              onBack();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#C9A227]/80 bg-black/75 px-3 text-xs font-extrabold text-[#FCE38A] backdrop-blur-md active:scale-95"
          >
            <ArrowRight className="h-4 w-4" />
            <span>خروج</span>
          </button>

          {stage === 'praying' ? (
            <div className="flex items-center gap-2 rounded-2xl border border-cyan-400/70 bg-black/80 px-3.5 py-2 text-xs font-extrabold text-white backdrop-blur-md tabular-nums">
              <span className="text-cyan-300">
                {currentStep && currentStep.rakaat > 0
                  ? `الركعة ${currentStep.rakaat} من ${currentMeta.rakaat}`
                  : `صلاة ${currentMeta.nameAr}`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FCE38A]">
                {currentStep?.isJahr === false ? 'سرية' : 'جهرية'}
              </span>
            </div>
          ) : (
            <div className="flex flex-1 items-center gap-2 rounded-2xl border border-[#C9A227]/80 bg-black/80 px-2.5 py-1 backdrop-blur-md">
              <label
                htmlFor="single-sheikh-picker"
                className="shrink-0 text-[11px] font-extrabold text-[#FCE38A]"
              >
                اختر شيخك:
              </label>
              <select
                id="single-sheikh-picker"
                value={activeSheikh.reciterId}
                onChange={(e) => handleSelectSheikh(e.target.value as ReciterId)}
                className="min-h-[38px] w-full bg-transparent text-xs font-extrabold text-white outline-none"
              >
                {UNIFIED_SHEIKHS.map((sh) => (
                  <option key={sh.reciterId} value={sh.reciterId} className="bg-black text-white">
                    {sh.nameAr}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* POST-PRAYER ADHKAR OVERLAY (Right After Tasleem: Stacked Cards With Per-Card Play Button in Same Sheikh Voice) */}
      {stage === 'post_prayer_adhkar' && (
        <div className="absolute inset-0 z-30 flex flex-col bg-black/85 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-[#C9A227]/40 px-4 py-3.5">
            <div className="flex items-center gap-2 text-[#FCE38A]">
              <BookOpen className="h-5 w-5" />
              <div>
                <h2 className="text-sm font-extrabold">أذكار ما بعد الصلاة</h2>
                <p className="text-[11px] text-cyan-300">
                  اضغط تشغيل لسماع كل ذكر بصوت {activeSheikh.nameAr}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                stopAllAudio();
                setStage('select_prayer');
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>صلاة أخرى</span>
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto px-3 py-3 pb-6">
            {POST_PRAYER_DUA_CARDS.map((card) => {
              const isPlaying = playingDuaId === card.id;
              const isLoading = loadingDuaId === card.id;
              return (
                <div
                  key={card.id}
                  className={`rounded-2xl border-2 p-3.5 transition ${
                    isPlaying
                      ? 'border-cyan-400 bg-[#081523]'
                      : 'border-[#C9A227]/60 bg-[#08090C]'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-extrabold text-[#FCE38A]">
                        {card.titleAr}
                      </h3>
                      <span className="text-[10px] font-bold text-cyan-300">
                        {card.countBadgeAr}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => void handleTogglePostPrayerDua(card)}
                      className={`inline-flex min-h-[40px] min-w-[88px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold active:scale-95 ${
                        isPlaying
                          ? 'bg-rose-600 text-white'
                          : 'bg-[#C9A227] text-black'
                      }`}
                    >
                      {isLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isPlaying ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          <span>إيقاف</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>تشغيل</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="font-quran text-base leading-relaxed text-white">
                    {card.textAr}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BOTTOM FLOATING BAR FOR ALL OTHER STAGES */}
      {stage !== 'post_prayer_adhkar' && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2.5 px-3 pb-4">
          {/* Live Spoken Caption / Ayah Strip */}
          <div className="rounded-2xl border border-[#C9A227]/65 bg-black/80 px-3.5 py-2.5 text-center backdrop-blur-md">
            {currentAyahProgress ? (
              <p className="mb-0.5 text-[11px] font-bold text-cyan-300 tabular-nums">
                {getSurahNameAr(currentAyahProgress.surahNumber)} · الآية{' '}
                {currentAyahProgress.ayahNumber} من {currentAyahProgress.totalAyahs}{' '}
                {currentStep?.isJahr === false ? '(قراءة سرية)' : ''}
              </p>
            ) : stage === 'praying' && currentStep ? (
              <p className="mb-0.5 text-[11px] font-bold text-cyan-300">
                {currentStep.labelAr} · {currentStep.actorAr}
              </p>
            ) : null}
            <p className="font-quran text-base leading-relaxed font-bold text-[#FCE38A] line-clamp-3">
              {statusCaption}
            </p>
          </div>

          {/* STAGE 1: PICK PRAYER */}
          {stage === 'select_prayer' && (
            <div className="rounded-2xl border border-[#C9A227]/70 bg-black/80 p-2.5 backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-extrabold text-[#FCE38A]">
                  اختر الفرض ({activeSheikh.nameAr} · الإقامة: ناصر القطامي)
                </span>
                <button
                  type="button"
                  onClick={() => setPanelCollapsed((v) => !v)}
                  className="min-h-[32px] rounded-xl border border-[#C9A227]/50 px-2.5 text-[11px] font-bold text-zinc-200"
                >
                  {panelCollapsed ? 'إظهار الصلوات' : 'إخفاء'}
                </button>
              </div>

              {!panelCollapsed && (
                <div className="grid grid-cols-3 gap-1.5">
                  {(Object.keys(PRAYER_META) as PrayerType[]).map((pKey) => {
                    const info = PRAYER_META[pKey];
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => handleSelectPrayerType(pKey)}
                        className="flex min-h-[48px] flex-col items-center justify-center rounded-xl border border-[#C9A227]/55 bg-[#091220]/90 px-1.5 py-1.5 text-center transition active:scale-95 hover:border-[#FCE38A]"
                      >
                        <span className="text-xs font-extrabold text-[#FCE38A]">
                          {info.nameAr}
                        </span>
                        <span className="text-[10px] text-cyan-300">
                          {pKey === 'meyyit'
                            ? '4 تكبيرات'
                            : pKey === 'jumuah'
                              ? 'خطبتان + 2 جهر'
                              : `${info.rakaat} ركعات`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STAGE 2: PICK DURATION ONLY (NO SURAH PICKER!) */}
          {stage === 'select_duration' && (
            <div className="space-y-2.5 rounded-2xl border border-[#C9A227]/75 bg-black/85 p-3 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FCE38A]">
                  <Clock className="h-4 w-4" />
                  <span>اختر مدة الصلاة (تُضبط السور تلقائياً):</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('select_prayer')}
                  className="text-xs font-bold text-zinc-300"
                >
                  تغيير الفرض
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {m: 5 as DurationPreset, title: 'سريعة · 5 د', sub: 'الإخلاص والكوثر'},
                    {m: 10 as DurationPreset, title: 'متوسطة · 10 د', sub: 'الأعلى والغاشية'},
                    {m: 20 as DurationPreset, title: 'خاشعة · 20 د', sub: 'يوسف والبقرة'},
                  ]
                ).map((item) => (
                  <button
                    key={item.m}
                    type="button"
                    onClick={() => setDurationMinutes(item.m)}
                    className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition active:scale-95 ${
                      durationMinutes === item.m
                        ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/45 bg-black/80 text-white'
                    }`}
                  >
                    <span className="text-xs font-extrabold">{item.title}</span>
                    <span
                      className={`text-[10px] font-bold ${
                        durationMinutes === item.m ? 'text-black/80' : 'text-cyan-300'
                      }`}
                    >
                      {item.sub}
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleStartTimedPrayer}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] text-sm font-extrabold text-black active:scale-95"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>ابدأ صلاة {currentMeta.nameAr} الآن</span>
              </button>
            </div>
          )}

          {/* STAGE 3: JUMU'AH PRE-START (KHATEEB SELECTION ONLY — NO DURATION PICKER) */}
          {stage === 'jumuah_setup' && (
            <div className="space-y-2.5 rounded-2xl border border-[#C9A227]/75 bg-black/85 p-3 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FCE38A]">
                  <Mic className="h-4 w-4" />
                  <span>اختر خطيب الجمعة قبل البدء:</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('select_prayer')}
                  className="text-xs font-bold text-zinc-300"
                >
                  تغيير الفرض
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {JUMUAH_KHATEEB_PRESETS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setKhateebQuery(k.query)}
                    className={`min-h-[42px] rounded-xl border px-1.5 text-[11px] font-extrabold transition active:scale-95 ${
                      khateebQuery === k.query
                        ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/45 bg-black/80 text-white'
                    }`}
                  >
                    {k.nameAr.replace('الشيخ ', '')}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={khateebQuery}
                onChange={(e) => setKhateebQuery(e.target.value)}
                placeholder="أو اكتب اسم الخطيب (مثل: محمد حسان، السديس)..."
                className="min-h-[40px] w-full rounded-xl border border-[#C9A227]/50 bg-black px-3 text-xs font-bold text-white outline-none"
              />

              <button
                type="button"
                disabled={khutbahLoading || !khateebQuery.trim()}
                onClick={() => void handleStartJumuahNow()}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] text-sm font-extrabold text-black active:scale-95 disabled:opacity-60"
              >
                {khutbahLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري تحضير خطبة الجمعة كاملة...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" />
                    <span>ابدأ صلاة الجمعة</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* STAGE 4: LIVE PRAYER CONTROLS */}
          {stage === 'praying' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#C9A227] bg-black/85 px-4 text-xs font-extrabold text-[#FCE38A] backdrop-blur-md active:scale-95"
              >
                {isPaused ? (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    <span>استئناف</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-4 w-4" />
                    <span>إيقاف مؤقت</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
                className="flex min-h-[50px] min-w-[50px] items-center justify-center rounded-2xl border border-[#C9A227]/70 bg-black/85 text-[#FCE38A] backdrop-blur-md active:scale-95"
              >
                {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setStage('select_prayer');
                }}
                className="flex min-h-[50px] flex-1 items-center justify-center rounded-2xl bg-rose-600/95 px-4 text-xs font-extrabold text-white backdrop-blur-md active:scale-95"
              >
                إنهاء الصلاة
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
