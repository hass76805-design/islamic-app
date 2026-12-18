import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Clock, MapPin, Moon, Pause, Play, Square, Volume2, VolumeX, X} from 'lucide-react';
import makkahKaabaImg from '../assets/images/makkah_kaaba_night_1795340358494.jpg';
import {AdhanVoice} from '../types';
import {AppAudioManager, registerExclusiveAudio} from '../utils/audioFocus';
import {useHardwareBack} from '../utils/backNavigation';
import {getHijriParts} from '../utils/hijri';
import {checkIsNativeAudioPlaying, stopActiveNativeAdhan} from '../utils/nativeBridge';
import {resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';
import {formatClock12, formatClock24} from '../utils/prayerTimes';

interface QiyamAlLaylScreenProps {
  voice: AdhanVoice;
  cityAr: string;
  countryAr: string;
  now: Date;
  qiyamTimeLabelAr?: string;
  volumePercent?: number;
  nativeManagedAudio?: boolean;
  onClose: () => void;
}

export const QiyamAlLaylScreen: React.FC<QiyamAlLaylScreenProps> = ({
  voice,
  cityAr,
  countryAr,
  now,
  qiyamTimeLabelAr = '١٠:٠٠ مساءً',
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
      if (voice.isOfflineBundled) {
        void resolveOfflinePlayableUrl('/audio/qiyam-qunut-hisn.mp3').then(
          (resolved) => {
            if (cancelled) return;
            audio.src = resolved;
            audio.load();
            audio.play().catch(() => setIsPlaying(false));
          },
        );
        return;
      }
      setIsPlaying(false);
      setAudioErr('هذا الصوت يحتاج للتحميل أو الاتصال بالإنترنت لتشغيله');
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
      const resolved = await resolveOfflinePlayableUrl(voice.url);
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
  }, [voice.url, voice.isOfflineBundled, volumePercent, nativeManagedAudio]);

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
      void resolveOfflinePlayableUrl(voice.url).then((resolved) => {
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

  const content = (
    <div
      dir="rtl"
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col justify-between overflow-hidden bg-gradient-to-b from-[#070B1E] via-[#0D1330] to-[#050814] text-[#F1ECFA]"
    >
      <audio ref={audioRef} preload="auto" playsInline className="hidden" />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={makkahKaabaImg}
          alt="الكعبة المشرفة ليلاً"
          className="h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#070B1E]/90 via-[#0D1330]/75 to-[#050814]/95" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#F6D365]">
            <Moon className="h-3.5 w-3.5" />
            <span>قيام الليل</span>
            <span aria-hidden="true">·</span>
            <span>{qiyamTimeLabelAr}</span>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-[#C8C3E0]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F6D365]" />
            <span>
              {cityAr}، {countryAr} · {hijri.day} {hijri.monthNameAr}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleStopAndClose}
          aria-label="إغلاق"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#F6D365]/40 bg-[#141B3E]/85 text-white active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Main Focal Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#F6D365]/45 bg-[#161E47]/80 text-[#F6D365] shadow-lg">
          <Moon className="h-8 w-8" />
        </div>

        <h1 className="text-3xl font-extrabold text-[#F6D365]">
          قيام الليل — شرف المؤمن
        </h1>

        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-[#C8C3E0]">
          <Clock className="h-3.5 w-3.5 text-[#F6D365]" />
          <span dir="ltr" className="font-mono-num">
            {clock12.time} {clock12.periodAr}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatClock24(liveNow).slice(0, 5)}</span>
        </p>

        <div className="mt-5 w-full space-y-3 rounded-3xl border border-[#F6D365]/30 bg-[#101638]/85 p-5 backdrop-blur-md">
          <p className="font-quran text-lg font-bold leading-loose text-white">
            «أَفْضَلُ الصَّلَاةِ بَعْدَ الْفَرِيضَةِ صَلَاةُ اللَّيْلِ»
          </p>
          <p className="text-xs font-bold text-[#F6D365]">رواه مسلم · قم وتضرّع إلى الله ولو بركعتين</p>
          <div className="border-t border-white/10 pt-3">
            <p className="text-xs text-[#C8C3E0]">{voice.muezzinAr}</p>
            <p className="mt-0.5 text-sm font-bold text-white">{voice.nameAr}</p>
          </div>
        </div>
      </main>

      {/* Bottom Controls */}
      <footer className="relative z-10 mx-auto w-full max-w-lg space-y-3 px-5 pb-6 pt-2">
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C234B]">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#F6D365] to-[#D4A738]"
              style={{width: `${Math.round(progress * 100)}%`}}
            />
          </div>
          <div className="font-mono-num flex justify-between text-[11px] font-bold text-[#C8C3E0]">
            <span>{formatSec(currentSec)}</span>
            <span>{durationSec > 0 ? formatSec(durationSec) : '--:--'}</span>
          </div>
        </div>

        {audioErr && (
          <p className="text-center text-xs font-bold text-[#F6D365]">{audioErr}</p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlayPause}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#F6D365] to-[#D4A738] px-4 text-sm font-extrabold text-[#0B1028] active:scale-95"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل صوت قيام الليل'}</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'إلغاء الكتم' : 'كتم الصوت'}
            className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-2xl border border-[#F6D365]/40 bg-[#141B3E] text-white active:scale-95"
          >
            {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>

        <button
          type="button"
          onClick={handleStopAndClose}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-700 px-4 text-sm font-extrabold text-white active:scale-95"
        >
          <Square className="h-4 w-4 fill-current" />
          <span>إيقاف تنبيه قيام الليل</span>
        </button>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
