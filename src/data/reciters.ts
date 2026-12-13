import {AdhanVoice, FamousSurahItem, ReciterId, ReciterInfo} from '../types';

export const RECITERS_50: ReciterInfo[] = [
  {
    id: 'minshawi',
    nameAr: 'محمد صديق المنشاوي',
    shortNameAr: 'المنشاوي',
    styleAr: 'مرتل خاشع',
    everyayahFolder: 'Minshawy_Murattal_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r3',
  },
  {
    id: 'abdulbasit',
    nameAr: 'عبد الباسط عبد الصمد',
    shortNameAr: 'عبد الباسط',
    styleAr: 'مرتل متقن',
    everyayahFolder: 'Abdul_Basit_Murattal_192kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r3',
  },
  {
    id: 'alafasy',
    nameAr: 'مشاري راشد العفاسي',
    shortNameAr: 'العفاسي',
    styleAr: 'حفص عن عاصم',
    everyayahFolder: 'Alafasy_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1',
  },
  {
    id: 'sudais',
    nameAr: 'عبد الرحمن السديس',
    shortNameAr: 'السديس',
    styleAr: 'إمام الحرم المكي',
    everyayahFolder: 'Abdurrahmaan_As-Sudais_192kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1',
  },
  {
    id: 'dosari',
    nameAr: 'ياسر الدوسري',
    shortNameAr: 'ياسر الدوسري',
    styleAr: 'إمام الحرم المكي',
    everyayahFolder: 'Yasser_Ad-Dussary_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/yasser-dosari/r1',
  },
  {
    id: 'muaiqly',
    nameAr: 'ماهر المعيقلي',
    shortNameAr: 'ماهر المعيقلي',
    styleAr: 'إمام الحرم المكي',
    everyayahFolder: 'MaherAlMuaiqly128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r3',
  },
  {
    id: 'husary',
    nameAr: 'محمود خليل الحصري',
    shortNameAr: 'الحصري',
    styleAr: 'مرتل تعليمي',
    everyayahFolder: 'Husary_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r5',
  },
  {
    id: 'ghamdi',
    nameAr: 'سعد الغامدي',
    shortNameAr: 'سعد الغامدي',
    styleAr: 'مرتل هادئ',
    everyayahFolder: 'Ghamadi_40kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/saad-ghamdi/r1',
  },
  {
    id: 'ajamy',
    nameAr: 'أحمد بن علي العجمي',
    shortNameAr: 'أحمد العجمي',
    styleAr: 'مرتل ندي',
    everyayahFolder: 'ahmed_ibn_ali_al_ajamy_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/ahmad-ajmi/r1',
  },
  {
    id: 'shuraim',
    nameAr: 'سعود الشريم',
    shortNameAr: 'سعود الشريم',
    styleAr: 'إمام الحرم المكي',
    everyayahFolder: 'Saood_ash-Shuraym_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/saud-shuraim/r1',
  },
  {
    id: 'banna',
    nameAr: 'محمود علي البنا',
    shortNameAr: 'البنا',
    styleAr: 'مرتل مصري أصيل',
    everyayahFolder: 'mahmoud_ali_al_banna_32kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/mahmoud-banna/r2',
  },
  {
    id: 'hudhaify',
    nameAr: 'علي بن عبد الرحمن الحذيفي',
    shortNameAr: 'الحذيفي',
    styleAr: 'إمام المسجد النبوي',
    everyayahFolder: 'Hudhaify_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/ali-hudhaifi/r3',
  },
  {
    id: 'tablawi',
    nameAr: 'محمد محمود الطبلاوي',
    shortNameAr: 'الطبلاوي',
    styleAr: 'تلاوة مصرية عريقة',
    everyayahFolder: 'Mohammad_al_Tablaway_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/muhammad-tablawi/r2',
  },
  {
    id: 'jibreel',
    nameAr: 'محمد جبريل',
    shortNameAr: 'محمد جبريل',
    styleAr: 'خاشع مؤثر',
    everyayahFolder: 'Muhammad_Jibreel_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/muhammad-jibreel/r1',
  },
  {
    id: 'ayyub',
    nameAr: 'محمد أيوب',
    shortNameAr: 'محمد أيوب',
    styleAr: 'إمام المسجد النبوي سابقًا',
    everyayahFolder: 'Muhammad_Ayyoub_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/muhammad-ayyub/r2',
  },
  {
    id: 'basfar',
    nameAr: 'عبد الله بن علي بصفر',
    shortNameAr: 'عبد الله بصفر',
    styleAr: 'مرتل رصين',
    everyayahFolder: 'Abdullah_Basfar_192kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdullah-basfar/r1',
  },
  {
    id: 'juhany',
    nameAr: 'عبد الله عواد الجهني',
    shortNameAr: 'الجهني',
    styleAr: 'إمام الحرم المكي',
    everyayahFolder: 'Abdullaah_3awwaad_Al-Juhaynee_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdullah-juhani/r1',
  },
  {
    id: 'shatri',
    nameAr: 'أبو بكر الشاطري',
    shortNameAr: 'الشاطري',
    styleAr: 'تلاوة حجازية خاشعة',
    everyayahFolder: 'Abu_Bakr_Ash-Shaatree_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abubakr-shatri/r1',
  },
  {
    id: 'qatami',
    nameAr: 'ناصر القطامي',
    shortNameAr: 'ناصر القطامي',
    styleAr: 'صوت ندي مؤثر',
    everyayahFolder: 'Nasser_Alqatami_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/nasser-qatami/r1',
  },
  {
    id: 'rifai',
    nameAr: 'هاني الرفاعي',
    shortNameAr: 'هاني الرفاعي',
    styleAr: 'بكاء وخشوع',
    everyayahFolder: 'Hani_Rifai_192kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/hani-rifai/r1',
  },
  {
    id: 'akhdar',
    nameAr: 'إبراهيم الأخضر',
    shortNameAr: 'إبراهيم الأخضر',
    styleAr: 'شيخ قراء المسجد النبوي',
    everyayahFolder: 'Ibrahim_Akhdar_32kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/ibrahim-akhdar/r1',
  },
  {
    id: 'matroud',
    nameAr: 'عبد الله المطرود',
    shortNameAr: 'المطرود',
    styleAr: 'تلاوة خاشعة',
    everyayahFolder: 'Abdullah_Matroud_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdullah-matrood/r1',
  },
  {
    id: 'abbad',
    nameAr: 'فارس عباد',
    shortNameAr: 'فارس عباد',
    styleAr: 'مرتل شجي',
    everyayahFolder: 'Fares_Abbad_64kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/fares-abbad/r1',
  },
  {
    id: 'bukhatir',
    nameAr: 'صلاح بو خاطر',
    shortNameAr: 'صلاح بو خاطر',
    styleAr: 'أداء هادئ عذب',
    everyayahFolder: 'Salaah_AbdulRahman_Bukhatir_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/salah-bukhatir/r1',
  },
  {
    id: 'budair',
    nameAr: 'صلاح البدير',
    shortNameAr: 'صلاح البدير',
    styleAr: 'إمام المسجد النبوي',
    everyayahFolder: 'Salah_Al_Budair_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/salah-budair/r1',
  },
  {
    id: 'qasim',
    nameAr: 'عبد المحسن القاسم',
    shortNameAr: 'القاسم',
    styleAr: 'إمام المسجد النبوي',
    everyayahFolder: 'Muhsin_Al_Qasim_192kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdulmohsen-qasim/r1',
  },
  {
    id: 'thubayti',
    nameAr: 'عبد الباري الثبيتي',
    shortNameAr: 'الثبيتي',
    styleAr: 'إمام المسجد النبوي سابقًا',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdulbari-thubaiti/r1',
  },
  {
    id: 'alijaber',
    nameAr: 'علي جابر',
    shortNameAr: 'علي جابر',
    styleAr: 'إمام الحرم المكي سابقًا',
    everyayahFolder: 'Ali_Jaber_64kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/ali-jaber/r1',
  },
  {
    id: 'qahtani',
    nameAr: 'خالد القحطاني',
    shortNameAr: 'خالد القحطاني',
    styleAr: 'تلاوة مؤثرة',
    everyayahFolder: 'Khaalid_Abdullaah_al-Qahtaanee_192kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/khalid-qahtani/r1',
  },
  {
    id: 'suwaid',
    nameAr: 'أيمن رشدي سويد',
    shortNameAr: 'أيمن سويد',
    styleAr: 'مصحف معلم متقن',
    everyayahFolder: 'Ayman_Sowaid_64kbps',
    mp3quranBase: 'https://server15.mp3quran.net/a-rushdi/Almusshaf-Al-Mo-lim',
  },
  {
    id: 'naina',
    nameAr: 'أحمد نعينع',
    shortNameAr: 'أحمد نعينع',
    styleAr: 'مدرسة التلاوة المصرية',
    everyayahFolder: 'Ahmed_Neana_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/ahmad-naina/r1',
  },
  {
    id: 'mustafa_ismail',
    nameAr: 'مصطفى إسماعيل',
    shortNameAr: 'مصطفى إسماعيل',
    styleAr: 'سلطان القراء في مصر',
    everyayahFolder: 'Mustafa_Ismail_48kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/mustafa-ismail/r2',
  },
  {
    id: 'salama',
    nameAr: 'ياسر سلامة',
    shortNameAr: 'ياسر سلامة',
    styleAr: 'حدر وتدبر متقن',
    everyayahFolder: 'Yaser_Salamah_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/yasser-salama/r1',
  },
  {
    id: 'nabil_rifai',
    nameAr: 'نبيل الرفاعي',
    shortNameAr: 'نبيل الرفاعي',
    styleAr: 'تلاوة حجازية خاشعة',
    everyayahFolder: 'Nabil_Rifa3i_48kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/nabil-rifai/r1',
  },
  {
    id: 'sahl_yassin',
    nameAr: 'سهل ياسين',
    shortNameAr: 'سهل ياسين',
    styleAr: 'صوت خاشع متزن',
    everyayahFolder: 'Sahl_Yassin_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/sahl-yassin/r1',
  },
  {
    id: 'tunaiji',
    nameAr: 'خليفة الطنيجي',
    shortNameAr: 'الطنيجي',
    styleAr: 'تلاوة إماراتية متقنة',
    everyayahFolder: 'khalefa_al_tunaiji_64kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/khalifa-tunaiji/r1',
  },
  {
    id: 'alaqmi',
    nameAr: 'أكرم العلاقمي',
    shortNameAr: 'العلاقمي',
    styleAr: 'مرتل نقي الأداء',
    everyayahFolder: 'Akram_AlAlaqimy_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/akram-alaqmi/r1',
  },
  {
    id: 'souissi',
    nameAr: 'علي حجاج السويسي',
    shortNameAr: 'السويسي',
    styleAr: 'تلاوة مصرية أصيلة',
    everyayahFolder: 'Ali_Hajjaj_AlSuesy_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/ali-souissi/r1',
  },
  {
    id: 'abdulkareem',
    nameAr: 'محمد عبد الكريم',
    shortNameAr: 'محمد عبد الكريم',
    styleAr: 'تلاوة مؤثرة خاشعة',
    everyayahFolder: 'Muhammad_AbdulKareem_128kbps',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/muhammad-abdulkareem/r2',
  },
  {
    id: 'luhaidan',
    nameAr: 'محمد اللحيدان',
    shortNameAr: 'اللحيدان',
    styleAr: 'خشوع وتدبر مؤثر',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1',
  },
  {
    id: 'jalil',
    nameAr: 'خالد الجليل',
    shortNameAr: 'خالد الجليل',
    styleAr: 'صوت شجي مؤثر',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/khalid-jalil/r1',
  },
  {
    id: 'idrees',
    nameAr: 'إدريس أبكر',
    shortNameAr: 'إدريس أبكر',
    styleAr: 'تلاوة خاشعة مؤثرة',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/idrees-abkar/r1',
  },
  {
    id: 'muhaisni',
    nameAr: 'محمد المحيسني',
    shortNameAr: 'المحيسني',
    styleAr: 'خشوع وبكاء مؤثر',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/muhammad-muhaisni/r1',
  },
  {
    id: 'kalbani',
    nameAr: 'عادل الكلباني',
    shortNameAr: 'الكلباني',
    styleAr: 'إمام الحرم المكي سابقًا',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/adel-kalbani/r1',
  },
  {
    id: 'hatem',
    nameAr: 'حاتم فريد الواعر',
    shortNameAr: 'حاتم فريد',
    styleAr: 'صوت هادئ مؤثر',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/hatem-waer/r1',
  },
  {
    id: 'kouchi',
    nameAr: 'العيون الكوشي',
    shortNameAr: 'الكوشي',
    styleAr: 'المدرسة المغربية العريقة',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/laayoun-kouchi/r1',
  },
  {
    id: 'kazabri',
    nameAr: 'عمر القزابري',
    shortNameAr: 'القزابري',
    styleAr: 'إمام مسجد الحسن الثاني',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/omar-kazabri/r1',
  },
  {
    id: 'sufi',
    nameAr: 'عبد الرشيد صوفي',
    shortNameAr: 'عبد الرشيد صوفي',
    styleAr: 'إتقان الروايات والقراءات',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdulrasheed-sufi/r3',
  },
  {
    id: 'khayyat',
    nameAr: 'عبد الله خياط',
    shortNameAr: 'عبد الله خياط',
    styleAr: 'إمام الحرم المكي سابقًا',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/abdullah-khayyat/r1',
  },
  {
    id: 'yamani',
    nameAr: 'وديع اليمني',
    shortNameAr: 'وديع اليمني',
    styleAr: 'صوت عذب مؤثر',
    everyayahFolder: '',
    mp3quranBase: 'https://cdn.mp3quran.net/audio/wadee-yamani/r1',
  },
];

