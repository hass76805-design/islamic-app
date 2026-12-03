import React, {useEffect, useMemo, useState} from 'react';
import {
  BookMarked,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  BUKHARI_BOOKS,
  BUKHARI_HADITHS,
  BukhariHadith,
  CLASSIC_BOOKS,
  CompactBukhariRaw,
  hydrateBukhariEntry,
} from '../data/bukhariData';
import {useLocalStorage} from '../hooks/useLocalStorage';
import {useSectionScrollResume} from '../hooks/useSectionResume';
import {loadOfflineJson} from '../utils/offlineAudioCache';

type BooksTab = 'bukhari' | 'nawawi' | 'riyad';

const PAGE_SIZE = 25;

const LEGACY_BOOK_ID_MAP: Record<string, string> = {
  wahi: 'book-1',
  iman: 'book-2',
  ilm: 'book-3',
  wudu: 'book-4',
  salah: 'book-8',
  juma: 'book-11',
  zakah: 'book-24',
  sawm: 'book-30',
  hajj: 'book-25',
  buyu: 'book-34',
  jihad: 'book-56',
  anbiya: 'book-60',
  manaqib: 'book-61',
  tafseer: 'book-65',
  nikah: 'book-67',
  atima: 'book-70',
  tibb: 'book-76',
  adab: 'book-78',
  daawat: 'book-80',
  riqaq: 'book-81',
  qadar: 'book-82',
  tawheed: 'book-97',
};

let cachedFullBukhari: BukhariHadith[] | null = null;

