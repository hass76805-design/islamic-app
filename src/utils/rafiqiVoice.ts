import {readAudioBlobFromIdb, saveAudioBlobToIdb} from './offlineDb';

const ttsObjectUrlCache = new Map<string, string>();
const inflightTtsRequests = new Map<string, Promise<string | null>>();

export const STARTUP_DUA_TEXT =
  'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ، اللَّهُمَّ افْتَحْ لَنَا أَبْوَابَ رَحْمَتِكَ، وَبَارِكْ لَنَا فِي يَوْمِنَا هَذَا، وَاجْعَلِ الْقُرْآنَ الْعَظِيمَ رَبِيعَ قُلُوبِنَا وَنُورَ صُدُورِنَا وَجَلَاءَ أَحْزَانِنَا.';

export const SPLASH_QURAN_LIGHT_DUA_TEXT =
  'اللَّهُمَّ اجْعَلِ الْقُرْآنَ نُورَ صُدُورِنَا';

function getTtsCacheKey(text: string, sheikhId?: string): string {
  const prefix = sheikhId ? `sheikh-voice-${sheikhId}-v1` : 'rafiqi-sheikh-tts-v1';
  return `${prefix}:${text.trim()}`;
}

export async function readCachedSheikhAudioObjectUrl(
  text: string,
  sheikhId?: string,
): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const cacheKey = getTtsCacheKey(trimmed, sheikhId);
  if (ttsObjectUrlCache.has(cacheKey)) {
    return ttsObjectUrlCache.get(cacheKey)!;
  }
  try {
    const existingBlob = await readAudioBlobFromIdb(cacheKey);
    if (existingBlob && existingBlob.size > 0) {
      const objUrl = URL.createObjectURL(existingBlob);
      ttsObjectUrlCache.set(cacheKey, objUrl);
      return objUrl;
    }
  } catch {
    // ignore IndexedDB error
  }
  return null;
}

function base64ToWavBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], {type: mimeType});
}

/**
 * Resolves a playable ObjectURL containing a real human Sheikh voice (WAV)
 * from IndexedDB (offline-first) or generates and persists it via /api/rafiqi-tts.
 */
export async function resolveSheikhHumanVoiceUrl(
  text: string,
  sheikhId?: string,
  sheikhName?: string,
): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const cacheKey = getTtsCacheKey(trimmed, sheikhId);

  if (ttsObjectUrlCache.has(cacheKey)) {
    return ttsObjectUrlCache.get(cacheKey)!;
  }

  const inflight = inflightTtsRequests.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const task = (async (): Promise<string | null> => {
    try {
      const existingBlob = await readAudioBlobFromIdb(cacheKey);
      if (existingBlob && existingBlob.size > 0) {
        const objUrl = URL.createObjectURL(existingBlob);
        ttsObjectUrlCache.set(cacheKey, objUrl);
        return objUrl;
      }
    } catch {
      // ignore IndexedDB read error
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return null;
    }

    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 14000);
      const res = await fetch('/api/rafiqi-tts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: controller.signal,
        body: JSON.stringify({
          text: trimmed,
          ...(sheikhId ? {sheikhId} : {}),
          ...(sheikhName ? {sheikhName} : {}),
        }),
      });
      window.clearTimeout(timer);
      if (!res.ok) return null;
      const data = (await res.json()) as {
        ok?: boolean;
        audioBase64?: string;
        mimeType?: string;
      };
      if (!data?.ok || !data.audioBase64) return null;

      const blob = base64ToWavBlob(
        data.audioBase64,
        data.mimeType || 'audio/wav',
      );
      if (blob.size === 0) return null;

      await saveAudioBlobToIdb(cacheKey, blob);
      const objUrl = URL.createObjectURL(blob);
      ttsObjectUrlCache.set(cacheKey, objUrl);
      return objUrl;
    } catch {
      return null;
    }
  })();

  inflightTtsRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inflightTtsRequests.delete(cacheKey);
  }
}