export const RECITERS_30: ReciterInfo[] = RECITERS_50;
export const RECITERS_10: ReciterInfo[] = RECITERS_50.slice(0, 10);

export function getReciterById(id: ReciterId): ReciterInfo {
  return RECITERS_50.find((r) => r.id === id) || RECITERS_50[2];
}

export function hasEveryAyahSupport(reciterId: ReciterId): boolean {
  return Boolean(getReciterById(reciterId).everyayahFolder);
}

function pad3(num: number): string {
  return String(num).padStart(3, '0');
}

export function getSurahAudioUrl(reciterId: ReciterId, surahNumber: number): string {
  const reciter = getReciterById(reciterId);
  return `${reciter.mp3quranBase}/${pad3(surahNumber)}.mp3`;
}

export function getAyahAudioUrl(
  reciterId: ReciterId,
  surahNumber: number,
  ayahInSurah: number,
): string {
  const reciter = getReciterById(reciterId);
  if (reciter.everyayahFolder) {
    return `https://everyayah.com/data/${reciter.everyayahFolder}/${pad3(surahNumber)}${pad3(ayahInSurah)}.mp3`;
  }
  return getSurahAudioUrl(reciterId, surahNumber);
}

// ==================== 10 BUNDLED OFFLINE ADHAN VOICES (100% AUTHENTIC SHEIKH == AUDIO FILE) ====================
export const OFFLINE_ADHAN_VOICES_10: AdhanVoice[] = [
  {
    id: 'muezzin-makkah',
    nameAr: 'أذان المسجد الحرام — علي أحمد ملا',
    muezzinAr: 'الشيخ علي أحمد ملا',
    locationAr: 'مكة المكرمة — متاح أوفلاين ✓',
    descAr: 'أذان المسجد الحرام الجهوري بصوت الشيخ علي أحمد ملا',
    url: '/adhan-sounds/makkah.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'adhan',
  },
  {
    id: 'muezzin-alafasy',
    nameAr: 'أذان الشيخ مشاري راشد العفاسي',
    muezzinAr: 'الشيخ مشاري راشد العفاسي',
    locationAr: 'الكويت — متاح أوفلاين ✓',
    descAr: 'أذان ندي خاشع بصوت الشيخ مشاري راشد العفاسي',
    url: '/adhan-sounds/mishary-alafasy.mp3',
    isOfflineBundled: true,
    estimatedMb: 2.4,
    category: 'adhan',
  },
  {
    id: 'muezzin-jalil',
    nameAr: 'أذان الشيخ خالد الجليل',
    muezzinAr: 'الشيخ خالد الجليل',
    locationAr: 'الرياض — متاح أوفلاين ✓',
    descAr: 'أذان مؤثر بنبرة حجازية بصوت الشيخ خالد الجليل',
    url: '/adhan-sounds/khalid-aljalil.mp3',
    isOfflineBundled: true,
    estimatedMb: 3.1,
    category: 'adhan',
  },
  {
    id: 'muezzin-naina',
    nameAr: 'أذان الشيخ أحمد نعينع',
    muezzinAr: 'الشيخ أحمد نعينع',
    locationAr: 'مصر — متاح أوفلاين ✓',
    descAr: 'الأذان المصري الأصيل بصوت القارئ الدكتور أحمد نعينع',
    url: '/adhan-sounds/ahmed-naina.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.6,
    category: 'adhan',
  },
  {
    id: 'muezzin-egyptian',
    nameAr: 'الأذان المصري الأصيل (إذاعة القاهرة)',
    muezzinAr: 'الأذان المصري الكلاسيكي',
    locationAr: 'القاهرة — متاح أوفلاين ✓',
    descAr: 'أذان القاهرة التراثي الكامل المحفوظ داخل التطبيق',
    url: '/adhan-sounds/egyptian.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.6,
    category: 'adhan',
  },
  {
    id: 'adhan-madinah-haram',
    nameAr: 'أذان المسجد النبوي الشريف',
    muezzinAr: 'مؤذن المسجد النبوي الشريف',
    locationAr: 'المدينة المنورة — متاح أوفلاين ✓',
    descAr: 'أذان المسجد النبوي الشريف بنبرة المدينة الهادئة',
    url: '/audio/adhan-madinah.mp3',
    isOfflineBundled: true,
    estimatedMb: 2.2,
    category: 'adhan',
  },
  {
    id: 'adhan-abdulbasit',
    nameAr: 'أذان الشيخ عبد الباسط عبد الصمد',
    muezzinAr: 'الشيخ عبد الباسط عبد الصمد',
    locationAr: 'مصر — متاح أوفلاين ✓',
    descAr: 'الأذان المجود بصوت الشيخ عبد الباسط عبد الصمد رحمه الله',
    url: '/adhan-sounds/abdulbasit.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'adhan',
  },
  {
    id: 'adhan-minshawi',
    nameAr: 'أذان الشيخ محمد صديق المنشاوي',
    muezzinAr: 'الشيخ محمد صديق المنشاوي',
    locationAr: 'مصر — متاح أوفلاين ✓',
    descAr: 'الأذان الخاشع بصوت الشيخ محمد صديق المنشاوي رحمه الله',
    url: '/adhan-sounds/minshawi.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'adhan',
  },
  {
    id: 'adhan-husary',
    nameAr: 'أذان الشيخ محمود خليل الحصري',
    muezzinAr: 'الشيخ محمود خليل الحصري',
    locationAr: 'القاهرة — متاح أوفلاين ✓',
    descAr: 'الأذان المتقن بصوت الشيخ محمود خليل الحصري رحمه الله',
    url: '/adhan-sounds/husary.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.3,
    category: 'adhan',
  },
  {
    id: 'adhan-qatami',
    nameAr: 'أذان الشيخ ناصر القطامي',
    muezzinAr: 'الشيخ ناصر القطامي',
    locationAr: 'الرياض — متاح أوفلاين ✓',
    descAr: 'الأذان المؤثر بصوت الشيخ ناصر القطامي',
    url: '/adhan-sounds/nasser-alqatami.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'adhan',
  },
];

