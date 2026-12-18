import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlarmClock,
  BookOpen,
  Check,
  Clock,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import makkahKaabaImg from '../assets/images/makkah_kaaba_night_1795340358494.jpg';
import mosqueCourtyardImg from '../assets/images/mosque_courtyard_arch_1795340357980.jpg';
import mosqueMihrabImg from '../assets/images/mosque_gold_mihrab_1795340358298.jpg';
import nabawiDomeImg from '../assets/images/nabawi_green_dome_1795340358652.jpg';
import {
  ADHAN_TONE_DESCRIPTIONS,
  IQAMAH_VOICES_3,
  POST_ADHAN_DUA,
  POST_ADHAN_DUA_VOICES_10,
} from '../data/reciters';
import {AdhanVoice, TrackablePrayer} from '../types';
import {
  AppAudioManager,
  getIsAdhanPlaying,
  registerExclusiveAudio,
  setIsAdhanPlaying,
} from '../utils/audioFocus';
import {useHardwareBack} from '../utils/backNavigation';
import {getHijriParts} from '../utils/hijri';
import {
  checkIsNativeAudioPlaying,
  isNativeCallActive,
  stopActiveNativeAdhan,
} from '../utils/nativeBridge';
import {resolveOfflinePlayableUrl} from '../utils/offlineAudioCache';
import {formatClock12, formatClock24} from '../utils/prayerTimes';
import {IqamahScreen} from './IqamahScreen';

type FullScreenPhase = 'adhan' | 'dua' | 'waiting_iqamah' | 'iqamah';

interface AdhanFullScreenProps {
  prayerNameAr: string;
  prayerKey?: TrackablePrayer;
  voice: AdhanVoice;
  cityAr: string;
  countryAr: string;
  now: Date;
  isPreview?: boolean;
  nativeManagedAudio?: boolean;
  adhanVolume?: number;
  iqamahVolume?: number;
  iqamahMinutes?: number;
  iqamahEnabled?: boolean;
  iqamahVoice?: AdhanVoice;
  postAdhanDuaEnabled?: boolean;
  postAdhanDuaVoice?: AdhanVoice;
  prayerTimestampMs?: number;
  onConfirmPrayed?: () => void;
  isPrayerConfirmed?: boolean;
  onSnooze5Min?: () => void;
  onClose: () => void;
}

const MOSQUE_GALLERY = [
  {src: makkahKaabaImg, labelAr: 'المسجد الحرام — مكة المكرمة'},
  {src: nabawiDomeImg, labelAr: 'المسجد النبوي الشريف — المدينة المنورة'},
  {src: mosqueMihrabImg, labelAr: 'محراب المسجد المذهب'},
  {src: mosqueCourtyardImg, labelAr: 'صحن المسجد المبارك'},
];

const TO_ARABIC_DIGITS = (n: number | string) =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

function buildAdhanLines(isFajr: boolean): string[] {
  const lines = [
    'اللَّهُ أَكْبَرُ اللَّهُ أَكْبَرُ',
    'اللَّهُ أَكْبَرُ اللَّهُ أَكْبَرُ',
    'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ',
    'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ',
    'أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ',
    'أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ',
    'حَيَّ عَلَى الصَّلَاةِ ، حَيَّ عَلَى الصَّلَاةِ',
    'حَيَّ عَلَى الْفَلَاحِ ، حَيَّ عَلَى الْفَلَاحِ',
  ];
  if (isFajr) {
    lines.push('الصَّلَاةُ خَيْرٌ مِنَ النَّوْمِ ، الصَّلَاةُ خَيْرٌ مِنَ النَّوْمِ');
  }
  lines.push('اللَّهُ أَكْبَرُ اللَّهُ أَكْبَرُ', 'لَا إِلَٰهَ إِلَّا اللَّهُ');
  return lines;
}

