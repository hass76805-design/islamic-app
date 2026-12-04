import React, {useMemo, useState} from 'react';
import {Check, Copy, MoonStar, Search} from 'lucide-react';
import {DREAMS_DICTIONARY} from '../data/dreamsData';

function normalizeArabicDreamText(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const DreamsView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('الكل');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(DREAMS_DICTIONARY.map((d) => d.categoryAr)));
    return ['الكل', ...unique];
  }, []);

  const filtered = useMemo(() => {
    const rawQ = query.trim();
    const normQ = normalizeArabicDreamText(rawQ);
    const words = normQ ? normQ.split(' ').filter(Boolean) : [];

    return DREAMS_DICTIONARY.filter((d) => {
      if (activeCategory !== 'الكل' && !normQ && d.categoryAr !== activeCategory) {
        return false;
      }
      if (!normQ) return true;
      const haystack = normalizeArabicDreamText(
        `${d.symbolAr} ${d.interpretationAr} ${d.detailAr} ${d.categoryAr}`,
      );
      return words.every((w) => haystack.includes(w));
    });
  }, [query, activeCategory]);

  const handleCopy = async (id: string, title: string, detail: string) => {
    try {
      await navigator.clipboard.writeText(`${title}\n${detail}`);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Search */}
      <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-4 dark:bg-[#050505]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#C9A227]">
              <MoonStar className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                تفسير الأحلام الشامل ({DREAMS_DICTIONARY.length} رمزًا)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">
                موسوعة تعبير الرؤى وفق ضوابط ابن سيرين والنابلسي — بحث فوري بدون نت
              </p>
            </div>
          </div>

          <div className="relative w-full">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن أي حلم (الكعبة، البحر، الثعبان، الذهب، السفر، الميت)..."
              className="w-full rounded-xl border border-[#C9A227]/60 bg-slate-50 py-2.5 pr-9 pl-4 text-sm text-slate-900 outline-none focus:border-[#C9A227] dark:bg-[#0D0D0D] dark:text-white"
            />
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {categories.map((cat) => {
            const count =
              cat === 'الكل'
                ? DREAMS_DICTIONARY.length
                : DREAMS_DICTIONARY.filter((d) => d.categoryAr === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCategory(cat);
                }}
                className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-bold transition-colors ${
                  activeCategory === cat && !query.trim()
                    ? 'border-[#C9A227] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 text-slate-700 hover:border-[#C9A227] dark:text-zinc-200'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between px-1 text-xs font-bold text-[#9A7415] dark:text-[#C9A227]">
        <span>النتائج المعروضة: {filtered.length}</span>
        {query.trim() && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="underline"
          >
            مسح البحث
          </button>
        )}
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border-2 border-[#C9A227] bg-white p-8 text-center dark:bg-[#050505]">
          <p className="text-sm font-bold text-slate-700 dark:text-zinc-200">
            لم يتم العثور على رمز مطابق لبحثك — جرب كلمة أخرى أو تصفح الأقسام.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-3xl border-2 border-[#C9A227]/80 bg-white p-4 transition-colors hover:border-[#C9A227] dark:bg-[#050505]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {item.symbolAr}
                  </h3>
                  <span className="shrink-0 rounded-lg border border-[#C9A227]/40 bg-[#C9A227]/10 px-2 py-0.5 text-[11px] font-bold text-[#9A7415] dark:text-[#C9A227]">
                    {item.categoryAr}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#9A7415] dark:text-[#F3D56B]">
                  {item.interpretationAr}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-zinc-200">
                  {item.detailAr}
                </p>
              </div>

              <div className="mt-3.5 flex justify-end border-t border-[#C9A227]/20 pt-2.5">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      item.id,
                      `${item.symbolAr}: ${item.interpretationAr}`,
                      item.detailAr,
                    )
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-[#C9A227]/15 dark:text-[#F3D56B]"
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#C9A227]" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>نسخ التفسير</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