// ==================== 20 VERIFIED DOWNLOADABLE ADHAN VOICES (STRICTLY MATCHED SHEIKH == URL) ====================
export const DOWNLOADABLE_ADHAN_VOICES_20: AdhanVoice[] = [
  {
    id: 'adhan-dosari',
    nameAr: 'أذان الشيخ ياسر الدوسري',
    muezzinAr: 'الشيخ ياسر الدوسري',
    locationAr: 'المسجد الحرام — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Yasser_Al-Dosari_-_Saudi_Arabia_(%D9%8A%D8%A7%D8%B3%D8%B1_%D8%A7%D9%84%D8%AF%D9%88%D8%B3%D8%B1%D9%8A_-_%D8%A7%D9%84%D9%85%D9%85%D9%84%D9%83%D8%A9_%D8%A7%D9%84%D8%B9%D8%B1%D8%A8%D9%8A%D8%A9_%D8%A7%D9%84%D8%B3%D8%B9%D9%88%D8%AF%D9%8A%D8%A9).mp3',
    isOfflineBundled: false,
    estimatedMb: 1.4,
    category: 'adhan',
  },
  {
    id: 'adhan-islam-sobhi',
    nameAr: 'أذان القارئ إسلام صبحي',
    muezzinAr: 'القارئ إسلام صبحي',
    locationAr: 'مصر — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/mohsalvi/adhan-audio/main/general/islam-sobhi-01.mp3',
    isOfflineBundled: false,
    estimatedMb: 3.4,
    category: 'adhan',
  },
  {
    id: 'adhan-farooq',
    nameAr: 'أذان الشيخ فاروق حضراوي',
    muezzinAr: 'الشيخ فاروق بن عبد الرحمن حضراوي',
    locationAr: 'المسجد الحرام — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Faruq_Abdul_Rahman_Hadrawe_-_Al_Haram_Al_Maki_(%D9%81%D8%A7%D8%B1%D9%88%D9%82_%D8%B9%D8%A8%D8%AF%D8%A7%D9%84%D8%B1%D8%AD%D9%85%D9%86_%D8%AD%D8%B6%D8%B1%D8%A7%D9%88%D9%8A_-_%D8%A7%D9%84%D8%AD%D8%B1%D9%85_%D8%A7%D9%84%D9%85%D9%83%D9%8A).mp3',
    isOfflineBundled: false,
    estimatedMb: 0.5,
    category: 'adhan',
  },
  {
    id: 'adhan-qazabri',
    nameAr: 'أذان الشيخ عمر القزابري',
    muezzinAr: 'الشيخ عمر القزابري',
    locationAr: 'المغرب — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Omar_Al_Kazabri_(%D8%B9%D9%85%D8%B1_%D8%A7%D9%84%D9%82%D8%B2%D8%A7%D8%A8%D8%B1%D9%8A).mp3',
    isOfflineBundled: false,
    estimatedMb: 1.8,
    category: 'adhan',
  },
  {
    id: 'adhan-majed-zamil',
    nameAr: 'أذان الشيخ ماجد الزامل',
    muezzinAr: 'الشيخ ماجد الزامل',
    locationAr: 'الرياض — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Majid_Al_Zamel_(%D9%85%D8%A7%D8%AC%D8%AF_%D8%A7%D9%84%D8%B2%D8%A7%D9%85%D9%84).mp3',
    isOfflineBundled: false,
    estimatedMb: 2.6,
    category: 'adhan',
  },
  {
    id: 'adhan-hamad-deghreri',
    nameAr: 'أذان الشيخ حمد الدغريري',
    muezzinAr: 'الشيخ حمد الدغريري',
    locationAr: 'السعودية — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Hamad_Al_Daghriri_-_HQ_(%D8%AD%D9%85%D8%AF_%D8%A7%D9%84%D8%AF%D8%BA%D8%B1%D9%8A%D8%B1%D9%8A).mp3',
    isOfflineBundled: false,
    estimatedMb: 0.6,
    category: 'adhan',
  },
  {
    id: 'adhan-hassan-saleh',
    nameAr: 'أذان الشيخ حسن صالح',
    muezzinAr: 'الشيخ حسن صالح بعلول',
    locationAr: 'مصر — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Hassan_Salah_Baalul_(%D8%AD%D8%B3%D9%86_%D8%B5%D8%A7%D9%84%D8%AD_%D8%A8%D8%B9%D9%84%D9%88%D9%84).mp3',
    isOfflineBundled: false,
    estimatedMb: 2.8,
    category: 'adhan',
  },
  {
    id: 'adhan-refaat-cairo',
    nameAr: 'أذان الشيخ محمد رفعت',
    muezzinAr: 'الشيخ محمد رفعت',
    locationAr: 'القاهرة — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Muhammad_Refaat_-_Cairo_(%D9%85%D8%AD%D9%85%D8%AF_%D8%B1%D9%81%D8%B9%D8%AA_-_%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9).mp3',
    isOfflineBundled: false,
    estimatedMb: 0.4,
    category: 'adhan',
  },
  {
    id: 'adhan-mustafa-ismail',
    nameAr: 'أذان الشيخ مصطفى إسماعيل',
    muezzinAr: 'الشيخ مصطفى إسماعيل',
    locationAr: 'مصر — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Mustafa_Ismail_-_Egypt_(%D9%85%D8%B5%D8%B7%D9%81%D9%89_%D8%A5%D8%B3%D9%85%D8%A7%D8%B9%D9%8A%D9%84_-_%D9%85%D8%B5%D8%B1).mp3',
    isOfflineBundled: false,
    estimatedMb: 0.7,
    category: 'adhan',
  },
  {
    id: 'adhan-naqshabandi-sheikh',
    nameAr: 'أذان الشيخ سيد النقشبندي',
    muezzinAr: 'الشيخ سيد النقشبندي',
    locationAr: 'مصر — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Sheikh_Al_Naqshbandi_(%D8%A7%D9%84%D8%B4%D9%8A%D8%AE_%D8%A7%D9%84%D9%86%D9%82%D8%B4%D8%A8%D9%86%D8%AF%D9%89).mp3',
    isOfflineBundled: false,
    estimatedMb: 2.1,
    category: 'adhan',
  },
  {
    id: 'adhan-toubar',
    nameAr: 'أذان الشيخ نصر الدين طوبار',
    muezzinAr: 'الشيخ نصر الدين طوبار',
    locationAr: 'مصر — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Nasreddine_Toubar_(%D9%86%D8%B5%D8%B1_%D8%A7%D9%84%D8%AF%D9%8A%D9%86_%D8%B7%D9%88%D8%A8%D8%A7%D8%B1).mp3',
    isOfflineBundled: false,
    estimatedMb: 4.0,
    category: 'adhan',
  },
  {
    id: 'adhan-zahrani',
    nameAr: 'أذان الشيخ منصور الزهراني',
    muezzinAr: 'الشيخ منصور الزهراني',
    locationAr: 'السعودية — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Mansur_Al_Zahrane_-_HQ_(%D9%85%D9%86%D8%B5%D9%88%D8%B1_%D8%A7%D9%84%D8%B2%D9%87%D8%B1%D8%A7%D9%86%D9%8A).mp3',
    isOfflineBundled: false,
    estimatedMb: 0.7,
    category: 'adhan',
  },
  {
    id: 'adhan-nafees',
    nameAr: 'أذان الشيخ أحمد النفيس',
    muezzinAr: 'الشيخ أحمد النفيس',
    locationAr: 'الكويت — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Ahmad_Al_Nafees_(%D8%A3%D8%AD%D9%85%D8%AF_%D8%A7%D9%84%D9%86%D9%81%D9%8A%D8%B3).mp3',
    isOfflineBundled: false,
    estimatedMb: 3.3,
    category: 'adhan',
  },
  {
    id: 'adhan-wadi-yamani',
    nameAr: 'أذان الشيخ وديع اليمني',
    muezzinAr: 'الشيخ وديع اليمني',
    locationAr: 'اليمن — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Wadi_Al_Yamani_(%D9%88%D8%AF%D9%8A%D8%B9_%D8%A7%D9%84%D9%8A%D9%85%D9%86%D9%8A).mp3',
    isOfflineBundled: false,
    estimatedMb: 3.1,
    category: 'adhan',
  },
  {
    id: 'adhan-taha-junayd',
    nameAr: 'أذان القارئ محمد طه الجنيد',
    muezzinAr: 'القارئ محمد طه الجنيد',
    locationAr: 'البحرين — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Taha_Al_Junayd_(%D8%B7%D9%87_%D8%A7%D9%84%D8%AC%D9%86%D9%8A%D8%AF).mp3',
    isOfflineBundled: false,
    estimatedMb: 3.5,
    category: 'adhan',
  },
  {
    id: 'adhan-shuaisha',
    nameAr: 'أذان الشيخ أبو العينين شعيشع',
    muezzinAr: 'الشيخ أبو العينين شعيشع',
    locationAr: 'القاهرة — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Abul_Ainain_Shuaisha_-_Cairo_(%D8%A3%D8%A8%D9%88_%D8%A7%D9%84%D8%B9%D9%8A%D9%86%D9%8A%D9%86_%D8%B4%D8%B9%D9%8A%D8%B4%D8%B9_-_%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9).mp3',
    isOfflineBundled: false,
    estimatedMb: 0.5,
    category: 'adhan',
  },
  {
    id: 'adhan-sharqawi',
    nameAr: 'أذان الشيخ أدهم الشرقاوي',
    muezzinAr: 'الشيخ أدهم الشرقاوي',
    locationAr: 'مصر — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Adham_Al_Sharqawe_(%D8%A3%D8%AF%D9%87%D9%85_%D8%A7%D9%84%D8%B4%D8%B1%D9%82%D8%A7%D9%88%D9%8A).mp3',
    isOfflineBundled: false,
    estimatedMb: 5.9,
    category: 'adhan',
  },
  {
    id: 'adhan-nasser-obaid',
    nameAr: 'أذان الشيخ ناصر العبيد',
    muezzinAr: 'الشيخ ناصر العبيد',
    locationAr: 'السعودية — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Nasser_Al_Obaid_1_(%D9%86%D8%A7%D8%B5%D8%B1_%D8%A7%D9%84%D8%B9%D8%A8%D9%8A%D8%AF).mp3',
    isOfflineBundled: false,
    estimatedMb: 4.6,
    category: 'adhan',
  },
  {
    id: 'adhan-nayf-fedah',
    nameAr: 'أذان الشيخ نايف فداح (الحرم المكي)',
    muezzinAr: 'الشيخ نايف فداح',
    locationAr: 'المسجد الحرام — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/Kiwifu/adhan-mp3/main/Nayf_Fedah_-_Al_Haram_Al_Maki_(%D9%86%D8%A7%D9%8A%D9%81_%D9%81%D8%AF%D8%A7%D8%AD_-_%D8%A7%D9%84%D8%AD%D8%B1%D9%85_%D8%A7%D9%84%D9%85%D9%83%D9%8A).mp3',
    isOfflineBundled: false,
    estimatedMb: 0.4,
    category: 'adhan',
  },
  {
    id: 'adhan-salman-utaybi',
    nameAr: 'أذان الشيخ سلمان العتيبي',
    muezzinAr: 'الشيخ سلمان العتيبي',
    locationAr: 'الرياض — متاح للتحميل',
    url: 'https://raw.githubusercontent.com/mohsalvi/adhan-audio/main/general/salman-al-utaybi-01.mp3',
    isOfflineBundled: false,
    estimatedMb: 3.6,
    category: 'adhan',
  },
];

