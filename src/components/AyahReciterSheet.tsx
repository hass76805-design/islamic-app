import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Pause, Play, Repeat, Search, Volume2, X} from 'lucide-react';
import {
  getAyahAudioUrl,
  hasEveryAyahSupport,
  RECITERS_50,
} from '../data/reciters';
import {CompactAyah, CompactSurah, ReciterId} from '../types';
import {useHardwareBack} from '../utils/backNavigation';
import {
  cacheAudioUrl,
  resolveOfflinePlayableUrl,
} from '../utils/offlineAudioCache';

interface AyahReciterSheetProps {
  surah: CompactSurah;
  ayah: CompactAyah;
  preferredReciter: ReciterId;
  onSelectReciter: (id: ReciterId) => void;
  onClose: () => void;
}

function normalizeArabicSearch(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export const AyahReciterSheet: React.FC<AyahReciterSheetProps> = ({
  surah,
  ayah,
  preferredReciter,
  onSelectReciter,
  onClose,
}) => {
  useHardwareBack(true, onClose);
  const [activeReciter, setActiveReciter] = useState<ReciterId | null>(null);
  const [repeatNum, setRepeatNum] = useState(0);
  const [totalRepeats, setTotalRepeats] = useState(3);
  const [isPlaying, setIsPlaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reciterSearch, setReciterSearch] = useState('');

  const filteredReciters = useMemo(() => {
    const q = normalizeArabicSearch(reciterSearch);
    if (!q) return RECITERS_50;
    return RECITERS_50.filter(
      (r) =>
        normalizeArabicSearch(r.nameAr).includes(q) ||
        normalizeArabicSearch(r.shortNameAr).includes(q) ||
        normalizeArabicSearch(r.styleAr).includes(q),
    );
  }, [reciterSearch]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const repeatCounterRef = useRef(0);
  const previewSessionRef = useRef(0);

  const stop = () => {
    previewSessionRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setIsPlaying(false);
    setActiveReciter(null);
    setRepeatNum(0);
  };

  useEffect(() => {
    return () => {
      previewSessionRef.current += 1;
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
    };
  }, []);

  const handleChooseReciterAndClose = (reciterId: ReciterId) => {
    stop();
    onSelectReciter(reciterId);
    onClose();
  };

  const previewWithSheikh = (
    e: React.MouseEvent,
    reciterId: ReciterId,
  ) => {
    e.stopPropagation();
    onSelectReciter(reciterId);
    setErrorMsg(null);

    if (activeReciter === reciterId && isPlaying) {
      stop();
      return;
    }

    // Cancel any in-flight preview cleanly to eliminate audio overlap ("تشويش")
    const session = ++previewSessionRef.current;
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.preload = 'auto';
    }
    const audio = audioRef.current;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.currentTime = 0;

    const url = getAyahAudioUrl(reciterId, surah.n, ayah.n);
    const ayahByAyah = hasEveryAyahSupport(reciterId);
    repeatCounterRef.current = 1;
    setActiveReciter(reciterId);
    setRepeatNum(1);
    setIsPlaying(true);

    void resolveOfflinePlayableUrl(url).then((playableUrl) => {
      if (session !== previewSessionRef.current) return;

      audio.onended = () => {
        if (session !== previewSessionRef.current) return;
        if (ayahByAyah && repeatCounterRef.current < totalRepeats) {
          repeatCounterRef.current += 1;
          setRepeatNum(repeatCounterRef.current);
          audio.currentTime = 0;
          audio.play().catch(() => {
            if (session === previewSessionRef.current) setIsPlaying(false);
          });
        } else {
          setIsPlaying(false);
          setRepeatNum(0);
        }
      };

      audio.onerror = () => {
        if (session !== previewSessionRef.current) return;
        setIsPlaying(false);
        setErrorMsg(
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'يرجى الاتصال بالإنترنت لسماع التلاوة بصوت هذا القارئ'
            : 'تعذر تشغيل هذه الآية بهذا الصوت حاليًا',
        );
      };

      audio.src = playableUrl;
      audio
        .play()
        .then(() => {
          if (session === previewSessionRef.current) {
            void cacheAudioUrl(url);
          }
        })
        .catch(() => {
          if (session !== previewSessionRef.current) return;
          setIsPlaying(false);
          setErrorMsg('تعذر تشغيل الصوت حاليًا — تأكد من الاتصال بالإنترنت');
        });
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex w-full items-end justify-center bg-black/85 p-0">
      <div className="flex h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl border-x-2 border-t-2 border-[#C9A227] bg-[#050505] text-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#C9A227]/30 bg-black px-5 py-3.5 text-white">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#F3D56B]">
              اختر الشيخ القارئ (50 شيخًا)
            </h3>
            <p className="truncate text-xs text-zinc-300">
              {surah.name} · آية {ayah.n} — اضغط على الشيخ لاعتماده والعودة للمصحف
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stop();
              onClose();
            }}
            aria-label="إغلاق"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C9A227]/50 text-[#F3D56B] hover:bg-[#C9A227]/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Fixed Top Controls (Ayah + Repeat + Search) — prevents scroll jump / static */}
        <div className="shrink-0 space-y-2.5 border-b border-[#C9A227]/25 bg-[#080703] px-4 py-3">
          <p className="font-quran max-h-20 overflow-y-auto rounded-2xl border border-[#C9A227]/45 bg-[#0B0B0B] px-3.5 py-2.5 text-lg leading-relaxed text-[#F3D56B]">
            {ayah.t}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C9A227]/35 bg-[#0B0B0B] px-3 py-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#C9A227]">
              <Repeat className="h-4 w-4" />
              <span>التكرار:</span>
            </div>
            <div className="flex gap-1.5">
              {[1, 3, 5, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTotalRepeats(n)}
                  className={`font-mono-num min-h-[32px] rounded-lg border px-2.5 text-xs font-bold ${
                    totalRepeats === n
                      ? 'border-[#C9A227] bg-[#C9A227] text-black'
                      : 'border-[#C9A227]/40 text-white'
                  }`}
                >
                  {n}x
                </button>
              ))}
            </div>
          </div>

          {isPlaying && activeReciter && (
            <div className="flex items-center justify-between rounded-xl bg-[#C9A227] px-3.5 py-2 text-xs font-bold text-black">
              <span className="flex items-center gap-2">
                <Volume2 className="h-4 w-4" />
                <span>
                  {hasEveryAyahSupport(activeReciter)
                    ? `التكرار ${repeatNum} من ${totalRepeats}`
                    : 'جاري تلاوة السورة بصوت الشيخ'}
                </span>
              </span>
              <button
                type="button"
                onClick={stop}
                className="rounded-lg bg-black px-3 py-1 text-[#C9A227]"
              >
                إيقاف
              </button>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-lg border border-amber-400/40 bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-300">
              {errorMsg}
            </p>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
            <input
              type="text"
              value={reciterSearch}
              onChange={(e) => setReciterSearch(e.target.value)}
              placeholder="ابحث في 50 شيخًا بدون تكرار..."
              className="min-h-[42px] w-full rounded-xl border border-[#C9A227]/60 bg-[#0B0B0B] py-2 pr-9 pl-3 text-xs text-white outline-none focus:border-[#C9A227]"
            />
          </div>
        </div>

        {/* Scrollable 50 Unique Reciters List */}
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto touch-pan-y p-4">
          {filteredReciters.map((r, idx) => {
            const isSelected = preferredReciter === r.id;
            const isPreviewing = activeReciter === r.id && isPlaying;
            return (
              <div
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => handleChooseReciterAndClose(r.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleChooseReciterAndClose(r.id);
                  }
                }}
                className={`flex min-h-[56px] cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-right transition-colors ${
                  isSelected
                    ? 'border-2 border-[#FCE38A] bg-[#C9A227]/20 text-white'
                    : 'border-[#C9A227]/45 bg-[#0B0B0B] text-white hover:border-[#C9A227]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#C9A227]/50 bg-[#120E04] text-[11px] font-bold text-[#FCE38A]">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold">{r.nameAr}</p>
                      {isSelected && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[#C9A227] px-1.5 py-0.5 text-[10px] font-extrabold text-black">
                          <Check className="h-3 w-3" />
                          <span>مختار</span>
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-zinc-400">
                      {r.styleAr}
                      {!r.everyayahFolder ? ' · تلاوة السور' : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => previewWithSheikh(e, r.id)}
                  aria-label={`اختبار صوت ${r.shortNameAr}`}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isPreviewing
                      ? 'bg-[#C9A227] text-black'
                      : 'border border-[#C9A227]/50 text-[#C9A227]'
                  }`}
                >
                  {isPreviewing ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
