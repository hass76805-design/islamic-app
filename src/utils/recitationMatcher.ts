export interface AyahWordToken {
  raw: string;
  norm: string;
  hamzaNorm: string;
  altVariants: string[];
}

const UTHMANI_TAJWEED_MARKS =
  /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640\uFEFF]/g;

// Keep Hamza (أ إ آ ء ؤ ئ) intact; convert Hamzat Wasl (ٱ) to ا; handle dagger alif (\u0670)
export function stripTashkeelKeepHamza(text: string): string {
  return text
    .replace(UTHMANI_TAJWEED_MARKS, '')
    .replace(/\u0670/g, 'ا')
    .replace(/ٱ/g, 'ا')
    .replace(/[^\u0621-\u064A]/g, '')
    .trim();
}

export function normalizeQuranWord(text: string): string {
  return stripTashkeelKeepHamza(text)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

/**
 * Generates standard Arabic orthographic equivalents for Uthmani Mushaf script
 * while preserving EVERY Hamza (أ إ آ ء ؤ ئ) and EVERY Madd/Tajweed consonant strictly.
 */
function buildUthmaniHamzaVariants(rawWord: string): string[] {
  const noMarks = rawWord.replace(UTHMANI_TAJWEED_MARKS, '');
  const startsWithNonAlifLamWasl = /^ٱ(?!ل)/.test(noMarks);
  const cleaned = noMarks.replace(/ٱ/g, 'ا');
  const variants = new Set<string>();

  const toPureLetters = (s: string) =>
    s.replace(/[^\u0621-\u064A]/g, '').trim();

  // 1) With dagger-alif realized as 'ا' (e.g. مَٰلِكِ -> مالك, ٱلْكِتَٰبُ -> الكتاب)
  const vDaggerAsAlif = toPureLetters(cleaned.replace(/\u0670/g, 'ا'));
  if (vDaggerAsAlif) variants.add(vDaggerAsAlif);

  // 2) With dagger-alif omitted as in modern Arabic (e.g. ٱلرَّحْمَٰنِ -> الرحمن, ذَٰلِكَ -> ذلك, هَٰذَا -> هذا, أُو۟لَٰٓئِكَ -> أولئك)
  const vDaggerOmitted = toPureLetters(cleaned.replace(/\u0670/g, ''));
  if (vDaggerOmitted) variants.add(vDaggerOmitted);

  // 3) Uthmani Waw+Dagger-Alif -> Alif (e.g. ٱلصَّلَوٰةَ -> الصلاة, ٱلزَّكَوٰةَ -> الزكاة, ٱلْحَيَوٰةَ -> الحياة)
  const vWawAlif = toPureLetters(
    cleaned.replace(/و\u0670/g, 'ا').replace(/\u0670/g, ''),
  );
  if (vWawAlif) variants.add(vWawAlif);

  // 4) Uthmani Ya-Maqsurah + Dagger-Alif -> ا or ى (e.g. عَلَىٰ -> على, مُوسَىٰ -> موسى)
  const vYaDagger = toPureLetters(
    cleaned.replace(/ى\u0670/g, 'ى').replace(/\u0670/g, ''),
  );
  if (vYaDagger) variants.add(vYaDagger);

  // 5) Uthmani Separate Hamza+Alif (ءا) -> آ (e.g. بِٱلْءَاخِرَةِ -> بالآخرة, ءَامَنَ -> آمن)
  for (const existing of Array.from(variants)) {
    if (existing.includes('ءا')) {
      variants.add(existing.replace(/ءا/g, 'آ'));
    }
    if (existing.endsWith('ة')) {
      variants.add(existing.slice(0, -1) + 'ه');
    }
    if (existing.includes('ى')) {
      variants.add(existing.replace(/ى/g, 'ي'));
    }
    if (startsWithNonAlifLamWasl && existing.startsWith('ا')) {
      variants.add('إ' + existing.slice(1));
      variants.add('أ' + existing.slice(1));
    }
  }

  // 6) Special Uthmani Muqatta'at (الم، المص، المر، كهيعص، يس، طه، حم، ق، ص، ن)
  const pure = toPureLetters(cleaned.replace(/\u0670/g, ''));
  if (pure === 'الم') {
    variants.add('ألم');
    variants.add('الم');
  } else if (pure === 'المر') {
    variants.add('ألمر');
  } else if (pure === 'المص') {
    variants.add('ألمص');
  }

  return Array.from(variants);
}

export function tokenizeArabicAyah(ayahText: string): AyahWordToken[] {
  return ayahText
    .split(/\s+/)
    .map((raw) => {
      const altVariants = buildUthmaniHamzaVariants(raw);
      return {
        raw,
        norm: normalizeQuranWord(raw),
        hamzaNorm: altVariants[0] || stripTashkeelKeepHamza(raw),
        altVariants,
      };
    })
    .filter((w) => w.norm.length > 0);
}

const HAMZA_SET = new Set(['أ', 'إ', 'آ', 'ء', 'ؤ', 'ئ']);
const TAFKHEEM_PAIRS = new Set([
  'س:ص',
  'ص:س',
  'ت:ط',
  'ط:ت',
  'د:ض',
  'ض:د',
  'ذ:ظ',
  'ظ:ذ',
]);
const INTERDENTAL_PAIRS = new Set([
  'ث:س',
  'س:ث',
  'ذ:ز',
  'ز:ذ',
  'ظ:ز',
  'ز:ظ',
]);
const MAKHARIJ_PAIRS = new Set([
  'ح:ه',
  'ه:ح',
  'ق:ك',
  'ك:ق',
  'ع:ا',
  'ا:ع',
  'ع:أ',
  'أ:ع',
  'غ:خ',
  'خ:غ',
]);

function classifyTajweedMismatch(sc: string, ec: string): string {
  const pair = `${sc}:${ec}`;
  if (HAMZA_SET.has(ec) || HAMZA_SET.has(sc)) {
    return `خطأ في الهمزة: نُطِق «${sc || 'بدون همزة'}» والصحيح «${ec}»`;
  }
  if (TAFKHEEM_PAIRS.has(pair)) {
    return `خطأ تجويد (التفخيم والترقيق): نُطِق «${sc}» والصحيح «${ec}»`;
  }
  if (INTERDENTAL_PAIRS.has(pair)) {
    return `خطأ تجويد (الحروف اللثوية): نُطِق «${sc}» والصحيح «${ec}»`;
  }
  if (MAKHARIJ_PAIRS.has(pair)) {
    return `خطأ تجويد (مخرج الحرف): نُطِق «${sc}» والصحيح «${ec}»`;
  }
  if (
    (ec === 'ا' || ec === 'و' || ec === 'ي') &&
    (sc === '—' || sc === '')
  ) {
    return `خطأ في المد (نقص حرف المد «${ec}»)`;
  }
  return `خطأ في الحرف أو التجويد: نُطِق «${sc}» والصحيح «${ec}»`;
}

function normalizeFlexNonHamza(text: string): string {
  return text.replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}

export function compareArabicWords(
  spokenRaw: string,
  expectedNorm: string,
  expectedHamzaNorm?: string,
  expectedAltVariants?: string[],
): {
  isMatch: boolean;
  wrongLetterHint: string | null;
} {
  const spokenHamza = stripTashkeelKeepHamza(spokenRaw);
  const spokenFlex = normalizeFlexNonHamza(spokenHamza);
  const spokenNorm = normalizeQuranWord(spokenRaw);
  if (!spokenNorm) return {isMatch: false, wrongLetterHint: null};

  const candidates =
    expectedAltVariants && expectedAltVariants.length > 0
      ? expectedAltVariants
      : expectedHamzaNorm
      ? [expectedHamzaNorm]
      : [];

  // 1) Exact Hamza-preserving match (with ة/ه & ى/ي flexibility)
  for (const cand of candidates) {
    const candFlex = normalizeFlexNonHamza(cand);
    if (spokenHamza === cand || spokenFlex === candFlex) {
      return {isMatch: true, wrongLetterHint: null};
    }
  }

  // 2) Fallback when no explicit Hamza variants were passed
  if (candidates.length === 0 && spokenNorm === expectedNorm) {
    return {isMatch: true, wrongLetterHint: null};
  }

  // 3) Check if core letters match except for a Hamza difference (أ إ آ ء ؤ ئ) -> FLAG AS RED HAMZA MISTAKE!
  for (const cand of candidates) {
    const candNorm = normalizeQuranWord(cand);
    if (spokenNorm === candNorm) {
      const candFlex = normalizeFlexNonHamza(cand);
      const maxLen = Math.max(spokenFlex.length, candFlex.length);
      for (let i = 0; i < maxLen; i++) {
        const sc = spokenFlex[i] || '—';
        const ec = candFlex[i] || '—';
        if (sc !== ec) {
          return {
            isMatch: false,
            wrongLetterHint: classifyTajweedMismatch(sc, ec),
          };
        }
      }
    }
  }

  // 4) General letter / Tajweed / Madd mismatch
  const compareTarget = expectedNorm || normalizeQuranWord(candidates[0] || '');
  const maxLen = Math.max(spokenNorm.length, compareTarget.length);
  for (let i = 0; i < maxLen; i++) {
    const sc = spokenNorm[i] || '—';
    const ec = compareTarget[i] || '—';
    if (sc !== ec) {
      return {
        isMatch: false,
        wrongLetterHint: classifyTajweedMismatch(sc, ec),
      };
    }
  }

  return {
    isMatch: false,
    wrongLetterHint: `نطقت «${spokenRaw}»`,
  };
}

const SPELLED_MUQATTAAT_MAP: Record<string, string[][]> = {
  الم: [
    ['الف', 'لام', 'ميم'],
    ['الف', 'لم', 'ميم'],
    ['الميم'],
  ],
  المص: [['الف', 'لام', 'ميم', 'صاد']],
  الر: [['الف', 'لام', 'را']],
  المر: [['الف', 'لام', 'ميم', 'را']],
  كهيعص: [['كاف', 'ها', 'يا', 'عين', 'صاد']],
  طه: [['طا', 'ها']],
  طسم: [['طا', 'سين', 'ميم']],
  طس: [['طا', 'سين']],
  يس: [['يا', 'سين'], ['ياسين']],
  ص: [['صاد']],
  حم: [['حا', 'ميم']],
  عسق: [['عين', 'سين', 'قاف']],
  ق: [['قاف']],
  ن: [['نون']],
};

export function matchSpelledMuqattaatTokens(
  spokenTokens: string[],
  startIdx: number,
  expectedNorm: string,
): number {
  const candidates = SPELLED_MUQATTAAT_MAP[expectedNorm];
  if (!candidates) return 0;

  for (const seq of candidates) {
    if (startIdx + seq.length > spokenTokens.length) continue;
    let allOk = true;
    for (let k = 0; k < seq.length; k++) {
      const sNorm = normalizeQuranWord(spokenTokens[startIdx + k] || '')
        .replace(/ء/g, '');
      if (sNorm !== seq[k]) {
        allOk = false;
        break;
      }
    }
    if (allOk) return seq.length;
  }
  return 0;
}

export function isPartialMuqattaatPrefix(
  spokenTokens: string[],
  startIdx: number,
  expectedNorm: string,
): boolean {
  const candidates = SPELLED_MUQATTAAT_MAP[expectedNorm];
  if (!candidates || startIdx >= spokenTokens.length) return false;
  const remainingCount = spokenTokens.length - startIdx;

  for (const seq of candidates) {
    if (remainingCount >= seq.length) continue;
    let prefixOk = true;
    for (let k = 0; k < remainingCount; k++) {
      const sNorm = normalizeQuranWord(spokenTokens[startIdx + k] || '').replace(
        /ء/g,
        '',
      );
      if (sNorm !== seq[k]) {
        prefixOk = false;
        break;
      }
    }
    if (prefixOk) return true;
  }
  return false;
}