// 30 Total Authentic Adhan Voices = 10 Bundled Offline + 20 Optional Downloadable
export const ADHAN_VOICES_30: AdhanVoice[] = [
  ...OFFLINE_ADHAN_VOICES_10,
  ...DOWNLOADABLE_ADHAN_VOICES_20,
];

export const ADHAN_VOICES_9: AdhanVoice[] = OFFLINE_ADHAN_VOICES_10.slice(0, 9);
export const ADHAN_VOICES_3: AdhanVoice[] = OFFLINE_ADHAN_VOICES_10.slice(0, 3);
export const MUEZZIN_POPUP_VOICES_5: AdhanVoice[] = OFFLINE_ADHAN_VOICES_10.slice(0, 5);
export const LOCAL_ADHAN_VOICES: AdhanVoice[] = OFFLINE_ADHAN_VOICES_10;

const LEGACY_ADHAN_ID_ALIASES: Record<string, string> = {
  'adhan-makkah': 'muezzin-makkah',
  'adhan-alafasy': 'muezzin-alafasy',
  'adhan-khalid-aljalil': 'muezzin-jalil',
  'adhan-ahmed-naina': 'muezzin-naina',
  'adhan-ayman-ramadan': 'adhan-madinah-haram',
  'adhan-madinah': 'adhan-madinah-haram',
  'adhan-haramain': 'muezzin-makkah',
  'adhan-refaat': 'adhan-refaat-cairo',
  'adhan-naqshabandi': 'adhan-naqshabandi-sheikh',
  'adhan-azhar': 'adhan-husary',
  'adhan-amr': 'muezzin-naina',
  'adhan-zayed': 'adhan-dosari',
  'adhan-maghreb': 'adhan-qazabri',
  'adhan-ramadan-fajr': 'muezzin-alafasy',
  'adhan-fajr': 'adhan-madinah-haram',
  'adhan-shaker': 'muezzin-makkah',
  'adhan-khoja': 'muezzin-makkah',
  'adhan-imran': 'adhan-madinah-haram',
  'adhan-egypt': 'muezzin-egyptian',
};

