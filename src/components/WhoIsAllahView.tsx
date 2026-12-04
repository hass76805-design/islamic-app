import React, {useMemo, useState} from 'react';
import {Heart, Search, Sparkles} from 'lucide-react';
import {NAMES_OF_ALLAH} from '../data/namesOfAllah';
import {useLocalStorage} from '../hooks/useLocalStorage';

const WHO_IS_ALLAH_SECTIONS = [
  {
    titleAr: 'توحيد الربوبية: الخالق المدبّر الرازق',
    descAr:
      'الله جل جلاله هو خالق السماوات والأرض وما بينهما، مالك الملك، يدبر الأمر من السماء إلى الأرض، يحيي ويميت، ويرزق كل دابة في البر والبحر، لا خالق غيره ولا رازق سواه.',
    evidenceAr: '﴿اللَّهُ خَالِقُ كُلِّ شَيْءٍ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ وَكِيلٌ﴾',
  },
  {
    titleAr: 'توحيد الألوهية: المستحق للعبادة وحده',
    descAr:
      'لا معبود بحق إلا الله، له تُصرف الصلاة والدعاء والخوف والرجاء والتوكل والاستغاثة والنذر، فمن أخلص قلبه لله ذاق حلاوة الإيمان والسكينة وتحرر من عبودية المخلوقين.',
    evidenceAr:
      '﴿وَإِلَٰهُكُمْ إِلَٰهٌ وَاحِدٌ لَّا إِلَٰهَ إِلَّا هُوَ الرَّحْمَٰنُ الرَّحِيمُ﴾',
  },
  {
    titleAr: 'توحيد الأسماء والصفات: الكمال المطلق والتنزيه',
    descAr:
      'لله الأسماء الحسنى والصفات العُلى على الوجه اللائق بجلاله وعظمته، من غير تحريف ولا تعطيل ولا تكييف ولا تمثيل؛ فهو السميع الذي لا تخفى عليه الأصوات، البصير الذي يرى دبيب النملة، العليم بما كان وما يكون.',
    evidenceAr: '﴿لَيْسَ كَمِثْلِهِ شَيْءٌ وَهُوَ السَّمِيعُ الْبَصِيرُ﴾',
  },
  {
    titleAr: 'الرحمة الواسعة والعفو وإجابة المضطر',
    descAr:
      'سبقَت رحمته غضبه، ووسعت كل شيء، يبسط يده بالليل ليتوب مسيء النهار، ويبسط يده بالنهار ليتوب مسيء الليل، قريب من الداعين يجيبهم إذا دعوه بصدق وإخلاص.',
    evidenceAr:
      '﴿وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ﴾',
  },
  {
    titleAr: 'صفات الجلال والجمال والعظمة',
    descAr:
      'الحي القيوم الذي لا يعتريه نوم ولا تعب، الأول قبل كل شيء والآخر بعد كل شيء، له الكبرياء في السماوات والأرض، لا يُسأل عما يفعل لعلمه وحكمته وعدله المطلق.',
    evidenceAr:
      '﴿هُوَ الْأَوَّلُ وَالْآخِرُ وَالظَّاهِرُ وَالْبَاطِنُ وَهُوَ بِكُلِّ شَيْءٍ عَلِيمٌ﴾',
  },
  {
    titleAr: 'ثمار معرفة الله بأسمائه الحسنى في قلب المؤمن',
    descAr:
      'من عرف ربه باسم «الرزاق» اطمأن قلبه وترك الحسد، ومن عرفه باسم «الغفور» جدد توبته ولم يقنط، ومن عرفه باسم «الرقيب» استحيا من معصيته، ومن عرفه باسم «الوكيل» واجه صعاب الحياة بقلب شجاع مطمئن.',
    evidenceAr: '﴿وَلِلَّهِ الْأَسْمَاءُ الْحُسْنَىٰ فَادْعُوهُ بِهَا﴾',
  },
];

type WhoFilterTab = 'all' | 'tawhid' | 'names';

