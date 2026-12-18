import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, Clock, MapPin, Pause, Play, Square, Volume2, VolumeX, X} from 'lucide-react';
import mosqueMihrabImg from '../assets/images/mosque_gold_mihrab_1795340358298.jpg';
import {AdhanVoice} from '../types';
import {AppAudioManager, registerExclusiveAudio} from '../utils/audioFocus';
import {useHardwareBack} from '../utils/backNavigation';
import {getHijriParts} from '../utils/hijri';
import {checkIsNativeAudioPlaying, stopActiveNativeAdhan} from '../utils/nativeBridge';
import {resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';
import {formatClock12, formatClock24} from '../utils/prayerTimes';

interface IqamahScreenProps {
  prayerNameAr: string;
  iqamahVoice: AdhanVoice;
  cityAr: string;
  countryAr: string;
  now: Date;
  iqamahVolume?: number;
  iqamahMinutes?: number;
  isPreview?: boolean;
  nativeManagedAudio?: boolean;
  onConfirmPrayed?: () => void;
  isPrayerConfirmed?: boolean;
  onClose: () => void;
}

const IQAMAH_LINES = [
  'اللَّهُ أَكْبَرُ اللَّهُ أَكْبَرُ',
  'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ',
  'أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ',
  'حَيَّ عَلَى الصَّلَاةِ ، حَيَّ عَلَى الْفَلَاحِ',
  'قَدْ قَامَتِ الصَّلَاةُ ، قَدْ قَامَتِ الصَّلَاةُ',
  'اللَّهُ أَكْبَرُ اللَّهُ أَكْبَرُ',
  'لَا إِلَٰهَ إِلَّا اللَّهُ',
];

const TO_ARABIC_DIGITS = (n: number | string) =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const IqamahScreen: React.FC<IqamahScreenProps> = ({
  prayerNameAr,
  iqamahVoice,
  cityAr,
  countryAr,
  now,
  iqamahVolume = 100,
  iqamahMinutes = 20,
  isPreview = false,
  nativeManagedAudio = false,
  onConfirmPrayed,
  isPrayerConfirmed = false,
  onClose,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [liveNow, setLiveNow] = useState<Date>(now);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleStopAndClose = () => {
    AppAudioManager.getInstance().stopAndRelease();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    void stopActiveNativeAdhan();
    onClose();
  };

  useHardwareBack(true, handleStopAndClose);

  useEffect(() => {
    const t = window.setInterval(() => setLiveNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    registerExclusiveAudio(audio, () => setIsPlaying(false));

    let cancelled = false;
    setAudioErr(null);
    setProgress(0);
    setCurrentSec(0);
    setDurationSec(0);
    audio.volume = Math.max(0, Math.min(1, iqamahVolume / 100));

    const onPlay = () => {
      setIsPlaying(true);
      setAudioErr(null);
    };
    const onPause = () => setIsPlaying(false);
    const onTimeUpdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDurationSec(Math.round(audio.duration));
        setCurrentSec(Math.round(audio.currentTime));
        setProgress(Math.min(1, audio.currentTime / audio.duration));
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setProgress(1);
    };
    const onError = () => {
      const fb = iqamahVoice.fallbackUrl || '/audio/iqamah-makkah.mp3';
      if (audio.src && !audio.src.endsWith(fb)) {
        void resolveOfflinePlayableUrl(fb).then((resolved) => {
          if (cancelled) return;
          audio.src = resolved;
          audio.load();
          audio.play().catch(() => setIsPlaying(false));
        });
        return;
      }
      setIsPlaying(false);
      setAudioErr('اضغط تشغيل لسماع صوت الإقامة');
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('playing', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    void (async () => {
      if (nativeManagedAudio && (await checkIsNativeAudioPlaying())) {
        if (!cancelled) {
          setIsPlaying(true);
        }
        return;
      }
      void stopActiveNativeAdhan();
      const resolved = await resolveOfflinePlayableUrl(iqamahVoice.url);
      if (cancelled) return;
      audio.src = resolved;
      audio.load();
      audio.play().catch(() => setIsPlaying(false));
    })();

    return () => {
      cancelled = true;
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('playing', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.pause();
    };
  }, [iqamahVoice.url, iqamahVoice.fallbackUrl, iqamahVolume, nativeManagedAudio]);

  const activeLineIdx = useMemo(() => {
    return Math.min(IQAMAH_LINES.length - 1, Math.floor(progress * IQAMAH_LINES.length));
  }, [progress]);

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if ((!audio.paused && !audio.ended) || isPlaying) {
      audio.pause();
      void stopActiveNativeAdhan();
      setIsPlaying(false);
      return;
    }
    void stopActiveNativeAdhan();
    if (audio.ended || progress >= 0.99) {
      audio.currentTime = 0;
      setProgress(0);
    }
    audio.play().catch(() => {
      void resolveOfflinePlayableUrl(iqamahVoice.url).then((resolved) => {
        audio.src = resolved;
        audio.load();
        audio.play().catch(() => setIsPlaying(false));
      });
    });
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const formatSec = (s: number) => {
    const safe = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0));
    const m = Math.floor(safe / 60);
    const rem = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const hijri = getHijriParts(liveNow);
  const clock12 = formatClock12(liveNow);
  const cleanPrayerName = prayerNameAr.replace(/^صلاة\s+/, '');

  const content = (
    <div
      dir="rtl"
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col justify-between overflow-hidden bg-gradient-to-b from-[#051C15] via-[#09291F] to-[#04120D] text-white"
    >
      <audio ref={audioRef} preload="auto" playsInline className="hidden" />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={mosqueMihrabImg}
          alt="محراب المسجد"
          className="h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#051C15]/85 via-[#09291F]/70 to-[#04120D]/95" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#34D399]">
            <span>إقامة الصلاة الآن</span>
            <span aria-hidden="true">·</span>
            <span>بعد الأذان بـ {TO_ARABIC_DIGITS(iqamahMinutes)} دقيقة</span>
          </div>
          <h1 className="truncate text-2xl font-extrabold text-[#FCE38A]">
            إقامة صلاة {cleanPrayerName}
          </h1>
          <p className="flex items-center gap-1.5 text-xs text-[#D6CBB4]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
            <span>
              {iqamahVoice.nameAr} · {cityAr}، {countryAr}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleStopAndClose}
          aria-label="إغلاق"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#34D399]/50 bg-[#0D2E23]/85 text-white active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Center Iqamah Lines */}
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex items-center gap-2 text-xs font-bold text-[#D6CBB4]">
          <Clock className="h-3.5 w-3.5 text-[#34D399]" />
          <span dir="ltr" className="font-mono-num">
            {clock12.time} {clock12.periodAr}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatClock24(liveNow).slice(0, 5)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {hijri.day} {hijri.monthNameAr}
          </span>
        </div>

        <div className="w-full space-y-2 rounded-3xl border border-[#34D399]/35 bg-[#0A221A]/85 px-5 py-6 backdrop-blur-md">
          {IQAMAH_LINES.map((line, idx) => {
            const isCurrent = idx === activeLineIdx;
            return (
              <p
                key={idx}
                className={`font-quran transition-all duration-200 ${
                  isCurrent
                    ? 'text-xl font-extrabold text-[#FCE38A]'
                    : 'text-sm text-[#D6CBB4]/65'
                }`}
              >
                {line}
              </p>
            );
          })}
        </div>
      </main>

      {/* Bottom Controls */}
      <footer className="relative z-10 mx-auto w-full max-w-lg space-y-3 px-5 pb-6 pt-2">
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#133529]">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#34D399] to-[#1FA47A]"
              style={{width: `${Math.round(progress * 100)}%`}}
            />
          </div>
          <div className="font-mono-num flex justify-between text-[11px] font-bold text-[#D6CBB4]">
            <span>{formatSec(currentSec)}</span>
            <span>{durationSec > 0 ? formatSec(durationSec) : '--:--'}</span>
          </div>
        </div>

        {audioErr && (
          <p className="text-center text-xs font-bold text-[#FCE38A]">{audioErr}</p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlayPause}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1FA47A] px-4 text-sm font-extrabold text-white active:scale-95"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل الإقامة'}</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'إلغاء الكتم' : 'كتم الصوت'}
            className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-2xl border border-[#34D399]/50 bg-[#0D2E23] text-white active:scale-95"
          >
            {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleStopAndClose}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-700 px-4 text-sm font-extrabold text-white active:scale-95"
          >
            <Square className="h-4 w-4 fill-current" />
            <span>إيقاف الإقامة</span>
          </button>

          {!isPreview && onConfirmPrayed && (
            <button
              type="button"
              onClick={onConfirmPrayed}
              className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-extrabold active:scale-95 ${
                isPrayerConfirmed
                  ? 'border border-[#34D399] bg-[#0D2E23] text-[#34D399]'
                  : 'bg-[#E8DCC8] text-[#051C15]'
              }`}
            >
              <Check className="h-4 w-4" />
              <span>{isPrayerConfirmed ? 'تم تسجيل الصلاة ✓' : 'صليت ✓'}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