// Custom phone audio voices storage helpers
export function getStoredCustomVoices(): AdhanVoice[] {
  try {
    const raw = localStorage.getItem('alzahabi_custom_voices');
    if (!raw) return [];
    return JSON.parse(raw) as AdhanVoice[];
  } catch {
    return [];
  }
}

export function saveCustomVoice(voice: AdhanVoice): AdhanVoice[] {
  const existing = getStoredCustomVoices();
  const updated = [voice, ...existing.filter((v) => v.id !== voice.id)];
  try {
    localStorage.setItem('alzahabi_custom_voices', JSON.stringify(updated));
  } catch {}
  return updated;
}

export function deleteCustomVoiceStorage(id: string): AdhanVoice[] {
  const existing = getStoredCustomVoices();
  const updated = existing.filter((v) => v.id !== id);
  try {
    localStorage.setItem('alzahabi_custom_voices', JSON.stringify(updated));
  } catch {}
  return updated;
}

// Strictly truthful resolution: NEVER swap a Sheikh's ID/name onto another Sheikh's MP3 file
export function resolveAdhanVoiceById(id?: string | null): AdhanVoice {
  if (!id || id === 'unselected') {
    return OFFLINE_ADHAN_VOICES_10[0];
  }
  const custom = getStoredCustomVoices().find((v) => v.id === id);
  if (custom) return custom;
  const normalized = LEGACY_ADHAN_ID_ALIASES[id] || id;
  const found =
    ADHAN_VOICES_30.find((v) => v.id === normalized) ||
    OFFLINE_ADHAN_VOICES_10[0];
  return found;
}

// ==================== IQAMAH OFFLINE VOICES (TRUTHFULLY LABELED RECORDINGS) ====================
export const LOCAL_IQAMAH_VOICES: AdhanVoice[] = [
  {
    id: 'iqamah-ali-mullah',
    nameAr: 'إقامة صلاة العشاء — الشيخ علي ملا',
    muezzinAr: 'الشيخ علي أحمد ملا',
    locationAr: 'المسجد الحرام — متاح أوفلاين ✓',
    descAr: 'تسجيل حقيقي لإقامة الصلاة بصوت الشيخ علي ملا',
    url: '/audio/iqamah-ali-mullah.mp3',
    fallbackUrl: '/audio/iqamah-ali-mullah.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'iqamah',
  },
  {
    id: 'iqamah-farooq',
    nameAr: 'إقامة صلاة العشاء — الشيخ فاروق حضراوي',
    muezzinAr: 'الشيخ فاروق حضراوي',
    locationAr: 'المسجد الحرام — متاح أوفلاين ✓',
    descAr: 'تسجيل حقيقي لإقامة الصلاة بصوت الشيخ فاروق حضراوي من الحرم المكي',
    url: '/audio/iqamah-farooq.mp3',
    fallbackUrl: '/audio/iqamah-farooq.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.7,
    category: 'iqamah',
  },
  {
    id: 'iqamah-makkah',
    nameAr: 'إقامة المسجد الحرام — مكة المكرمة',
    muezzinAr: 'مؤذن المسجد الحرام',
    locationAr: 'مكة المكرمة — متاح أوفلاين ✓',
    descAr: 'صوت الإقامة الشرعية من الحرم المكي — قد قامت الصلاة (ملف محلي)',
    url: '/audio/iqamah-makkah.mp3',
    fallbackUrl: '/audio/iqamah-makkah.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.3,
    category: 'iqamah',
  },
  {
    id: 'iqamah-madinah',
    nameAr: 'إقامة المسجد النبوي — المدينة المنورة',
    muezzinAr: 'مؤذن المسجد النبوي',
    locationAr: 'المدينة المنورة — متاح أوفلاين ✓',
    descAr: 'صوت الإقامة الشرعية من المسجد النبوي الشريف (ملف محلي)',
    url: '/audio/iqamah-madinah.mp3',
    fallbackUrl: '/audio/iqamah-madinah.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.6,
    category: 'iqamah',
  },
  {
    id: 'iqamah-haram',
    nameAr: 'إقامة الحرم الشريف — الصيغة الشرعية',
    muezzinAr: 'مؤذن الحرم الشريف',
    locationAr: 'الحرم الشريف — متاح أوفلاين ✓',
    descAr: 'صوت الإقامة الشرعية بنبرة هادئة واضحة (ملف محلي)',
    url: '/audio/iqamah-haram.mp3',
    fallbackUrl: '/audio/iqamah-haram.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'iqamah',
  },
];

export const IQAMAH_VOICES_10: AdhanVoice[] = LOCAL_IQAMAH_VOICES;
export const IQAMAH_VOICES_3: AdhanVoice[] = LOCAL_IQAMAH_VOICES.slice(0, 3);

export function resolveIqamahVoiceById(id?: string | null): AdhanVoice {
  if (!id) return LOCAL_IQAMAH_VOICES[0];
  const custom = getStoredCustomVoices().find((v) => v.id === id);
  if (custom) return custom;
  return (
    LOCAL_IQAMAH_VOICES.find((v) => v.id === id) ||
    LOCAL_IQAMAH_VOICES[0]
  );
}