function normalizeArabicText(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

export const WhoIsAllahView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<WhoFilterTab>('all');
  const [query, setQuery] = useState('');
  const [favorites, setFavorites] = useLocalStorage<number[]>(
    'allah_names_favs',
    [],
  );
  const [onlyFavs, setOnlyFavs] = useState(false);

  const toggleFav = (num: number) => {
    setFavorites((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num],
    );
  };

  const normalizedQuery = useMemo(() => normalizeArabicText(query), [query]);

  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return WHO_IS_ALLAH_SECTIONS;
    return WHO_IS_ALLAH_SECTIONS.filter(
      (sec) =>
        normalizeArabicText(sec.titleAr).includes(normalizedQuery) ||
        normalizeArabicText(sec.descAr).includes(normalizedQuery) ||
        normalizeArabicText(sec.evidenceAr).includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const filteredNames = useMemo(() => {
    return NAMES_OF_ALLAH.filter((item) => {
      if (onlyFavs && !favorites.includes(item.number)) return false;
      if (!normalizedQuery) return true;
      return (
        normalizeArabicText(item.name).includes(normalizedQuery) ||
        normalizeArabicText(item.meaningAr).includes(normalizedQuery) ||
        normalizeArabicText(item.descriptionAr).includes(normalizedQuery) ||
        String(item.number) === normalizedQuery
      );
    });
  }, [normalizedQuery, onlyFavs, favorites]);

  const showTawhid = activeTab === 'all' || activeTab === 'tawhid';
  const showNames = activeTab === 'all' || activeTab === 'names';

  return (
    <div className="space-y-5 pb-6">
      {/* Clean Single-Layer Header + Search */}
      <header className="space-y-4 border-b border-[#C9A227]/30 pb-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227]/60 bg-[#C9A227]/12 text-[#C9A227]">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              من هو الله؟
            </h2>
            <p className="mt-1 text-sm font-bold text-[#9A7415] dark:text-[#FCE38A]">
              ﴿قُلْ هُوَ اللَّهُ أَحَدٌ · اللَّهُ الصَّمَدُ · لَمْ يَلِدْ وَلَمْ يُولَدْ · وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ﴾
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
              أصل الإيمان معرفة الله جل جلاله بربوبيته وألوهيته وأسمائه الحسنى التسعة والتسعين.
            </p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {id: 'all', label: 'الكل'},
              {id: 'tawhid', label: `التعريف بالله (${WHO_IS_ALLAH_SECTIONS.length})`},
              {id: 'names', label: `الأسماء الحسنى (${NAMES_OF_ALLAH.length})`},
            ] as Array<{id: WhoFilterTab; label: string}>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                activeTab === tab.id
                  ? 'border-[#C9A227] bg-[#C9A227] text-black'
                  : 'border-[#C9A227]/35 text-slate-700 hover:border-[#C9A227] dark:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setOnlyFavs((f) => !f);
              if (activeTab === 'tawhid') setActiveTab('names');
            }}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
              onlyFavs
                ? 'border-[#C9A227] bg-[#C9A227] text-black'
                : 'border-[#C9A227]/35 text-slate-700 hover:border-[#C9A227] dark:text-zinc-200'
            }`}
          >
            <Heart className="h-4 w-4" />
            <span>المفضلة ({favorites.length})</span>
          </button>
        </div>

        {/* Normalized Search Bar */}
        <div className="relative w-full">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث باسم الله أو صفته أو معناه (مثال: الرحمن، الرزاق)..."
            className="min-h-[44px] w-full rounded-xl border border-[#C9A227]/50 bg-slate-50 py-2.5 pr-9 pl-4 text-sm text-slate-900 outline-none focus:border-[#C9A227] dark:bg-[#0B0B0B] dark:text-white"
          />
        </div>
      </header>

      {/* Tawhid & Attributes Flat Editorial Sections (No nested cards inside cards) */}
      {showTawhid && filteredSections.length > 0 && (
        <section aria-label="التعريف بالله تعالى" className="space-y-3">
          <h3 className="text-sm font-extrabold text-[#9A7415] dark:text-[#FCE38A]">
            أركان معرفة الله سبحانه وتعالى
          </h3>

          <div className="divide-y divide-[#C9A227]/20 rounded-2xl border border-[#C9A227]/40 bg-white dark:bg-[#050505]">
            {filteredSections.map((sec) => (
              <article key={sec.titleAr} className="space-y-2 p-4">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {sec.titleAr}
                </h4>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                  {sec.descAr}
                </p>
                <p className="pt-1 text-sm font-bold text-[#9A7415] dark:text-[#FCE38A]">
                  {sec.evidenceAr}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 99 Names of Allah Clean List */}
      {showNames && (
        <section aria-label="أسماء الله الحسنى التسعة والتسعون" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#9A7415] dark:text-[#FCE38A]">
              أسماء الله الحسنى ({filteredNames.length})
            </h3>
          </div>

          <div className="divide-y divide-[#C9A227]/20 rounded-2xl border border-[#C9A227]/40 bg-white dark:bg-[#050505]">
            {filteredNames.map((item) => {
              const isFav = favorites.includes(item.number);
              return (
                <article key={item.number} className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="font-mono-num text-xs font-bold text-[#9A7415] dark:text-[#C9A227]">
                        {item.number}
                      </span>
                      <h4 className="text-2xl font-extrabold text-slate-900 dark:text-[#FCE38A]">
                        {item.name}
                      </h4>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleFav(item.number)}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        isFav
                          ? 'bg-rose-500/12 text-rose-500'
                          : 'text-slate-400 hover:text-rose-500 dark:text-zinc-500'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="text-sm font-bold text-slate-800 dark:text-white">
                    {item.meaningAr}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                    {item.descriptionAr}
                  </p>
                </article>
              );
            })}

            {filteredNames.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
                لا توجد أسماء مطابقة لبحثك
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