export const AdhanFullScreen: React.FC<AdhanFullScreenProps> = ({
  prayerNameAr,
  voice,
  cityAr,
  countryAr,
  now,
  isPreview = false,
  nativeManagedAudio = false,
  adhanVolume = 100,
  iqamahVolume = 100,
  iqamahMinutes = 15,
  iqamahEnabled = true,
  iqamahVoice,
  postAdhanDuaEnabled = true,
  postAdhanDuaVoice,
  prayerTimestampMs,
  onConfirmPrayed,
  isPrayerConfirmed = false,
  onSnooze5Min,
  onClose,
}) => {
  const [phase, setPhase] = useState<FullScreenPhase>('adhan');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [hudHidden, setHudHidden] = useState(false);
  const [liveNow, setLiveNow] = useState<Date>(now);
  const [waitingRemainingSec, setWaitingRemainingSec] = useState<number>(0);
  const [timeFormat, setTimeFormat] = useState<'12' | '24'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('alzahabi_time_format');
      if (saved === '12' || saved === '24') return saved;
    }
    return '12';
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const usedFallbackRef = useRef(false);
  const adhanStartMsRef = useRef<number>(prayerTimestampMs || Date.now());
  const iqamahTargetMsRef = useRef<number>(
    (prayerTimestampMs || Date.now()) + Math.max(1, iqamahMinutes) * 60_000,
  );
  const callRetryTimerRef = useRef<number | null>(null);

  const effectiveIqamahMinutes = Math.min(60, Math.max(1, iqamahMinutes || 15));
  const resolvedDuaVoice = postAdhanDuaVoice || POST_ADHAN_DUA_VOICES_10[0];
  const resolvedIqamahVoice = iqamahVoice || IQAMAH_VOICES_3[0];

  const handleStopAndClose = () => {
    if (callRetryTimerRef.current !== null) {
      window.clearTimeout(callRetryTimerRef.current);
      callRetryTimerRef.current = null;
    }
    setIsAdhanPlaying(false);
    AppAudioManager.getInstance().stopAndRelease();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(0);
      }
    } catch {
      // ignore
    }
    void stopActiveNativeAdhan();
    onClose();
  };

  useHardwareBack(true, handleStopAndClose);

  const isFajr = prayerNameAr.includes('الفجر') || voice.id === 'adhan-fajr';
  const lines = useMemo(() => buildAdhanLines(isFajr), [isFajr]);

  const toneMeta = ADHAN_TONE_DESCRIPTIONS[voice.id] || {
    maqamAr: 'الأذان الشرعي الكامل',
    paceFactor: 1.0,
  };

  const activeLineIdx = useMemo(() => {
    const adjusted = Math.min(0.999, Math.max(0, progress * toneMeta.paceFactor));
    return Math.min(lines.length - 1, Math.floor(adjusted * lines.length));
  }, [progress, toneMeta.paceFactor, lines.length]);

  useEffect(() => {
    const timer = window.setInterval(() => setLiveNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPhotoIdx((prev) => (prev + 1) % MOSQUE_GALLERY.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({length: 34}, (_, idx) => ({
      x: Math.random() * (canvas.width || 400),
      y: Math.random() * (canvas.height || 800),
      r: 1.2 + (idx % 4) * 0.85,
      vy: 0.25 + (idx % 5) * 0.14,
      vx: (Math.random() - 0.5) * 0.25,
      alpha: 0.25 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    }));

    const renderFrame = (time: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const pulse = isPlaying ? 0.14 + Math.sin(time * 0.0022) * 0.06 : 0.08;
      const grad = ctx.createRadialGradient(
        w / 2,
        h * 0.36,
        10,
        w / 2,
        h * 0.36,
        Math.max(w, h) * 0.65,
      );
      grad.addColorStop(0, `rgba(252, 227, 138, ${pulse})`);
      grad.addColorStop(0.45, `rgba(31, 164, 122, ${pulse * 0.45})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (const p of particles) {
        p.y -= p.vy * (isPlaying ? 1.35 : 0.7);
        p.x += p.vx + Math.sin(time * 0.001 + p.phase) * 0.15;
        if (p.y < -12) {
          p.y = h + 12;
          p.x = Math.random() * w;
        }
        const glowAlpha = p.alpha * (0.65 + 0.35 * Math.sin(time * 0.003 + p.phase));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(252, 227, 138, ${glowAlpha.toFixed(2)})`;
        ctx.fill();
      }

      animId = window.requestAnimationFrame(renderFrame);
    };

    animId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [isPlaying]);

  const advanceToWaitingOrIqamah = () => {
    setIsAdhanPlaying(false);
    if (isPreview || !iqamahEnabled) {
      return;
    }
    const baseMs = prayerTimestampMs || adhanStartMsRef.current;
    const targetMs = baseMs + effectiveIqamahMinutes * 60_000;
    iqamahTargetMsRef.current = targetMs;
    const remSec = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
    if (remSec <= 1) {
      setPhase('iqamah');
    } else {
      setWaitingRemainingSec(remSec);
      setPhase('waiting_iqamah');
    }
  };

  // Waiting-for-Iqamah countdown ticker -> auto-opens IqamahScreen when Iqamah arrives
  useEffect(() => {
    if (phase !== 'waiting_iqamah') return;
    const updateRem = () => {
      const remSec = Math.max(0, Math.ceil((iqamahTargetMsRef.current - Date.now()) / 1000));
      setWaitingRemainingSec(remSec);
      if (remSec <= 0) {
        setPhase('iqamah');
      }
    };
    updateRem();
    const id = window.setInterval(updateRem, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Single-play audio lifecycle for 'adhan' and 'dua' phases
  useEffect(() => {
    if (phase === 'waiting_iqamah' || phase === 'iqamah') {
      setIsAdhanPlaying(false);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    registerExclusiveAudio(audio, () => {
      setIsPlaying(false);
      setIsAdhanPlaying(false);
    });

    let cancelled = false;
    usedFallbackRef.current = false;
    setAudioErr(null);
    setProgress(0);
    setCurrentSec(0);
    setDurationSec(0);
    audio.loop = false;
    audio.volume = Math.max(0, Math.min(1, adhanVolume / 100));

    const targetUrl =
      phase === 'dua'
        ? resolvedDuaVoice.url || POST_ADHAN_DUA.audioUrl
        : voice.url;
    const fallbackUrl =
      phase === 'dua'
        ? resolvedDuaVoice.fallbackUrl || '/audio/post-adhan-dua.mp3'
        : '/adhan-sounds/makkah.mp3';

    const onPlay = () => {
      setIsPlaying(true);
      setAudioErr(null);
      if (phase === 'adhan') {
        setIsAdhanPlaying(true);
      }
    };
    const onPause = () => {
      setIsPlaying(false);
    };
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
      setIsAdhanPlaying(false);
      if (isPreview) {
        return;
      }
      if (phase === 'adhan') {
        if (postAdhanDuaEnabled) {
          setPhase('dua');
        } else {
          advanceToWaitingOrIqamah();
        }
      } else if (phase === 'dua') {
        advanceToWaitingOrIqamah();
      }
    };
    const onError = () => {
      if (!usedFallbackRef.current) {
        usedFallbackRef.current = true;
        void resolveOfflinePlayableUrl(fallbackUrl).then((fbUrl) => {
          if (cancelled) return;
          audio.src = fbUrl;
          audio.load();
          audio.play().catch(() => {
            setIsPlaying(false);
            setIsAdhanPlaying(false);
          });
        });
        return;
      }
      setIsPlaying(false);
      setIsAdhanPlaying(false);
      setAudioErr(
        voice.isOfflineBundled
          ? 'اضغط تشغيل لسماع الصوت'
          : 'هذا الصوت يتطلب تحميله أو الاتصال بالإنترنت لتشغيله',
      );
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('playing', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    const startPlaybackOnce = async () => {
      if (phase === 'adhan') {
        if (getIsAdhanPlaying()) {
          return;
        }
        if (nativeManagedAudio && (await checkIsNativeAudioPlaying())) {
          if (!cancelled) {
            setIsAdhanPlaying(true);
            setIsPlaying(true);
          }
          return;
        }
      }

      if (await isNativeCallActive()) {
        if (!cancelled) {
          setAudioErr('توجد مكالمة نشطة — سيتم تأجيل التشغيل ٣٠ ثانية');
          callRetryTimerRef.current = window.setTimeout(() => {
            if (!cancelled) {
              void startPlaybackOnce();
            }
          }, 30_000);
        }
        return;
      }

      void stopActiveNativeAdhan();
      const playable = await resolveOfflinePlayableUrl(targetUrl);
      if (cancelled) return;
      if (phase === 'adhan') {
        if (getIsAdhanPlaying()) return;
        setIsAdhanPlaying(true);
      }
      audio.src = playable;
      audio.load();
      audio.play().catch(() => {
        setIsPlaying(false);
        setIsAdhanPlaying(false);
      });
    };

    void startPlaybackOnce();

    if (phase === 'adhan' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([500, 300, 700, 300, 700]);
      } catch {
        // ignore vibration unsupported
      }
    }

    return () => {
      cancelled = true;
      if (callRetryTimerRef.current !== null) {
        window.clearTimeout(callRetryTimerRef.current);
        callRetryTimerRef.current = null;
      }
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('playing', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.pause();
      setIsAdhanPlaying(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    phase,
    voice.url,
    voice.isOfflineBundled,
    resolvedDuaVoice.url,
    resolvedDuaVoice.fallbackUrl,
    adhanVolume,
    nativeManagedAudio,
  ]);

  const toggleTimeFormat = () => {
    setTimeFormat((prev) => {
      const next = prev === '24' ? '12' : '24';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('alzahabi_time_format', next);
      }
      return next;
    });
  };

  const handleToggleFullscreenHud = () => {
    setHudHidden((prev) => {
      const next = !prev;
      const el = modalRootRef.current;
      if (next && el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
        el.requestFullscreen().catch(() => {});
      } else if (!next && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  };

  const handleSnooze5Min = () => {
    setIsAdhanPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    void stopActiveNativeAdhan();
    if (onSnooze5Min) onSnooze5Min();
    onClose();
  };

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if ((!audio.paused && !audio.ended) || isPlaying) {
      audio.pause();
      void stopActiveNativeAdhan();
      setIsPlaying(false);
      setIsAdhanPlaying(false);
      return;
    }
    void stopActiveNativeAdhan();
    setAudioErr(null);
    if (audio.ended || progress >= 0.99) {
      audio.currentTime = 0;
      setProgress(0);
    }
    const targetUrl =
      phase === 'dua'
        ? resolvedDuaVoice.url || POST_ADHAN_DUA.audioUrl
        : voice.url;
    audio.play().catch(() => {
      void resolveOfflinePlayableUrl(targetUrl).then((playable) => {
        audio.src = playable;
        audio.load();
        audio.play().catch(() => {
          setIsPlaying(false);
          setIsAdhanPlaying(false);
        });
      });
    });
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !audio.duration || !Number.isFinite(audio.duration)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (rect.right - e.clientX) / rect.width));
    audio.currentTime = ratio * audio.duration;
    setProgress(ratio);
  };

  const formatSec = (s: number) => {
    const safe = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0));
    const m = Math.floor(safe / 60);
    const rem = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  if (phase === 'iqamah') {
    return (
      <IqamahScreen
        prayerNameAr={prayerNameAr}
        iqamahVoice={resolvedIqamahVoice}
        cityAr={cityAr}
        countryAr={countryAr}
        now={liveNow}
        iqamahVolume={iqamahVolume}
        iqamahMinutes={effectiveIqamahMinutes}
        isPreview={isPreview}
        nativeManagedAudio={false}
        onConfirmPrayed={onConfirmPrayed}
        isPrayerConfirmed={isPrayerConfirmed}
        onClose={handleStopAndClose}
      />
    );
  }

  const currentPhoto = MOSQUE_GALLERY[photoIdx];
  const prevLine = activeLineIdx > 0 ? lines[activeLineIdx - 1] : null;
  const activeLine = lines[activeLineIdx];
  const nextLine = activeLineIdx < lines.length - 1 ? lines[activeLineIdx + 1] : null;
  const hijri = getHijriParts(liveNow);
  const clock24 = formatClock24(liveNow);
  const clock12 = formatClock12(liveNow);
  const cleanPrayerName = prayerNameAr.replace(/^صلاة\s+/, '');

  const content = (
    <div
      ref={modalRootRef}
      dir="rtl"
      onClick={() => {
        if (hudHidden) setHudHidden(false);
      }}
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col justify-between overflow-hidden bg-black text-white"
    >
      <audio ref={audioRef} preload="auto" playsInline className="hidden" />

      {/* Fullscreen Mosque Visuals */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden bg-black">
        {phase === 'dua' ? (
          <img
            src={nabawiDomeImg}
            alt="الدعاء بعد الأذان"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-100"
          />
        ) : phase === 'waiting_iqamah' ? (
          <img
            src={mosqueCourtyardImg}
            alt="الانتظار للإقامة"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-100"
          />
        ) : (
          MOSQUE_GALLERY.map((item, idx) => {
            const isCurrent = idx === photoIdx;
            return (
              <img
                key={item.labelAr}
                src={item.src}
                alt={item.labelAr}
                className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-[2200ms] ease-out ${
                  isCurrent
                    ? idx % 2 === 0
                      ? 'scale-110 translate-y-[-1%] opacity-100'
                      : 'scale-105 translate-y-[1%] opacity-100'
                    : 'scale-100 opacity-0'
                }`}
              />
            );
          })
        )}
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/75 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
      </div>

      {hudHidden && phase === 'adhan' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleToggleFullscreenHud();
          }}
          className="relative z-20 mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#1FA47A]/70 bg-black/65 px-4 py-2 text-xs font-extrabold text-[#E8DCC8] backdrop-blur-md"
        >
          <Minimize2 className="h-3.5 w-3.5 text-[#1FA47A]" />
          <span>إظهار أزرار التحكم</span>
        </button>
      )}

      {/* Header */}
      <header
        className={`relative z-10 flex items-start justify-between gap-2 px-5 pt-5 transition-opacity duration-300 ${
          hudHidden && phase === 'adhan' ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#34D399]">
            <span>
              {phase === 'dua'
                ? 'الدعاء بعد الأذان'
                : phase === 'waiting_iqamah'
                  ? 'الاستعداد لإقامة الصلاة'
                  : 'الأذان الآن'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{currentPhoto.labelAr}</span>
          </div>

          <h2 className="truncate text-2xl font-extrabold text-[#FCE38A] drop-shadow-md">
            {phase === 'dua'
              ? `الدعاء بعد أذان ${cleanPrayerName}`
              : phase === 'waiting_iqamah'
                ? `متبقي على إقامة ${cleanPrayerName}`
                : isPreview
                  ? `معاينة أذان ${cleanPrayerName}`
                  : `حان الآن وقت صلاة ${cleanPrayerName}`}
          </h2>

          <p className="flex items-center gap-1.5 truncate text-xs font-bold text-[#E8DCC8] drop-shadow">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
            <span>
              {phase === 'dua' ? resolvedDuaVoice.nameAr : voice.muezzinAr}
              {cityAr ? ` · ${cityAr}` : ''}
              {countryAr ? `، ${countryAr}` : ''}
            </span>
          </p>

          <button
            type="button"
            onClick={toggleTimeFormat}
            className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[#1FA47A]/60 bg-[#0F2225]/70 px-3 py-1.5 text-xs font-bold text-[#E8DCC8] backdrop-blur-md"
          >
            <Clock className="h-3.5 w-3.5 text-[#1FA47A]" />
            <span dir="ltr" className="font-mono-num">
              {timeFormat === '12'
                ? `${clock12.time} ${clock12.periodAr}`
                : clock24}
            </span>
            <span className="text-[11px] text-[#E8DCC8]/75">
              · {hijri.day} {hijri.monthNameAr}
            </span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {phase === 'adhan' && (
            <button
              type="button"
              onClick={handleToggleFullscreenHud}
              aria-label="ملء الشاشة الكاملة"
              className="flex h-11 items-center gap-1.5 rounded-full border border-[#1FA47A]/70 bg-[#0F2225]/75 px-3 text-xs font-extrabold text-[#E8DCC8] backdrop-blur-md active:scale-95"
            >
              <Maximize2 className="h-4 w-4 text-[#1FA47A]" />
              <span className="hidden sm:inline">ملء الشاشة</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleStopAndClose}
            aria-label="إغلاق"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#1FA47A]/70 bg-[#0F2225]/80 text-[#E8DCC8] backdrop-blur-md active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Footer / Main Phase Content */}
      <footer
        className={`relative z-10 mx-auto mt-auto w-full max-w-xl space-y-3 px-5 pb-6 pt-2 transition-opacity duration-300 ${
          hudHidden && phase === 'adhan' ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        {phase === 'waiting_iqamah' ? (
          <>
            <div className="space-y-3 rounded-3xl border border-[#1FA47A]/60 bg-[#0F2225]/80 px-5 py-6 text-center backdrop-blur-md">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#34D399]">
                <AlarmClock className="h-4 w-4" />
                <span>الوقت المتبقي حتى إقامة صلاة {cleanPrayerName}</span>
              </div>
              <p dir="ltr" className="font-mono-num text-5xl font-extrabold text-[#FCE38A]">
                {formatSec(waitingRemainingSec)}
              </p>
              <p className="text-xs font-bold text-[#E8DCC8]/85">
                الإقامة بعد {TO_ARABIC_DIGITS(effectiveIqamahMinutes)} دقيقة من الأذان — الدعاء بين الأذان والإقامة لا يُرد
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPhase('iqamah')}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1FA47A] px-4 text-sm font-extrabold text-white active:scale-95"
              >
                <AlarmClock className="h-4 w-4" />
                <span>إقامة الصلاة الآن</span>
              </button>
              <button
                type="button"
                onClick={handleStopAndClose}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-rose-700 px-5 text-sm font-extrabold text-white active:scale-95"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>إغلاق</span>
              </button>
            </div>
          </>
        ) : phase === 'dua' ? (
          <>
            <div className="space-y-2 rounded-2xl border border-[#1FA47A]/55 bg-[#0F2225]/80 px-4 py-4 text-center backdrop-blur-md">
              <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-[#34D399]">
                <BookOpen className="h-4 w-4" />
                <span>{POST_ADHAN_DUA.titleAr}</span>
              </div>
              <p className="font-quran text-xl font-bold leading-loose text-[#FCE38A]">
                {POST_ADHAN_DUA.textAr}
              </p>
              <p className="text-[11px] font-semibold text-[#E8DCC8]/80">
                {POST_ADHAN_DUA.sourceAr}
              </p>
            </div>

            <div className="space-y-1">
              <div
                onClick={handleSeek}
                role="slider"
                aria-label="تقديم أو تأخير الدعاء"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                tabIndex={0}
                className="h-2 w-full cursor-pointer overflow-hidden rounded-full border border-[#1FA47A]/50 bg-[#0F2225]"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#34D399] to-[#1FA47A]"
                  style={{width: `${Math.round(progress * 100)}%`}}
                />
              </div>
              <div className="font-mono-num flex justify-between text-[11px] font-bold text-[#E8DCC8]">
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
                <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل الدعاء'}</span>
              </button>

              {iqamahEnabled && (
                <button
                  type="button"
                  onClick={advanceToWaitingOrIqamah}
                  className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#1FA47A]/60 bg-[#0F2225]/90 px-4 text-xs font-extrabold text-[#FCE38A] active:scale-95"
                >
                  <AlarmClock className="h-4 w-4" />
                  <span>انتظار الإقامة</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleStopAndClose}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-rose-700 px-4 text-xs font-extrabold text-white active:scale-95"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>إغلاق</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#E8DCC8]">
              <span>{voice.nameAr}</span>
              <span>{toneMeta.maqamAr}</span>
            </div>

            <div className="space-y-1 rounded-2xl border border-[#1FA47A]/50 bg-[#0F2225]/70 px-4 py-3 text-center backdrop-blur-md">
              {prevLine && (
                <p className="font-quran truncate text-sm text-[#E8DCC8]/60">{prevLine}</p>
              )}
              <p className="font-quran text-2xl font-bold leading-relaxed text-[#FCE38A]">
                {activeLine}
              </p>
              {nextLine && (
                <p className="font-quran truncate text-sm text-[#E8DCC8]/75">{nextLine}</p>
              )}
              <p className="pt-1 text-[11px] font-bold text-[#34D399]">
                {TO_ARABIC_DIGITS(activeLineIdx + 1)} / {TO_ARABIC_DIGITS(lines.length)}
              </p>
            </div>

            <div className="space-y-1">
              <div
                onClick={handleSeek}
                role="slider"
                aria-label="تقديم أو تأخير الأذان"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                tabIndex={0}
                className="h-2 w-full cursor-pointer overflow-hidden rounded-full border border-[#1FA47A]/50 bg-[#0F2225]"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#34D399] to-[#1FA47A]"
                  style={{width: `${Math.round(progress * 100)}%`}}
                />
              </div>
              <div className="font-mono-num flex justify-between text-[11px] font-bold text-[#E8DCC8]">
                <span>{formatSec(currentSec)}</span>
                <span>{durationSec > 0 ? formatSec(durationSec) : '--:--'}</span>
              </div>
            </div>

            {audioErr && (
              <p className="text-center text-xs font-bold text-[#FCE38A]">{audioErr}</p>
            )}

            {/* Prominent Stop + Play/Pause + Mute */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleStopAndClose}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-700 px-4 text-sm font-extrabold text-white shadow-lg active:scale-95"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>إيقاف الأذان</span>
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#1FA47A] px-4 text-sm font-extrabold text-white active:scale-95"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? 'مؤقت' : 'تشغيل'}</span>
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'إلغاء الكتم' : 'كتم الصوت'}
                className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-2xl border border-[#1FA47A]/60 bg-[#0F2225]/90 text-[#E8DCC8] active:scale-95"
              >
                {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSnooze5Min}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[#1FA47A]/60 bg-[#0F2225]/85 px-3 text-xs font-extrabold text-[#E8DCC8] backdrop-blur-md active:scale-95"
              >
                <Clock className="h-4 w-4 text-[#34D399]" />
                <span>تأجيل ٥ دقائق</span>
              </button>

              {!isPreview && onConfirmPrayed && (
                <button
                  type="button"
                  onClick={onConfirmPrayed}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-extrabold active:scale-95 ${
                    isPrayerConfirmed
                      ? 'border border-[#1FA47A] bg-[#0F2225]/90 text-[#34D399]'
                      : 'bg-[#E8DCC8] text-[#0F2225]'
                  }`}
                >
                  <Check className="h-4 w-4" />
                  <span>{isPrayerConfirmed ? 'تم تسجيل الصلاة ✓' : 'صليت ✓'}</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