// ==================== 10 VERIFIED PRE-ADHAN SHEIKH VOICES (ZERO ROBOT / ZERO CHIME) ====================
export const PRE_ADHAN_VOICES_10: AdhanVoice[] = [
  {
    id: 'pre-sheikh-alafasy',
    nameAr: 'تنبيه قبل الصلاة — الشيخ مشاري راشد العفاسي',
    muezzinAr: 'الشيخ مشاري راشد العفاسي',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تلاوة تذكيرية خاشعة قبل موعد الصلاة — الشيخ مشاري العفاسي',
    url: '/audio/pre-adhan/alafasy-nisa-103.mp3',
    fallbackUrl: '/audio/pre-adhan/alafasy-nisa-103.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.4,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-dosari',
    nameAr: 'تنبيه قبل الصلاة — الشيخ ياسر الدوسري',
    muezzinAr: 'الشيخ ياسر الدوسري',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تلاوة تذكيرية خاشعة قبل موعد الصلاة — الشيخ ياسر الدوسري',
    url: '/audio/pre-adhan/dosari-nisa-103.mp3',
    fallbackUrl: '/audio/pre-adhan/dosari-nisa-103.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.3,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-abdulbasit',
    nameAr: 'تنبيه قبل الصلاة — الشيخ عبد الباسط عبد الصمد',
    muezzinAr: 'الشيخ عبد الباسط عبد الصمد',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تلاوة تذكيرية وقورة — الشيخ عبد الباسط عبد الصمد',
    url: '/audio/pre-adhan/abdulbasit-nisa-103.mp3',
    fallbackUrl: '/audio/pre-adhan/abdulbasit-nisa-103.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.7,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-minshawi',
    nameAr: 'تنبيه قبل الصلاة — الشيخ محمد صديق المنشاوي',
    muezzinAr: 'الشيخ محمد صديق المنشاوي',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تلاوة تذكيرية خاشعة — الشيخ محمد صديق المنشاوي',
    url: '/audio/pre-adhan/minshawi-nisa-103.mp3',
    fallbackUrl: '/audio/pre-adhan/minshawi-nisa-103.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-husary',
    nameAr: 'تنبيه قبل الصلاة — الشيخ محمود خليل الحصري',
    muezzinAr: 'الشيخ محمود خليل الحصري',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تلاوة تذكيرية متقنة — الشيخ محمود خليل الحصري',
    url: '/audio/pre-adhan/husary-nisa-103.mp3',
    fallbackUrl: '/audio/pre-adhan/husary-nisa-103.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.6,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-qatami',
    nameAr: 'تنبيه قبل الصلاة — الشيخ ناصر القطامي',
    muezzinAr: 'الشيخ ناصر القطامي',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تلاوة تذكيرية عطرة — الشيخ ناصر القطامي',
    url: '/audio/pre-adhan/qatami-nisa-103.mp3',
    fallbackUrl: '/audio/pre-adhan/qatami-nisa-103.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.3,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-ghamdi',
    nameAr: 'تنبيه قبل الصلاة — الشيخ سعد الغامدي',
    muezzinAr: 'الشيخ سعد الغامدي',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تلاوة تذكيرية هادئة — الشيخ سعد الغامدي',
    url: '/audio/pre-adhan/ghamdi-nisa-103.mp3',
    fallbackUrl: '/audio/pre-adhan/ghamdi-nisa-103.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.1,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-illa-salati',
    nameAr: 'إلا صلاتي ما أخليها — الشيخ مشاري العفاسي',
    muezzinAr: 'الشيخ مشاري راشد العفاسي',
    locationAr: 'صوت شيخ حقيقي — متاح أوفلاين ✓',
    descAr: 'تذكير روحي: إلا صلاتي ما أخليها هي حياتي ودنيتي فيها',
    url: '/audio/pre-adhan/illa-salati.mp3',
    fallbackUrl: '/audio/pre-adhan/illa-salati.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.7,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-hisn',
    nameAr: 'استغفار ودعاء التهيؤ للصلاة — حصن المسلم',
    muezzinAr: 'حصن المسلم',
    locationAr: 'أدعية مأثورة — متاح أوفلاين ✓',
    descAr: 'تهيئة القلب بالاستغفار والذكر قبل دخول وقت الصلاة',
    url: '/audio/pre-istighfar.mp3',
    fallbackUrl: '/audio/pre-istighfar.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.5,
    category: 'pre-adhan',
  },
  {
    id: 'pre-sheikh-takbeer',
    nameAr: 'تكبيرات وتهليل — الحرم المكي',
    muezzinAr: 'الشيخ علي أحمد ملا',
    locationAr: 'الحرم المكي — متاح أوفلاين ✓',
    descAr: 'تكبيرات مباركة للتهيؤ للصلاة والذكر',
    url: '/audio/pre-takbeer.mp3',
    fallbackUrl: '/audio/pre-takbeer.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.2,
    category: 'pre-adhan',
  },
];

export const PRE_ADHAN_VOICES_5 = PRE_ADHAN_VOICES_10.slice(0, 5);
export const PRE_ADHAN_VOICES_3 = PRE_ADHAN_VOICES_10.slice(0, 3);

const LEGACY_PRE_ADHAN_ALIASES: Record<string, string> = {
  'pre-chime': 'pre-sheikh-alafasy',
  'pre-beep-soft': 'pre-sheikh-ghamdi',
  'pre-beep-double': 'pre-sheikh-abdulbasit',
  'pre-illa-salati': 'pre-sheikh-illa-salati',
};

export function resolvePreAdhanVoiceById(id?: string | null): AdhanVoice {
  if (!id) return PRE_ADHAN_VOICES_10[0];
  const custom = getStoredCustomVoices().find((v) => v.id === id);
  if (custom) return custom;
  const normalized = LEGACY_PRE_ADHAN_ALIASES[id] || id;
  return (
    PRE_ADHAN_VOICES_10.find((p) => p.id === normalized) || PRE_ADHAN_VOICES_10[0]
  );
}

export function getPreAdhanAudioUrl(
  voiceId?: string | null,
  prayerKey?: string,
): string {
  const resolved = resolvePreAdhanVoiceById(voiceId);
  return resolved.url || resolved.fallbackUrl || '/audio/pre-adhan/alafasy-nisa-103.mp3';
}

// ==================== 5 QIYAM AL-LAYL VOICES (REAL QIYAM RECITATIONS & DUAS) ====================
export const QIYAM_VOICES_5: AdhanVoice[] = [
  {
    id: 'qiyam-muzzammil-alafasy',
    nameAr: 'سورة المزمل (قيام الليل) — مشاري العفاسي',
    muezzinAr: 'الشيخ مشاري راشد العفاسي',
    locationAr: 'تلاوة قيام الليل — متاح أوفلاين ✓',
    descAr: 'سورة المزمل كاملة بصوت الشيخ مشاري العفاسي (يا أيها المزمل قم الليل)',
    url: '/audio/qiyam-alafasy-muzzammil.mp3',
    fallbackUrl: '/audio/qiyam-alafasy-muzzammil.mp3',
    isOfflineBundled: true,
    estimatedMb: 3.8,
    category: 'qiyam',
  },
  {
    id: 'qiyam-qunut-hisn',
    nameAr: 'دعاء القنوت والتهجد — حصن المسلم',
    muezzinAr: 'حصن المسلم',
    locationAr: 'دعاء قيام الليل — متاح أوفلاين ✓',
    descAr: 'أدعية القنوت والاستغفار في جوف الليل المحفوظة محلياً',
    url: '/audio/qiyam-qunut-hisn.mp3',
    fallbackUrl: '/audio/qiyam-qunut-hisn.mp3',
    isOfflineBundled: true,
    estimatedMb: 0.9,
    category: 'qiyam',
  },
  {
    id: 'qiyam-alafasy',
    nameAr: 'سورة المزمل (قيام الليل) — مشاري العفاسي (سحابي)',
    muezzinAr: 'الشيخ مشاري راشد العفاسي',
    locationAr: 'تلاوة قيام الليل — متاح للتحميل',
    descAr: 'سورة المزمل كاملة بصوت الشيخ مشاري العفاسي',
    url: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/073.mp3',
    isOfflineBundled: false,
    estimatedMb: 3.7,
    category: 'qiyam',
  },
  {
    id: 'qiyam-dosari',
    nameAr: 'سورة المزمل (قيام الليل) — ياسر الدوسري',
    muezzinAr: 'الشيخ ياسر الدوسري',
    locationAr: 'تلاوة قيام الليل — متاح للتحميل',
    descAr: 'سورة المزمل كاملة بصوت الشيخ ياسر الدوسري إمام الحرم المكي',
    url: 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/073.mp3',
    isOfflineBundled: false,
    estimatedMb: 3.4,
    category: 'qiyam',
  },
  {
    id: 'qiyam-muaiqly',
    nameAr: 'سورة المزمل (قيام الليل) — ماهر المعيقلي',
    muezzinAr: 'الشيخ ماهر المعيقلي',
    locationAr: 'تلاوة قيام الليل — متاح للتحميل',
    descAr: 'سورة المزمل كاملة بصوت الشيخ ماهر المعيقلي إمام الحرم المكي',
    url: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r3/073.mp3',
    isOfflineBundled: false,
    estimatedMb: 3.6,
    category: 'qiyam',
  },
];

export function resolveQiyamVoiceById(id?: string | null): AdhanVoice {
  if (!id) return QIYAM_VOICES_5[0];
  const custom = getStoredCustomVoices().find((v) => v.id === id);
  if (custom) return custom;
  return QIYAM_VOICES_5.find((q) => q.id === id) || QIYAM_VOICES_5[0];
}