function normalizeAr(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

function toArabicDigits(num: number | string): string {
  return String(num).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

export const BooksView: React.FC = () => {
  const [activeTab, setActiveTab] = useLocalStorage<BooksTab>(
    'alzahabi_books_tab_v1',
    'bukhari',
  );
  const [rawSelectedBookId, setSelectedBookId] = useLocalStorage<string>(
    'alzahabi_books_filter_v1',
    'all',
  );
  const selectedBookId =
    LEGACY_BOOK_ID_MAP[rawSelectedBookId] || rawSelectedBookId;

  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fullBukhari, setFullBukhari] = useState<BukhariHadith[]>(
    () => cachedFullBukhari || BUKHARI_HADITHS,
  );
  const [loadingFull, setLoadingFull] = useState(!cachedFullBukhari);
  useSectionScrollResume(`alzahabi_books_scroll_${activeTab}_v1`);
  const [favorites, setFavorites] = useLocalStorage<string[]>(
    'alzahabi_bukhari_favs_v1',
    [],
  );

  useEffect(() => {
    let active = true;
    if (cachedFullBukhari) {
      setFullBukhari(cachedFullBukhari);
      setLoadingFull(false);
      return;
    }
    loadOfflineJson<CompactBukhariRaw[]>('/data/bukhari.json')
      .then((rows) => {
        if (!Array.isArray(rows) || rows.length === 0) return;
        const hydrated = rows.map(hydrateBukhariEntry);
        cachedFullBukhari = hydrated;
        if (active) {
          setFullBukhari(hydrated);
          setLoadingFull(false);
        }
      })
      .catch(() => {
        if (active) setLoadingFull(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [selectedBookId, query, activeTab]);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const countsByBookId = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of fullBukhari) {
      map.set(h.bookId, (map.get(h.bookId) || 0) + 1);
    }
    return map;
  }, [fullBukhari]);

  const toggleFav = (id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev],
    );
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard failures
    }
  };

  const filteredBukhari = useMemo(() => {
    const qRaw = query.trim();
    const qNorm = normalizeAr(qRaw);
    const numQuery = parseInt(qRaw, 10);
    const isNumSearch = !Number.isNaN(numQuery) && String(numQuery) === qRaw;

    return fullBukhari.filter((h) => {
      if (selectedBookId === 'favs' && !favSet.has(h.id)) return false;
      if (
        selectedBookId !== 'all' &&
        selectedBookId !== 'favs' &&
        h.bookId !== selectedBookId
      ) {
        return false;
      }
      if (!qRaw) return true;
      if (isNumSearch) return h.hadithNumber === numQuery;

      return (
        normalizeAr(h.textAr).includes(qNorm) ||
        normalizeAr(h.bookNameAr).includes(qNorm) ||
        normalizeAr(h.chapterAr).includes(qNorm) ||
        normalizeAr(h.narratorAr).includes(qNorm)
      );
    });
  }, [fullBukhari, selectedBookId, query, favSet]);

  const totalPages = Math.max(1, Math.ceil(filteredBukhari.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedBukhari = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBukhari.slice(start, start + PAGE_SIZE);
  }, [filteredBukhari, safePage]);

  const activeClassicBook = useMemo(() => {
    if (activeTab === 'bukhari') return null;
    const book = CLASSIC_BOOKS.find((b) => b.id === activeTab);
    if (!book) return null;
    const qNorm = normalizeAr(query);
    if (!qNorm) return book;
    return {
      ...book,
      entries: book.entries.filter(
        (e) =>
          normalizeAr(e.titleAr).includes(qNorm) ||
          normalizeAr(e.textAr).includes(qNorm) ||
          normalizeAr(e.narratorAr).includes(qNorm),
      ),
    };
  }, [activeTab, query]);

  return (
    <div className="space-y-4 pb-4">
      {/* Header & Tabs */}
      <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
            <BookOpen className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              صحيح البخاري كاملًا والكتب الإسلامية
            </h2>
            <p className="text-[11px] text-[#9A7415] dark:text-[#C9A227]">
              صحيح البخاري كامل ({toArabicDigits(BUKHARI_BOOKS.length)} كتابًا ·{' '}
              {toArabicDigits(fullBukhari.length)} حديثًا بالنص الكامل)
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl border border-[#C9A227]/40 p-1">
          {(
            [
              ['bukhari', 'صحيح البخاري'],
              ['nawawi', 'الأربعون النووية'],
              ['riyad', 'رياض الصالحين'],
            ] as Array<[BooksTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[38px] rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                activeTab === id
                  ? 'bg-[#C9A227] text-black'
                  : 'text-slate-700 dark:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeTab === 'bukhari'
                ? 'ابحث في 7580 حديثًا (نص الحديث، اسم الكتاب، أو رقم الحديث مثل 1 أو 7563)...'
                : 'ابحث في أحاديث الكتاب...'
            }
            className="min-h-[42px] w-full rounded-xl border border-[#C9A227]/65 bg-slate-50 py-2 pr-9 pl-3 text-xs font-bold text-slate-900 outline-none focus:border-[#C9A227] dark:bg-[#0B0B0B] dark:text-white"
          />
        </div>
      </div>

      {activeTab === 'bukhari' ? (
        <>
          {/* All 97 Bukhari Books Selector & Pills */}
          <div className="space-y-2.5 rounded-3xl border-2 border-[#C9A227] bg-white p-3.5 dark:bg-[#050505]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#9A7415] dark:text-[#FCE38A]">
                فهرس كتب صحيح البخاري ({toArabicDigits(BUKHARI_BOOKS.length)} كتابًا)
              </span>
              <div className="flex items-center gap-2">
                {loadingFull && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C9A227]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    جاري تحميل الصحيح كاملًا...
                  </span>
                )}
                <span className="font-mono-num text-[11px] font-bold text-[#C9A227]">
                  النتائج: {toArabicDigits(filteredBukhari.length)}
                </span>
              </div>
            </div>

            <select
              aria-label="تصفية حسب كتاب من صحيح البخاري"
              value={selectedBookId}
              onChange={(e) => setSelectedBookId(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#C9A227]/60 bg-slate-50 px-3 text-xs font-bold text-slate-900 outline-none dark:bg-[#0B0B0B] dark:text-white"
            >
              <option value="all">
                جميع كتب صحيح البخاري الـ 97 ({fullBukhari.length} حديثًا كاملًا)
              </option>
              <option value="favs">
                الأحاديث المحفوظة في المفضلة ({favorites.length})
              </option>
              {BUKHARI_BOOKS.map((book) => {
                const cnt = countsByBookId.get(book.id) || 0;
                return (
                  <option key={book.id} value={book.id}>
                    {book.order}. {book.titleAr} ({cnt} حديث) — {book.subtitleAr}
                  </option>
                );
              })}
            </select>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedBookId('all')}
                className={`min-h-[34px] shrink-0 rounded-xl border px-3 text-[11px] font-bold ${
                  selectedBookId === 'all'
                    ? 'border-[#C9A227] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 text-slate-700 dark:text-zinc-200'
                }`}
              >
                الكل ({toArabicDigits(fullBukhari.length)})
              </button>
              <button
                type="button"
                onClick={() => setSelectedBookId('favs')}
                className={`min-h-[34px] shrink-0 rounded-xl border px-3 text-[11px] font-bold ${
                  selectedBookId === 'favs'
                    ? 'border-[#C9A227] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 text-slate-700 dark:text-zinc-200'
                }`}
              >
                المفضلة ({toArabicDigits(favorites.length)})
              </button>
              {BUKHARI_BOOKS.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setSelectedBookId(book.id)}
                  className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-xl border px-3 text-[11px] font-bold ${
                    selectedBookId === book.id
                      ? 'border-[#C9A227] bg-[#C9A227] text-black'
                      : 'border-[#C9A227]/40 text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  {toArabicDigits(book.order)}. {book.titleAr}
                </button>
              ))}
            </div>
          </div>

          {/* Bukhari Hadiths Cards */}
          {filteredBukhari.length === 0 ? (
            <div className="rounded-3xl border-2 border-[#C9A227]/50 bg-white p-6 text-center dark:bg-[#050505]">
              <BookMarked className="mx-auto h-8 w-8 text-[#C9A227]" />
              <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                لا توجد أحاديث مطابقة للبحث الحالي
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pagedBukhari.map((hadith) => {
                const isFav = favSet.has(hadith.id);
                const isCopied = copiedId === hadith.id;
                const copyText = `صحيح البخاري — ${hadith.bookNameAr} — حديث رقم ${hadith.hadithNumber}\n${hadith.textAr}`;

                return (
                  <article
                    key={hadith.id}
                    className="space-y-3 rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[#C9A227]/25 pb-2.5">
                      <div className="min-w-0">
                        <span className="inline-block rounded-lg border border-[#C9A227]/60 bg-[#C9A227]/15 px-2 py-0.5 text-[10px] font-bold text-[#9A7415] dark:text-[#FCE38A]">
                          {toArabicDigits(hadith.bookOrder)}. {hadith.bookNameAr}
                        </span>
                        <p className="mt-1 text-xs font-bold text-slate-700 dark:text-zinc-300">
                          {hadith.chapterAr}
                        </p>
                      </div>
                      <span className="font-mono-num shrink-0 rounded-xl bg-[#C9A227] px-2.5 py-1 text-xs font-extrabold text-black">
                        #{hadith.hadithNumber}
                      </span>
                    </div>

                    <p className="text-[11px] font-bold text-[#9A7415] dark:text-[#C9A227]">
                      {hadith.narratorAr}:
                    </p>

                    <p className="font-quran rounded-2xl border border-[#C9A227]/35 bg-slate-50/70 p-3.5 text-lg leading-[2.1] text-slate-900 dark:bg-[#0A0904] dark:text-[#FCE38A]">
                      {hadith.textAr}
                    </p>

                    <div className="flex items-start gap-2 rounded-2xl border border-[#C9A227]/30 bg-[#C9A227]/10 p-3 text-xs leading-relaxed text-slate-800 dark:text-zinc-200">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" />
                      <div>
                        <strong className="text-[#9A7415] dark:text-[#F3D56B]">
                          الفائدة والتوجيه:{' '}
                        </strong>
                        <span>{hadith.benefitAr}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => toggleFav(hadith.id)}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                          isFav
                            ? 'border-[#C9A227] bg-[#C9A227] text-black'
                            : 'border-[#C9A227]/50 text-[#9A7415] dark:text-[#FCE38A]'
                        }`}
                      >
                        <Heart className="h-3.5 w-3.5" />
                        <span>{isFav ? 'محفوظ' : 'مفضلة'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopy(hadith.id, copyText)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 px-3 text-xs font-bold text-slate-700 dark:text-white"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#C9A227]" />
                        )}
                        <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#C9A227] bg-white p-3 dark:bg-[#050505]">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                      document
                        .getElementById('app-main-scroll')
                        ?.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#C9A227]/60 px-3 text-xs font-bold text-slate-900 disabled:opacity-40 dark:text-[#FCE38A]"
                  >
                    <ChevronRight className="h-4 w-4" />
                    <span>السابق</span>
                  </button>

                  <span className="font-mono-num text-xs font-bold text-[#9A7415] dark:text-[#C9A227]">
                    صفحة {toArabicDigits(safePage)} من {toArabicDigits(totalPages)}
                  </span>

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                      document
                        .getElementById('app-main-scroll')
                        ?.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#C9A227] px-3 text-xs font-bold text-black disabled:opacity-40"
                  >
                    <span>التالي</span>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        activeClassicBook && (
          <div className="space-y-3">
            <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
              <h3 className="text-sm font-bold text-[#9A7415] dark:text-[#FCE38A]">
                {activeClassicBook.titleAr}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">
                {activeClassicBook.authorAr} · {activeClassicBook.descAr}
              </p>
            </div>

            {activeClassicBook.entries.map((entry) => {
              const isCopied = copiedId === entry.id;
              return (
                <article
                  key={entry.id}
                  className="space-y-2.5 rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {entry.titleAr}
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          entry.id,
                          `${entry.titleAr}\nعن ${entry.narratorAr}:\n${entry.textAr}`,
                        )
                      }
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl border border-[#C9A227]/50 px-2.5 text-[11px] font-bold text-[#C9A227]"
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{isCopied ? 'نُسخ' : 'نسخ'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] font-bold text-[#C9A227]">
                    {entry.narratorAr}:
                  </p>
                  <p className="font-quran rounded-2xl border border-[#C9A227]/35 bg-slate-50/70 p-3.5 text-lg leading-[2.1] text-slate-900 dark:bg-[#0A0904] dark:text-[#FCE38A]">
                    {entry.textAr}
                  </p>
                </article>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