/**
 * Pre-warms the startup opening Dua human voice into IndexedDB so subsequent launches
 * play it instantaneously even completely offline.
 */
export async function prewarmStartupDuaVoiceOffline(): Promise<string | null> {
  return resolveSheikhHumanVoiceUrl(SPLASH_QURAN_LIGHT_DUA_TEXT);
}

export type RafiqiSearchCategory =
  | 'all'
  | 'hadith'
  | 'fatwa'
  | 'quran'
  | 'video';

export interface RafiqiExternalLink {
  title: string;
  url: string;
}

export interface RafiqiSearchResult {
  query: string;
  isReligious?: boolean;
  titleAr: string;
  categoryAr: string;
  answerAr: string;
  referenceTextAr: string;
  referenceSourceAr: string;
  spokenSummaryAr: string;
  sourceLinks: RafiqiExternalLink[];
  videoLinks: RafiqiExternalLink[];
  cachedAt?: number;
}

const RAFIQI_SEARCH_CACHE_KEY = 'alzahabi_rafiqi_search_cache_v1';

export function readCachedRafiqiSearches(): RafiqiSearchResult[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RAFIQI_SEARCH_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RafiqiSearchResult[]) : [];
  } catch {
    return [];
  }
}

function saveRafiqiSearchToCache(entry: RafiqiSearchResult) {
  if (typeof window === 'undefined' || entry.isReligious === false) return;
  try {
    const existing = readCachedRafiqiSearches().filter(
      (item) => item.query.trim() !== entry.query.trim(),
    );
    const updated = [{...entry, cachedAt: Date.now()}, ...existing].slice(0, 25);
    window.localStorage.setItem(
      RAFIQI_SEARCH_CACHE_KEY,
      JSON.stringify(updated),
    );
  } catch {
    // ignore storage limits
  }
}

const NON_RELIGIOUS_TOPICS =
  /(?:كورة|ماتش|مباراة|برشلونة|ريال مدريد|أهلي|زمالك|فيلم|مسلسل|أغنية|اغاني|مهرجان|برمجة|كود|بايثون|جافا|ببجي|فري فاير|عملات|دولار|بورصة|طبخ|وصفة|مكرونة|سيارة|عربية|هاتف|موبايل)/i;