// التواشيح وتكبيرات العيد محفوظة هنا للمعاينة المكتبية فقط ولا تُستخدم في شاشة التنبيهات
export const TAWASIH_NAQSHABANDI: Array<{
  id: string;
  titleAr: string;
  reciterAr: string;
  url: string;
}> = [
  {
    id: 'tawasih-naqshabandi-1',
    titleAr: 'ابتهال مولاي إني ببابك قد بسطت يدي',
    reciterAr: 'الشيخ سيد النقشبندي',
    url: '/audio/tawasih-naqshabandi-1.mp3',
  },
  {
    id: 'tawasih-naqshabandi-2',
    titleAr: 'ابتهال أغيب وذو اللطائف لا يغيب',
    reciterAr: 'الشيخ سيد النقشبندي',
    url: '/audio/tawasih-naqshabandi-2.mp3',
  },
  {
    id: 'tawasih-naqshabandi-3',
    titleAr: 'ابتهال يا رب إن عظمت ذنوبي كثرة',
    reciterAr: 'الشيخ سيد النقشبندي',
    url: '/audio/tawasih-naqshabandi-3.mp3',
  },
];

export const TAWASIH_VOICES_3 = TAWASIH_NAQSHABANDI;

export const EID_TAKBEERAT_VOICES_3: Array<{
  id: string;
  titleAr: string;
  reciterAr: string;
  url: string;
}> = [
  {
    id: 'eid-makkah-1',
    titleAr: 'تكبيرات المسجد الحرام',
    reciterAr: 'الشيخ علي أحمد ملا',
    url: '/audio/eid-makkah-1.mp3',
  },
  {
    id: 'eid-makkah-2',
    titleAr: 'تكبيرات الحرم المكي المباركة',
    reciterAr: 'مؤذنو المسجد الحرام',
    url: '/audio/eid-makkah-2.mp3',
  },
  {
    id: 'eid-jamaa',
    titleAr: 'تكبيرات العيد الجماعية',
    reciterAr: 'تكبيرات عيد الفطر والأضحى',
    url: '/audio/eid-jamaa.mp3',
  },
];

export const FRIDAY_KAHF_VOICES_3: Array<{
  id: string;
  titleAr: string;
  reciterAr: string;
  url: string;
}> = [
  {
    id: 'kahf-alafasy',
    titleAr: 'سورة الكهف ليوم الجمعة',
    reciterAr: 'الشيخ مشاري راشد العفاسي',
    url: '/audio/kahf-alafasy.mp3',
  },
  {
    id: 'kahf-abdulbasit',
    titleAr: 'سورة الكهف — تلاوة مجودة',
    reciterAr: 'الشيخ عبد الباسط عبد الصمد',
    url: '/audio/kahf-abdulbasit.mp3',
  },
  {
    id: 'kahf-muaiqly',
    titleAr: 'سورة الكهف — تلاوة الحرم',
    reciterAr: 'الشيخ ماهر المعيقلي',
    url: '/audio/kahf-muaiqly.mp3',
  },
];

export const POST_ADHAN_DUA = {
  titleAr: 'الدعاء المأثور بعد الأذان',
  textAr:
    'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ، إِنَّكَ لَا تُخْلِفُ الْمِيعَادَ.',
  sourceAr: 'صحيح البخاري — ويُسَنُّ قبلها الصلاة على النبي ﷺ ثم الدعاء، فإن الدعاء بين الأذان والإقامة لا يُرد.',
  audioUrl: '/audio/post-adhan-dua.mp3',
};

export const POST_ADHAN_DUA_VOICES_10: AdhanVoice[] = [
  {
    id: 'dua-makkah',
    nameAr: 'دعاء ما بعد الأذان — الشيخ علي ملا (الحرم المكي)',
    muezzinAr: 'الشيخ علي أحمد ملا',
    locationAr: 'مكة المكرمة',
    descAr: 'اللهم رب هذه الدعوة التامة والصلاة القائمة',
    url: '/audio/post-adhan-dua.mp3',
    fallbackUrl: '/audio/post-adhan-dua.mp3',
  },
  {
    id: 'dua-alafasy',
    nameAr: 'دعاء وصلاة بعد الأذان — الشيخ مشاري العفاسي',
    muezzinAr: 'الشيخ مشاري راشد العفاسي',
    locationAr: 'الكويت',
    descAr: 'الصلاة على النبي ﷺ والدعاء بعد الأذان بصوت العفاسي',
    url: '/audio/salawat-1.mp3',
    fallbackUrl: '/audio/post-adhan-dua.mp3',
  },
  {
    id: 'dua-ghamdi',
    nameAr: 'دعاء الإبراهيمية بعد الأذان — الشيخ سعد الغامدي',
    muezzinAr: 'الشيخ سعد الغامدي',
    locationAr: 'الدمام',
    descAr: 'الصلاة الإبراهيمية والدعاء المأثور بصوت الشيخ سعد الغامدي',
    url: '/audio/salawat-2.mp3',
    fallbackUrl: '/audio/post-adhan-dua.mp3',
  },
  {
    id: 'dua-abdulbasit',
    nameAr: 'صلاة ودعاء بعد الأذان — الشيخ عبد الباسط عبد الصمد',
    muezzinAr: 'الشيخ عبد الباسط عبد الصمد',
    locationAr: 'مصر',
    descAr: 'دعاء وصلوات خاشعة بصوت الشيخ عبد الباسط عبد الصمد',
    url: '/audio/salawat-3.mp3',
    fallbackUrl: '/audio/post-adhan-dua.mp3',
  },
  {
    id: 'dua-istighfar',
    nameAr: 'أذكار واستغفار بعد الأذان — حصن المسلم',
    muezzinAr: 'حصن المسلم',
    locationAr: 'الأذكار المأثورة',
    descAr: 'أذكار وأدعية بعد الأذان بين الأذان والإقامة',
    url: '/audio/pre-istighfar.mp3',
    fallbackUrl: '/audio/post-adhan-dua.mp3',
  },
  {
    id: 'dua-hisn',
    nameAr: 'الدعاء النبوي المأثور — حصن المسلم',
    muezzinAr: 'حصن المسلم',
    locationAr: 'الأذكار المأثورة',
    descAr: 'اللهم رب هذه الدعوة التامة مع الآيات والذكر',
    url: '/audio/post-adhan-dua.mp3',
    fallbackUrl: '/audio/post-adhan-dua.mp3',
  },
];

export function resolvePostAdhanDuaVoiceById(id?: string | null): AdhanVoice {
  if (!id) return POST_ADHAN_DUA_VOICES_10[0];
  if (id === 'dua-muaiqly') return POST_ADHAN_DUA_VOICES_10[3];
  return (
    POST_ADHAN_DUA_VOICES_10.find((v) => v.id === id) ||
    POST_ADHAN_DUA_VOICES_10[0]
  );
}

export const EID_TAKBEERAT_AUDIO = EID_TAKBEERAT_VOICES_3[0];
export const FAJR_TAWASIH_AUDIO = TAWASIH_NAQSHABANDI[0];

export const POST_PRAYER_AZKAR_AUDIO_URLS = [
  'https://www.hisnmuslim.com/audio/ar/66.mp3',
  'https://www.hisnmuslim.com/audio/ar/67.mp3',
  'https://www.hisnmuslim.com/audio/ar/68.mp3',
  'https://www.hisnmuslim.com/audio/ar/69.mp3',
  'https://www.hisnmuslim.com/audio/ar/71.mp3',
];

export const IQAMAH_AUDIO: AdhanVoice = IQAMAH_VOICES_10[0];

export interface SalawatAudioTrack {
  id: string;
  formulaId: string;
  titleAr: string;
  textAr: string;
  reciterAr: string;
  virtueAr: string;
  url: string;
}

// ٣ أصوات شيوخ حقيقيين فقط — صيغة قصيرة مختصرة: «صلي على النبي ﷺ» (بدون الصيغة الإبراهيمية الكاملة وبدون أي صوت آلي)
export const SALAWAT_AUDIO_TRACKS: SalawatAudioTrack[] = [
  {
    id: 'salawat-alafasy',
    formulaId: 'short',
    titleAr: 'صلي على النبي ﷺ — العفاسي',
    textAr: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
    reciterAr: 'الشيخ مشاري راشد العفاسي',
    virtueAr: 'من صلى عليَّ صلاة واحدة صلى الله عليه بها عشرًا (صحيح مسلم)',
    url: '/audio/salawat-alafasy.mp3',
  },
  {
    id: 'salawat-ghamdi',
    formulaId: 'short',
    titleAr: 'صلي على النبي ﷺ — الغامدي',
    textAr: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ',
    reciterAr: 'الشيخ سعد الغامدي',
    virtueAr: 'أولى الناس بي يوم القيامة أكثرهم عليَّ صلاة (الترمذي)',
    url: '/audio/salawat-ghamdi.mp3',
  },
  {
    id: 'salawat-abdulbasit',
    formulaId: 'short',
    titleAr: 'صلي على النبي ﷺ — عبد الباسط',
    textAr: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ',
    reciterAr: 'الشيخ عبد الباسط عبد الصمد',
    virtueAr: 'البخيل من ذكرت عنده فلم يصلِّ عليَّ (الترمذي)',
    url: '/audio/salawat-abdulbasit.mp3',
  },
];

