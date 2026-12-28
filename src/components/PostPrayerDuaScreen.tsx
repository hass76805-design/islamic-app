import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {CheckCircle2, RotateCcw, Sparkles, X} from 'lucide-react';
import {AZKAR_CATEGORIES} from '../data/azkar';
import {POST_ADHAN_DUA} from '../data/reciters';
import {useHardwareBack} from '../utils/backNavigation';

interface PostPrayerDuaScreenProps {
  prayerNameAr?: string;
  onClose: () => void;
}

export const PostPrayerDuaScreen: React.FC<PostPrayerDuaScreenProps> = ({
  prayerNameAr,
  onClose,
}) => {
  const prayerAzkarCategory = useMemo(
    () => AZKAR_CATEGORIES.find((cat) => cat.id === 'prayer'),
    [],
  );

  const items = useMemo(
    () => prayerAzkarCategory?.items || [],
    [prayerAzkarCategory],
  );

  const [remainingCounts, setRemainingCounts] = useState<Record<string, number>>(
    () => {
      const initial: Record<string, number> = {};
      for (const item of items) {
        initial[item.id] = item.count;
      }
      return initial;
    },
  );

  useHardwareBack(true, onClose);

  const handleTapDhikr = (id: string) => {
    setRemainingCounts((prev) => {
      const cur = prev[id] ?? 0;
      if (cur <= 0) return prev;
      try {
        if ('vibrate' in navigator) navigator.vibrate(25);
      } catch {}
      return {...prev, [id]: cur - 1};
    });
  };

  const resetAll = () => {
    const resetMap: Record<string, number> = {};
    for (const item of items) {
      resetMap[item.id] = item.count;
    }
    setRemainingCounts(resetMap);
  };

  const allCompleted = items.every((item) => (remainingCounts[item.id] ?? 0) === 0);

  const content = (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="دعاء وأذكار بعد الصلاة"
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col overflow-hidden bg-gradient-to-b from-[#061811] via-[#040D09] to-[#000000] text-white"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#C9A227]/35 bg-[#04110C] px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[#FCE38A]">
            <Sparkles className="h-4 w-4 text-[#C9A227]" />
            <h1 className="truncate text-base font-extrabold">
              دعاء وأذكار بعد الصلاة {prayerNameAr ? `(${prayerNameAr})` : ''}
            </h1>
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            تُقال عقب السلام من الصلاة المفروضة — اضغط على الذكر للعدّ
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={resetAll}
            aria-label="إعادة العد"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/40 bg-black/50 text-[#FCE38A] active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/40 bg-black/50 text-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div className="rounded-3xl border border-[#C9A227]/55 bg-[#0B2219]/80 p-4">
          <p className="text-xs font-extrabold text-[#C9A227]">
            {POST_ADHAN_DUA.titleAr} — حصن المسلم (حمد الدريهم)
          </p>
          <p className="font-quran mt-2 text-base leading-loose text-[#FCE38A]">
            {POST_ADHAN_DUA.textAr}
          </p>
          <p className="mt-2 text-[11px] text-zinc-300">
            {POST_ADHAN_DUA.sourceAr}
          </p>
        </div>

        {items.map((item) => {
          const left = remainingCounts[item.id] ?? 0;
          const done = left <= 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTapDhikr(item.id)}
              className={`w-full rounded-3xl border-2 p-4 text-right transition active:scale-[0.99] ${
                done
                  ? 'border-emerald-500/60 bg-emerald-950/25'
                  : 'border-[#C9A227]/45 bg-[#090909]'
              }`}
            >
              <p className="font-quran text-base leading-loose text-white">
                {item.text}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#C9A227]">
                    {item.reference}
                  </p>
                  {item.reward && (
                    <p className="mt-0.5 text-[10px] text-zinc-400">
                      {item.reward}
                    </p>
                  )}
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-2xl px-3.5 py-1.5 text-xs font-extrabold tabular-nums ${
                    done
                      ? 'bg-emerald-500 text-black'
                      : 'bg-[#C9A227] text-black'
                  }`}
                >
                  {done ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>تم</span>
                    </>
                  ) : (
                    <span>المتبقي: {left}</span>
                  )}
                </span>
              </div>
            </button>
          );
        })}
      </main>

      <footer className="shrink-0 border-t border-[#C9A227]/30 bg-[#050505] px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C9A227] text-sm font-black text-black active:scale-95"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{allCompleted ? 'تم إتمام أذكار بعد الصلاة ✓' : 'تم ✓'}</span>
        </button>
      </footer>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(content, document.body)
    : content;
};