const OFFLINE_ISLAMIC_KB: Array<{
  keywords: RegExp;
  entry: Omit<RafiqiSearchResult, 'query'>;
}> = [
  {
    keywords: /(?:صلاة|الصلاة|تارك|الفجر|الظهر|العصر|المغرب|العشاء|ركعات)/i,
    entry: {
      isReligious: true,
      titleAr: 'فضل الصلاة وأحكامها الأساسية',
      categoryAr: 'فقه العبادات',
      referenceTextAr:
        '«رَأْسُ الْأَمْرِ الْإِسْلَامُ، وَعَمُودُهُ الصَّلَاةُ»',
      referenceSourceAr: 'رواه الترمذي وصححه',
      answerAr:
        'الصلاة عمود الدين وأول ما يُحاسب عليه العبد يوم القيامة. تُؤدّى خمس مرات في اليوم والليلة: الفجر ركعتان، والظهر أربع ركعات، والعصر أربع ركعات، والمغرب ثلاث ركعات، والعشاء أربع ركعات، ويجب أداؤها بطهارة وخشوع واستقبال القبلة.',
      spokenSummaryAr:
        'الصلاة عمود الدين وأول ما يحاسب عليه العبد يوم القيامة، وهي خمس صلوات مفروضة في اليوم والليلة: الفجر والظهر والعصر والمغرب والعشاء.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:وضوء|الوضوء|طهارة|غسل|نواقض)/i,
    entry: {
      isReligious: true,
      titleAr: 'فرائض الوضوء ونواقضه',
      categoryAr: 'الطهارة والوضوء',
      referenceTextAr:
        '﴿يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا قُمْتُمْ إِلَى الصَّلَاةِ فَاغْسِلُوا وُجُوهَكُمْ وَأَيْدِيَكُمْ إِلَى الْمَرَافِقِ وَامْسَحُوا بِرُءُوسِكُمْ وَأَرْجُلَكُمْ إِلَى الْكَعْبَيْنِ﴾',
      referenceSourceAr: 'سورة المائدة: 6',
      answerAr:
        'فرائض الوضوء: النية، وغسل الوجه، وغسل اليدين إلى المرفقين، ومسح الرأس، وغسل الرجلين إلى الكعبين، والترتيب والموالاة. ومن نواقضه: الخارج من السبيلين، والنوم العميق المستغرق، وزوال العقل.',
      spokenSummaryAr:
        'فرائض الوضوء النية وغسل الوجه واليدين إلى المرفقين ومسح الرأس وغسل الرجلين إلى الكعبين بالترتيب والموالاة.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:صيام|الصيام|رمضان|صوم|إفطار|سحور)/i,
    entry: {
      isReligious: true,
      titleAr: 'فضل الصيام وأركانه',
      categoryAr: 'فقه الصيام',
      referenceTextAr:
        '«مَنْ صَامَ رَمَضَانَ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ»',
      referenceSourceAr: 'متفق عليه',
      answerAr:
        'ركنا الصيام الأساسيان هما: تبييت النية من الليل لصيام الفريضة، والإمساك عن المفطرات من طلوع الفجر الصادق حتى غروب الشمس، مع الإكثار من تلاوة القرآن والدعاء والصدقة.',
      spokenSummaryAr:
        'أركان الصيام هما النية والإمساك عن المفطرات من طلوع الفجر حتى غروب الشمس، ومن صام رمضان إيماناً واحتساباً غفر له ما تقدم من ذنبه.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:توبة|التوبة|استغفار|استغفر|ذنب|معصية|يغفر)/i,
    entry: {
      isReligious: true,
      titleAr: 'شروط التوبة النصوح وبشرى المغفرة',
      categoryAr: 'التزكية والتوبة',
      referenceTextAr:
        '﴿قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا عَلَىٰ أَنفُسِهِمْ لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ ۚ إِنَّ اللَّهَ يَغْفِرُ الذُّنُوبَ جَمِيعًا﴾',
      referenceSourceAr: 'سورة الزمر: 53',
      answerAr:
        'للتوبة النصوح ثلاثة شروط: الإقلاع عن الذنب فورًا، والندم الصادق على فعله، والعزم الأكيد على عدم العودة إليه، وإن كان في حق مخلوق فيُرد إليه حقه أو يُستحل منه.',
      spokenSummaryAr:
        'للتوبة الصادقة ثلاثة شروط: الإقلاع عن الذنب، والندم عليه، والعزم على عدم العودة إليه، والله يغفر الذنوب جميعاً للتائبين.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:استخارة|الاستخارة|دعاء الاستخارة)/i,
    entry: {
      isReligious: true,
      titleAr: 'كيفية صلاة الاستخارة ودعاؤها',
      categoryAr: 'الأدعية والسنن',
      referenceTextAr:
        '«إِذَا هَمَّ أَحَدُكُمْ بِالأَمْرِ فَلْيَرْكَعْ رَكْعَتَيْنِ مِنْ غَيْرِ الفَرِيضَةِ ثُمَّ لِيَقُلْ: اللَّهُمَّ إِنِّي أَسْتَخِيرُكَ بِعِلْمِكَ...»',
      referenceSourceAr: 'رواه البخاري',
      answerAr:
        'تُصلى ركعتين نافلة من غير الفريضة، وبعد التسليم (أو قبله) يُقرأ دعاء الاستخارة المعروف وتسمى حاجتك، ثم تمضي في الأمر متوكلاً على الله فإن كان خيرًا يسّره الله لك.',
      spokenSummaryAr:
        'صلاة الاستخارة ركعتان من غير الفريضة ثم تدعو بدعاء الاستخارة: اللهم إني أستخيرك بعلمك وتتوكل على الله.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:صبر|الصبر|هم|حزن|كرب|ابتلاء|ضيق|رزق|دعاء)/i,
    entry: {
      isReligious: true,
      titleAr: 'تيسير الكرب والفرج بالصبر والذكر',
      categoryAr: 'الرقائق والأدعية',
      referenceTextAr:
        '﴿وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا ۝ وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ﴾',
      referenceSourceAr: 'سورة الطلاق: 2-3',
      answerAr:
        'من أعظم مفاتيح الفرج وتفريج الهموم: لزوم الاستغفار، والإكثار من الصلاة على النبي ﷺ، وقول: «لا إله إلا أنت سبحانك إني كنت من الظالمين»، مع الرضا بقضاء الله وحسن التوكل عليه.',
      spokenSummaryAr:
        'من أعظم أسباب الفرج وزوال الهم الإكثار من الاستغفار والصلاة على النبي صلى الله عليه وسلم ودعاء يونس عليه السلام: لا إله إلا أنت سبحانك إني كنت من الظالمين.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:والدين|بر|الأم|الأب|أمي|أبي|عقوق)/i,
    entry: {
      isReligious: true,
      titleAr: 'فضل بر الوالدين ومنزلته في الإسلام',
      categoryAr: 'الأخلاق والآداب',
      referenceTextAr:
        '﴿وَقَضَىٰ رَبُّكَ أَلَّا تَعْبُدُوا إِلَّا إِيَّاهُ وَبِالْوَالِدَيْنِ إِحْسَانًا﴾',
      referenceSourceAr: 'سورة الإسراء: 23',
      answerAr:
        'جعل الله بر الوالدين بعد توحيده مباشرة، ويكون بطاعتهما في غير معصية، ولين الكلام معهما، والدعاء لهما أحياءً وأمواتًا، وصلة رحمهما، وهو من أحب الأعمال إلى الله وأعظم أسباب البركة.',
      spokenSummaryAr:
        'بر الوالدين قرنه الله بتوحيده وهو من أحب الأعمال إليه، ويكون بالإحسان إليهما ولين القول والدعاء لهما في حياتهما وبعد مماتهما.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:زكاة|الزكاة|صدقة|الصدقة)/i,
    entry: {
      isReligious: true,
      titleAr: 'الزكاة والصدقة وبركة المال',
      categoryAr: 'فقه المعاملات والزكاة',
      referenceTextAr:
        '«مَا نَقَصَتْ صَدَقَةٌ مِنْ مَالٍ»',
      referenceSourceAr: 'رواه مسلم',
      answerAr:
        'الزكاة ركن من أركان الإسلام تجب في المال الذي بلغ النصاب وحال عليه الحول بنسبة ٢.٥٪ (ربع العشر)، وتُصرف في مصارفها الثمانية. أما الصدقة فبابها مفتوح في كل وقت وتطفئ الخطيئة وتبارك في الرزق.',
      spokenSummaryAr:
        'الزكاة واجبة في المال الذي بلغ النصاب وحال عليه الحول بمقدار ربع العشر، والصدقة باب واسع للبركة وتكفير الخطايا.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
  {
    keywords: /(?:نبي|محمد|سيرة|صلي|الصلاة على النبي|الشفيع)/i,
    entry: {
      isReligious: true,
      titleAr: 'فضل الصلاة على النبي محمد ﷺ',
      categoryAr: 'السيرة والذكر',
      referenceTextAr:
        '«مَنْ صَلَّى عَلَيَّ صَلَاةً صَلَّى اللَّهُ عَلَيْهِ بِهَا عَشْرًا»',
      referenceSourceAr: 'رواه مسلم',
      answerAr:
        'الإكثار من الصلاة والسلام على رسول الله ﷺ سبب لمضاعفة الحسنات، وتفريج الهموم، وغفران الذنوب، ونيل شفاعته يوم القيامة، ويُتأكد فضلها يوم الجمعة وعند ذكر اسمه ﷺ.',
      spokenSummaryAr:
        'من صلى على النبي صلى الله عليه وسلم صلاة واحدة صلى الله عليه بها عشراً، وهي سبب لمغفرة الذنوب وتفريج الهموم.',
      sourceLinks: [],
      videoLinks: [],
    },
  },
];

function buildOfflineIslamicFallbackAnswer(
  query: string,
): RafiqiSearchResult {
  if (NON_RELIGIOUS_TOPICS.test(query)) {
    return {
      query,
      isReligious: false,
      titleAr: 'البحث مخصص للعلوم الدينية فقط',
      categoryAr: 'تنبيه لطيف',
      referenceTextAr: '',
      referenceSourceAr: '',
      answerAr:
        'أنا رفيقي الديني فقط — يسعدني أن أجيبك عن القرآن الكريم، التفسير، الحديث الشريف، الفقه، الأذكار، وسير الأنبياء عليهم السلام.',
      spokenSummaryAr:
        'أنا مخصص للأسئلة الدينية والشرعية فقط، اسألني عن القرآن أو الحديث أو الفقه والأذكار.',
      sourceLinks: [],
      videoLinks: [],
    };
  }

  for (const item of OFFLINE_ISLAMIC_KB) {
    if (item.keywords.test(query)) {
      return {query, ...item.entry};
    }
  }

  return {
    query,
    isReligious: true,
    titleAr: `إجابة دينية مبدئية حول: ${query}`,
    categoryAr: 'المعرفة الإسلامية المحلية',
    referenceTextAr:
      '﴿فَاسْأَلُوا أَهْلَ الذِّكْرِ إِن كُنتُمْ لَا تَعْلَمُونَ﴾',
    referenceSourceAr: 'سورة النحل: 43',
    answerAr: `سؤالك «${query}» موضوع ديني مبارك. يمكنك مراجعة المصحف الشريف والتفسير (الميسر والسعدي)، أو قسم صحيح البخاري، أو الأذكار اليومية المتاحة بالكامل على جهازك الآن. وعند فتح أي فتوى أو بحث جديد أثناء توفر الشبكة يُحفظ تلقائيًا للرجوع إليه لاحقًا.`,
    spokenSummaryAr: `سؤالك حول ${query} موضوع ديني مبارك، ويمكنك تصفح القرآن والتفسير وصحيح البخاري والأذكار الموجودة بالكامل داخل التطبيق في أي وقت.`,
    sourceLinks: [],
    videoLinks: [],
  };
}

export async function searchRafiqiIslamicKnowledge(
  query: string,
  category: RafiqiSearchCategory = 'all',
): Promise<RafiqiSearchResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const cached = readCachedRafiqiSearches().find(
    (item) =>
      item.query.trim().toLowerCase() === trimmed.toLowerCase() ||
      item.titleAr.trim().toLowerCase().includes(trimmed.toLowerCase()),
  );
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return cached || buildOfflineIslamicFallbackAnswer(trimmed);
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16000);
    const res = await fetch('/api/rafiqi-search', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: controller.signal,
      body: JSON.stringify({query: trimmed, category}),
    });
    window.clearTimeout(timer);
    if (!res.ok) return cached || buildOfflineIslamicFallbackAnswer(trimmed);
    const data = (await res.json()) as {
      ok?: boolean;
      result?: RafiqiSearchResult;
    };
    if (!data?.ok || !data.result) {
      return cached || buildOfflineIslamicFallbackAnswer(trimmed);
    }
    saveRafiqiSearchToCache(data.result);
    return data.result;
  } catch {
    return cached || buildOfflineIslamicFallbackAnswer(trimmed);
  }
}