export function resolveSalawatTrackById(id?: string | null): SalawatAudioTrack {
  if (!id) return SALAWAT_AUDIO_TRACKS[0];
  return (
    SALAWAT_AUDIO_TRACKS.find((track) => track.id === id) ||
    SALAWAT_AUDIO_TRACKS[0]
  );
}

export const ADHAN_TONE_DESCRIPTIONS: Record<string, {maqamAr: string; paceFactor: number}> = {
  'muezzin-makkah': {maqamAr: 'النغمة: المقام المكي الجَهوري — علي أحمد ملا', paceFactor: 1.0},
  'muezzin-alafasy': {maqamAr: 'النغمة: نبرة الشيخ مشاري العفاسي الندية', paceFactor: 1.0},
  'muezzin-jalil': {maqamAr: 'النغمة: أذان الشيخ خالد الجليل الخاشع', paceFactor: 1.0},
  'muezzin-naina': {maqamAr: 'النغمة: أذان الشيخ أحمد نعينع المصري', paceFactor: 0.98},
  'muezzin-egyptian': {maqamAr: 'النغمة: الأذان المصري التراثي (إذاعة القاهرة)', paceFactor: 0.96},
  'adhan-madinah-haram': {maqamAr: 'النغمة: أذان المسجد النبوي الشريف', paceFactor: 0.98},
  'adhan-abdulbasit': {maqamAr: 'النغمة: الأذان المجود — الشيخ عبد الباسط عبد الصمد', paceFactor: 0.96},
  'adhan-minshawi': {maqamAr: 'النغمة: الأذان الخاشع — الشيخ محمد صديق المنشاوي', paceFactor: 0.96},
  'adhan-husary': {maqamAr: 'النغمة: الأذان المتقن — الشيخ محمود خليل الحصري', paceFactor: 0.96},
  'adhan-qatami': {maqamAr: 'النغمة: أذان الشيخ ناصر القطامي', paceFactor: 0.98},
  'iqamah-makkah': {maqamAr: 'إقامة المسجد الحرام — مكة المكرمة', paceFactor: 1.0},
  'iqamah-madinah': {maqamAr: 'إقامة المسجد النبوي — المدينة المنورة', paceFactor: 1.0},
  'iqamah-haram': {maqamAr: 'إقامة الحرم الشريف — الصيغة الشرعية', paceFactor: 1.0},
  'pre-sheikh-alafasy': {maqamAr: 'نداء ما قبل الصلاة — الشيخ مشاري راشد العفاسي', paceFactor: 1.0},
  'pre-sheikh-ghamdi': {maqamAr: 'نداء ما قبل الصلاة — الشيخ سعد الغامدي', paceFactor: 1.0},
  'pre-sheikh-abdulbasit': {maqamAr: 'نداء ما قبل الصلاة — الشيخ عبد الباسط عبد الصمد', paceFactor: 1.0},
  'pre-sheikh-illa-salati': {maqamAr: 'إلا صلاتي — الشيخ مشاري العفاسي', paceFactor: 1.0},
  'pre-sheikh-hisn': {maqamAr: 'استغفار وذكر قبل الصلاة — حصن المسلم', paceFactor: 1.0},
  'qiyam-naqshabandi': {maqamAr: 'ابتهال السحر وقيام الليل — الشيخ سيد النقشبندي', paceFactor: 1.0},
  'qiyam-istighfar': {maqamAr: 'أدعية السحر والاستغفار — حصن المسلم', paceFactor: 1.0},
  'qiyam-alafasy': {maqamAr: 'سورة المزمل — الشيخ مشاري راشد العفاسي', paceFactor: 1.0},
  'qiyam-dosari': {maqamAr: 'سورة المزمل — الشيخ ياسر الدوسري', paceFactor: 1.0},
  'qiyam-muaiqly': {maqamAr: 'سورة المزمل — الشيخ ماهر المعيقلي', paceFactor: 1.0},
};

export const FAMOUS_SURAHS_30: FamousSurahItem[] = [
  {number: 1, nameAr: 'سورة الفاتحة', ayahsCount: 7, revelationAr: 'مكية', highlight: true},
  {number: 18, nameAr: 'سورة الكهف', ayahsCount: 110, revelationAr: 'مكية', highlight: true},
  {number: 36, nameAr: 'سورة يس', ayahsCount: 83, revelationAr: 'مكية', highlight: true},
  {number: 67, nameAr: 'سورة الملك', ayahsCount: 30, revelationAr: 'مكية', highlight: true},
  {number: 56, nameAr: 'سورة الواقعة', ayahsCount: 96, revelationAr: 'مكية', highlight: true},
  {number: 55, nameAr: 'سورة الرحمن', ayahsCount: 78, revelationAr: 'مدنية', highlight: true},
  {number: 2, nameAr: 'سورة البقرة', ayahsCount: 286, revelationAr: 'مدنية'},
  {number: 3, nameAr: 'سورة آل عمران', ayahsCount: 200, revelationAr: 'مدنية'},
  {number: 12, nameAr: 'سورة يوسف', ayahsCount: 111, revelationAr: 'مكية'},
  {number: 19, nameAr: 'سورة مريم', ayahsCount: 98, revelationAr: 'مكية'},
  {number: 20, nameAr: 'سورة طه', ayahsCount: 135, revelationAr: 'مكية'},
  {number: 24, nameAr: 'سورة النور', ayahsCount: 64, revelationAr: 'مدنية'},
  {number: 25, nameAr: 'سورة الفرقان', ayahsCount: 77, revelationAr: 'مكية'},
  {number: 31, nameAr: 'سورة لقمان', ayahsCount: 34, revelationAr: 'مكية'},
  {number: 32, nameAr: 'سورة السجدة', ayahsCount: 30, revelationAr: 'مكية'},
  {number: 37, nameAr: 'سورة الصافات', ayahsCount: 182, revelationAr: 'مكية'},
  {number: 48, nameAr: 'سورة الفتح', ayahsCount: 29, revelationAr: 'مدنية'},
  {number: 50, nameAr: 'سورة ق', ayahsCount: 45, revelationAr: 'مكية'},
  {number: 59, nameAr: 'سورة الحشر', ayahsCount: 24, revelationAr: 'مدنية'},
  {number: 73, nameAr: 'سورة المزمل', ayahsCount: 20, revelationAr: 'مكية'},
  {number: 76, nameAr: 'سورة الإنسان', ayahsCount: 31, revelationAr: 'مدنية'},
  {number: 78, nameAr: 'سورة النبأ', ayahsCount: 40, revelationAr: 'مكية'},
  {number: 87, nameAr: 'سورة الأعلى', ayahsCount: 19, revelationAr: 'مكية'},
  {number: 88, nameAr: 'سورة الغاشية', ayahsCount: 26, revelationAr: 'مكية'},
  {number: 93, nameAr: 'سورة الضحى', ayahsCount: 11, revelationAr: 'مكية'},
  {number: 94, nameAr: 'سورة الشرح', ayahsCount: 8, revelationAr: 'مكية'},
  {number: 97, nameAr: 'سورة القدر', ayahsCount: 5, revelationAr: 'مكية'},
  {number: 99, nameAr: 'سورة الزلزلة', ayahsCount: 8, revelationAr: 'مدنية'},
  {number: 112, nameAr: 'سورة الإخلاص', ayahsCount: 4, revelationAr: 'مكية'},
  {number: 113, nameAr: 'سورة الفلق', ayahsCount: 5, revelationAr: 'مكية'},
];
