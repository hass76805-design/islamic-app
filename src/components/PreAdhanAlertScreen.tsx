import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Clock, MapPin, Pause, Play, Square, Volume2, VolumeX, X} from 'lucide-react';
import mosqueCourtyardImg from '../assets/images/mosque_courtyard_arch_1795340357980.jpg';
import {getPreAdhanAudioUrl} from '../data/reciters';
import {AdhanVoice, PrayerKey} from '../types';
import {AppAudioManager, registerExclusiveAudio} from '../utils/audioFocus';
import {useHardwareBack} from '../utils/backNavigation';
import {getHijriParts} from '../utils/hijri';
import {checkIsNativeAudioPlaying, stopActiveNativeAdhan} from '../utils/nativeBridge';
import {resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';
import {formatClock12, formatClock24} from '../utils/prayerTimes';

interface PreAdhanAlertScreenProps {
  prayerNameAr: string;
  prayerKey?: PrayerKey;
  voice: AdhanVoice;
  cityAr: string;
  countryAr: string;
  now: Date;
  preAdhanMinutes?: number;
  volumePercent?: number;
  nativeManagedAudio?: boolean;
  onClose: () => void;
}

const TO_ARABIC_DIGITS = (n: number | string) =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const PreAdhanAlertScreen: React.FC<PreAdhanAlertScreenProps> = ({
  prayerNameAr,
  prayerKey,
  voice,
  cityAr,
  countryAr,
  now,
  preAdhanMinutes = 10,
  volumePercent = 90,
  nativeManagedAudio = false,
  onClose,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [liveNow, setLiveNow] = useState<Date>(now);
  const [remainingSec, setRemainingSec] = useState<number>(
    Math.max(60, preAdhanMinutes * 60),
  );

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
    const id = window.setInterval(() => {
      setLiveNow(new Date());
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const audioSourceUrl = useMemo(() => {
    if (prayerKey) {
      return getPreAdhanAudioUrl(voice.id, prayerKey);
    }
    return voice.url || '/audio/pre-adhan/alafasy-nisa-103.mp3';
  }, [voice.id, voice.url, prayerKey]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    registerExclusiveAudio(audio, () => {
      setIsPlaying(false);
    });

    let cancelled = false;
    setAudioErr(null);
    setProgress(0);
    setCurrentSec(0);
    setDurationSec(0);
    audio.volume = Math.max(0, Math.min(1, volumePercent / 100));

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
      const fb = voice.fallbackUrl || '/audio/pre-adhan/alafasy-nisa-103.mp3';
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
      setAudioErr('اضغط تشغيل لسماع تنبيه ما قبل الصلاة');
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
      const resolved = await resolveOfflinePlayableUrl(audioSourceUrl);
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
  }, [audioSourceUrl, voice.fallbackUrl, volumePercent, nativeManagedAudio]);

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
      void resolveOfflinePlayableUrl(audioSourceUrl).then((resolved) => {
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

  const formatMmSs = (sec: number) => {
    const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const hijri = getHijriParts(liveNow);
  const clock12 = formatClock12(liveNow);
  const cleanPrayerName = prayerNameAr.replace(/^صلاة\s+/, '');

  const content = (
    <div
      dir="rtl"
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col justify-between overflow-hidden bg-gradient-to-b from-[#1B1306] via-[#0B1E17] to-[#071410] text-[#F5EFE0]"
    >
      <audio ref={audioRef} preload="auto" playsInline className="hidden" />

      {/* Subtle architectural photo + contrast scrim */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={mosqueCourtyardImg}
          alt="صحن المسجد"
          className="h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1B1306]/90 via-[#0B1E17]/75 to-[#06110D]/95" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F6D365]">
            <span>التنبيه المسبق للصلاة</span>
            <span aria-hidden="true">·</span>
            <span>قبل الأذان بـ {TO_ARABIC_DIGITS(preAdhanMinutes)} دقائق</span>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-[#D6CBB4]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F6D365]" />
            <span>
              {cityAr}، {countryAr} · {hijri.day} {hijri.monthNameAr}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleStopAndClose}
          aria-label="إغلاق التنبيه"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#F6D365]/40 bg-[#12261E]/85 text-[#F5EFE0] active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Main Focal Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="text-sm font-bold text-[#F6D365]">
          اقترب موعد الصلاة — تهيّأ بالوضوء والذكر
        </p>

        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          اقتربت صلاة {cleanPrayerName}
        </h1>

        <div className="mt-5 rounded-3xl border border-[#F6D365]/30 bg-[#0D211A]/80 px-6 py-4 backdrop-blur-md">
          <p className="text-xs font-bold text-[#D6CBB4]">الوقت المتبقي للأذان</p>
          <p
            dir="ltr"
            className="mt-1 font-mono-num text-4xl font-black tracking-wider text-[#F6D365]"
          >
            {formatMmSs(remainingSec)}
          </p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-[#C7B99D]">
            <Clock className="h-3.5 w-3.5 text-[#F6D365]" />
            <span dir="ltr" className="font-mono-num">
              {clock12.time} {clock12.periodAr}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatClock24(liveNow).slice(0, 5)}</span>
          </p>
        </div>

        <div className="mt-5 w-full rounded-2xl border border-[#C9A227]/25 bg-[#0A1A14]/85 p-4 text-center">
          <p className="text-xs font-bold text-[#F6D365]">{voice.muezzinAr}</p>
          <p className="mt-1 text-sm font-bold text-white">{voice.nameAr}</p>
          <p className="font-quran mt-3 text-base leading-relaxed text-[#E8DCC8]">
            «أسبِغِ الوضوءَ وهيِّئ قلبكَ للوقوف بين يدي الله»
          </p>
        </div>
      </main>

      {/* Thumb Zone Controls */}
      <footer className="relative z-10 mx-auto w-full max-w-lg space-y-3 px-5 pb-6 pt-2">
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1B3328]">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#F6D365] to-[#C9A227]"
              style={{width: `${Math.round(progress * 100)}%`}}
            />
          </div>
          <div className="font-mono-num flex justify-between text-[11px] font-bold text-[#D6CBB4]">
            <span>{formatMmSs(currentSec)}</span>
            <span>{durationSec > 0 ? formatMmSs(durationSec) : '--:--'}</span>
          </div>
        </div>

        {audioErr && (
          <p className="text-center text-xs font-bold text-[#F6D365]">{audioErr}</p>
        )}

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlayPause}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#D4A738] to-[#B68922] px-4 text-sm font-extrabold text-[#0B1C14] active:scale-95"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل التنبيه الصوتي'}</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'إلغاء الكتم' : 'كتم الصوت'}
            className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-2xl border border-[#F6D365]/40 bg-[#12261E] text-[#F5EFE0] active:scale-95"
          >
            {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>

        <button
          type="button"
          onClick={handleStopAndClose}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/50 bg-rose-700/90 px-4 text-sm font-extrabold text-white active:scale-95"
        >
          <Square className="h-4 w-4 fill-current" />
          <span>إغلاق التنبيه</span>
        </button>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
