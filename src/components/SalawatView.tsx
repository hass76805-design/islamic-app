import React, {useEffect, useRef, useState} from 'react';
import {
  BatteryCharging,
  Bell,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Power,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  resolveSalawatTrackById,
  SALAWAT_AUDIO_TRACKS,
  SalawatAudioTrack,
} from '../data/reciters';
import {useLocalStorage} from '../hooks/useLocalStorage';
import {AppSettings} from '../types';
import {registerExclusiveAudio} from '../utils/audioFocus';
import {setNativeSalawatConfig} from '../utils/nativeBridge';
import {
  cacheAudioUrl,
  resolveOfflinePlayableUrl,
} from '../utils/offlineAudioCache';
import {
  isNativeCapacitorAndroid,
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeOrBrowserSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  requestRealNotificationPermission,
  subscribePermissionChanges,
} from '../utils/permissions';

interface SalawatViewProps {
  settings: AppSettings;
  onUpdateSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

const TARGET_OPTIONS = [10, 33, 100, 1000, 0] as const;
const SALAWAT_INTERVAL_PRESETS = [5, 10, 15, 20, 30, 45, 60, 120] as const;
const MIN_SALAWAT_INTERVAL = 1;
const MAX_SALAWAT_INTERVAL = 180;
const SALAWAT_ANCHOR_STORAGE_KEY = 'alzahabi_salawat_anchor_v1';

function clampIntervalMinutes(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 10;
  return Math.min(MAX_SALAWAT_INTERVAL, Math.max(MIN_SALAWAT_INTERVAL, Math.round(value)));
}

function formatIntervalAr(minutes: number): string {
  const m = clampIntervalMinutes(minutes);
  if (m === 1) return 'كل دقيقة';
  if (m === 2) return 'كل دقيقتين';
  if (m === 60) return 'كل ساعة';
  if (m === 120) return 'كل ساعتين';
  if (m === 180) return 'كل 3 ساعات';
  if (m >= 3 && m <= 10) return `كل ${m} دقائق`;
  return `كل ${m} دقيقة`;
}

function formatPresetChipAr(minutes: number): string {
  if (minutes === 60) return 'ساعة';
  if (minutes === 120) return 'ساعتان';
  return `${minutes} د`;
}

interface SalawatStats {
  count: number;
  cycles: number;
  totalAllTime: number;
  target: number;
}

// Persistent module-level audio player for the short 3-second "صلي على النبي" voice
let sharedAudio: HTMLAudioElement | null = null;
let sharedIsPlaying = false;
const sharedListeners = new Set<() => void>();

function notifySharedListeners() {
  for (const listener of sharedListeners) {
    listener();
  }
}

function getSharedAudio(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

function stopSharedSalawatAudio() {
  if (sharedAudio) {
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
  }
  sharedIsPlaying = false;
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = 'paused';
    } catch {
      // ignore
    }
  }
  notifySharedListeners();
}

function playShortSalawatOnce(track: SalawatAudioTrack) {
  const audio = getSharedAudio();
  audio.pause();
  audio.currentTime = 0;
  audio.loop = false;
  sharedIsPlaying = true;
  notifySharedListeners();
  registerExclusiveAudio(audio, () => {
    sharedIsPlaying = false;
    notifySharedListeners();
  });

  audio.onended = () => {
    sharedIsPlaying = false;
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'paused';
      } catch {
        // ignore
      }
    }
    notifySharedListeners();
  };
  audio.onerror = () => {
    sharedIsPlaying = false;
    notifySharedListeners();
  };

  void cacheAudioUrl(track.url);
  void resolveOfflinePlayableUrl(track.url).then((playableUrl) => {
    audio.src = playableUrl;
    audio.loop = false;
    audio.load();
    audio.play().catch(() => {
      sharedIsPlaying = false;
      notifySharedListeners();
    });
  });
}

function writeSalawatAnchor(intervalMinutes: number, ts = Date.now()) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SALAWAT_ANCHOR_STORAGE_KEY,
      JSON.stringify({ts, interval: clampIntervalMinutes(intervalMinutes)}),
    );
  } catch {
    // ignore storage errors
  }
}

function clearSalawatAnchor() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SALAWAT_ANCHOR_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function readSalawatAnchor(intervalMinutes: number): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SALAWAT_ANCHOR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {ts?: number; interval?: number};
    if (
      typeof parsed.ts === 'number' &&
      parsed.interval === clampIntervalMinutes(intervalMinutes)
    ) {
      return parsed.ts;
    }
    return null;
  } catch {
    return null;
  }
}

function formatCountdownMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playGoldenBeadAudio(isLapComplete: boolean) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (isLapComplete) {
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.16, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.48);
      });
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(698.46, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.09);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // ignore WebAudio restrictions
  }
}

export const SalawatView: React.FC<SalawatViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [stats, setStats] = useLocalStorage<SalawatStats>(
    'alzahabi_salawat_stats_v1',
    {
      count: 0,
      cycles: 0,
      totalAllTime: 0,
      target: 33,
    },
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sheikhTapVoiceEnabled, setSheikhTapVoiceEnabled] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState<boolean>(
    () => sharedIsPlaying,
  );
  const [permSnap, setPermSnap] = useState<RealPermissionSnapshot | null>(null);
  const [bgPersisted, setBgPersisted] = useState<boolean>(false);
  const [requestingPerms, setRequestingPerms] = useState<boolean>(false);
  const [nextReminderText, setNextReminderText] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const lastTapRef = useRef(0);
  const reminderEnabled = Boolean(settings.salawatReminderEnabled);
  const intervalMinutes = clampIntervalMinutes(settings.salawatIntervalMinutes);
  const [customMinutesInput, setCustomMinutesInput] = useState<string>(() =>
    String(intervalMinutes),
  );
  const activeTrack = resolveSalawatTrackById(settings.preferredSalawatTrack);
  const nativeAndroid = isNativeCapacitorAndroid();

  useEffect(() => {
    setCustomMinutesInput(String(intervalMinutes));
  }, [intervalMinutes]);

  useEffect(() => {
    for (const track of SALAWAT_AUDIO_TRACKS) {
      void cacheAudioUrl(track.url);
    }

    let active = true;
    const syncAudio = () => {
      setIsPlayingPreview(sharedIsPlaying);
    };
    const syncPermissions = () => {
      void readRealPermissionsSnapshot().then((snap) => {
        if (active) setPermSnap(snap);
      });
      if (
        typeof navigator !== 'undefined' &&
        'storage' in navigator &&
        typeof navigator.storage?.persisted === 'function'
      ) {
        void navigator.storage
          .persisted()
          .then((persisted) => {
            if (active) setBgPersisted(persisted);
          })
          .catch(() => {});
      }
    };

    sharedListeners.add(syncAudio);
    syncAudio();
    syncPermissions();
    const unsubPerms = subscribePermissionChanges(syncPermissions);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncPermissions();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      sharedListeners.delete(syncAudio);
      unsubPerms();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Live countdown to next silent voice playback based on user-selected interval
  useEffect(() => {
    if (!reminderEnabled) {
      setNextReminderText('');
      return;
    }
    const intervalMs = intervalMinutes * 60 * 1000;
    const updateCountdown = () => {
      let anchor = readSalawatAnchor(intervalMinutes);
      if (!anchor) {
        anchor = Date.now();
        writeSalawatAnchor(intervalMinutes, anchor);
      }
      const elapsed = Math.max(0, Date.now() - anchor);
      const remainder = intervalMs - (elapsed % intervalMs);
      setNextReminderText(formatCountdownMs(remainder));
    };
    updateCountdown();
    const id = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(id);
  }, [reminderEnabled, intervalMinutes]);

  const requestSectionPermissionsSequence = async () => {
    setRequestingPerms(true);
    try {
      // 1. الإشعارات
      await requestRealNotificationPermission().catch(() => 'prompt');

      // 2 & 3. المنبه الدقيق + تجاهل تحسين البطارية (على أندرويد الأصلي)
      let current = await readRealPermissionsSnapshot();
      if (nativeAndroid) {
        if (!current.exactAlarm.granted) {
          await openNativeExactAlarmSettings().catch(() => {});
        }
        current = await readRealPermissionsSnapshot();
        if (!current.battery.granted) {
          await openNativeBatterySettings().catch(() => {});
        }
      }

      // 4 & 5. العمل في الخلفية + الحفاظ على الجدولة بعد إعادة التشغيل
      if (
        typeof navigator !== 'undefined' &&
        'storage' in navigator &&
        typeof navigator.storage?.persist === 'function'
      ) {
        const p = await navigator.storage.persist().catch(() => false);
        setBgPersisted(Boolean(p));
      }

      const finalSnap = await readRealPermissionsSnapshot();
      setPermSnap(finalSnap);
    } finally {
      setRequestingPerms(false);
    }
  };

  const handleSelectVoice = async (track: SalawatAudioTrack) => {
    playShortSalawatOnce(track);
    onUpdateSettings((prev) => ({
      ...prev,
      preferredSalawatTrack: track.id,
    }));
    if (reminderEnabled) {
      await setNativeSalawatConfig(
        true,
        intervalMinutes,
        track.url,
        track.id,
      );
    }
  };

  const handleChangeInterval = async (rawValue: number) => {
    const nextInterval = clampIntervalMinutes(rawValue);
    setCustomMinutesInput(String(nextInterval));
    if (reminderEnabled) {
      writeSalawatAnchor(nextInterval, Date.now());
    }
    onUpdateSettings((prev) => ({
      ...prev,
      salawatIntervalMinutes: nextInterval,
    }));
    await setNativeSalawatConfig(
      reminderEnabled,
      nextInterval,
      activeTrack.url,
      activeTrack.id,
    );
    setStatusMessage(
      reminderEnabled
        ? `تم تحديث المدة ✓ سيعمل التذكير ${formatIntervalAr(nextInterval)}`
        : `تم حفظ المدة (${formatIntervalAr(nextInterval)}) — اضغط «شغل التذكير» للتفعيل`,
    );
    window.setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleApplyCustomInterval = async () => {
    const parsed = Number.parseInt(customMinutesInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < MIN_SALAWAT_INTERVAL || parsed > MAX_SALAWAT_INTERVAL) {
      setStatusMessage(
        `أدخل عدد دقائق صحيح بين ${MIN_SALAWAT_INTERVAL} و ${MAX_SALAWAT_INTERVAL} دقيقة`,
      );
      window.setTimeout(() => setStatusMessage(null), 3500);
      return;
    }
    await handleChangeInterval(parsed);
  };

  const handleStartReminder = async () => {
    playShortSalawatOnce(activeTrack);
    writeSalawatAnchor(intervalMinutes, Date.now());

    onUpdateSettings((prev) => ({
      ...prev,
      preferredSalawatTrack: activeTrack.id,
      salawatReminderEnabled: true,
      salawatIntervalMinutes: intervalMinutes,
      backgroundAlertsEnabled: true,
      lockScreenKeepAlive: true,
    }));

    await setNativeSalawatConfig(
      true,
      intervalMinutes,
      activeTrack.url,
      activeTrack.id,
    );
    await requestSectionPermissionsSequence();

    setStatusMessage(
      `تم التشغيل ✓ سيذكّرك ${activeTrack.reciterAr} بالصلاة على النبي ﷺ ${formatIntervalAr(intervalMinutes)} بالصوت فقط حتى لو أغلقت التطبيق أو أعدت تشغيل الهاتف`,
    );
    window.setTimeout(() => setStatusMessage(null), 5500);
  };

  const handleStopReminder = async () => {
    stopSharedSalawatAudio();
    clearSalawatAnchor();

    onUpdateSettings((prev) => ({
      ...prev,
      salawatReminderEnabled: false,
      salawatIntervalMinutes: intervalMinutes,
    }));

    await setNativeSalawatConfig(
      false,
      intervalMinutes,
      activeTrack.url,
      activeTrack.id,
    );
    setStatusMessage('تم إيقاف التذكير الصوتي بنجاح.');
    window.setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleRosaryTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 80) return;
    lastTapRef.current = now;

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(14);
      } catch {
        // ignore
      }
    }

    let completedCycleNow = false;
    setStats((prev) => {
      const target = prev.target;
      let nextCount = prev.count + 1;
      let nextCycles = prev.cycles;
      if (target > 0 && nextCount >= target) {
        nextCount = 0;
        nextCycles += 1;
        completedCycleNow = true;
      }
      if (soundEnabled && !sheikhTapVoiceEnabled) {
        playGoldenBeadAudio(completedCycleNow);
      }
      return {
        ...prev,
        count: nextCount,
        cycles: nextCycles,
        totalAllTime: prev.totalAllTime + 1,
      };
    });

    if (sheikhTapVoiceEnabled) {
      playShortSalawatOnce(activeTrack);
    }
  };

  const beadCount = 33;
  const activeBeadIndex =
    stats.target > 0
      ? Math.round((stats.count / stats.target) * beadCount)
      : stats.count % beadCount;

  const notifGranted = permSnap?.notifications.granted ?? false;
  const exactAlarmGranted = nativeAndroid
    ? (permSnap?.exactAlarm.granted ?? false)
    : true;
  const batteryGranted = nativeAndroid
    ? (permSnap?.battery.granted ?? false)
    : true;
  const backgroundActive =
    Boolean(settings.backgroundAlertsEnabled && settings.lockScreenKeepAlive) ||
    bgPersisted;

  return (
    <div className="space-y-4 pb-4">
      {/* Main Salawat Audio-Only Control Card */}
      <div className="space-y-3.5 rounded-3xl border-2 border-[#C9A227] bg-[#050505] p-4 text-center text-white">
        <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#C9A227]/60 bg-[#C9A227]/15 px-3 py-1 text-[11px] font-bold text-[#FCE38A]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>صلي على النبي ﷺ</span>
        </span>

        <div className="rounded-2xl border border-[#C9A227]/35 bg-[#0C0A04] px-4 py-3">
          <p className="font-quran text-2xl font-bold text-[#FCE38A]">
            صلي على النبي ﷺ
          </p>
          <p className="mt-1 text-xs font-semibold text-zinc-300">
            صيغة قصيرة مختصرة ({SALAWAT_AUDIO_TRACKS.length} أصوات متاحة) · {formatIntervalAr(intervalMinutes)} بدون إشعارات ظاهرة
          </p>

          {/* Dynamic Sheikh Voices Selector */}
          <div
            className={`mt-3 grid gap-1.5 ${
              SALAWAT_AUDIO_TRACKS.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
            }`}
          >
            {SALAWAT_AUDIO_TRACKS.map((track) => {
              const selected = activeTrack.id === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => void handleSelectVoice(track)}
                  className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition active:scale-95 ${
                    selected
                      ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                      : 'border-[#C9A227]/40 bg-black text-zinc-200 hover:border-[#C9A227]'
                  }`}
                >
                  <Volume2 className="mb-1 h-3.5 w-3.5" />
                  <span className="text-[11px] font-extrabold leading-tight">
                    {track.reciterAr.replace('الشيخ ', '')}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              if (isPlayingPreview) stopSharedSalawatAudio();
              else playShortSalawatOnce(activeTrack);
            }}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-[#C9A227]/60 bg-black px-3 py-1.5 text-xs font-bold text-[#FCE38A] active:scale-95"
          >
            {isPlayingPreview ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>إيقاف السماع</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" />
                <span>اسمع الآن: {activeTrack.reciterAr}</span>
              </>
            )}
          </button>

          {/* User-Selectable Interval (Presets + Custom Minutes 1..180) */}
          <div className="mt-3.5 space-y-2 border-t border-[#C9A227]/25 pt-3 text-right">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#FCE38A]">
                <Clock className="h-3.5 w-3.5" />
                <span>مدة التكرار</span>
              </span>
              <span className="text-[11px] font-bold text-emerald-300">
                {formatIntervalAr(intervalMinutes)}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {SALAWAT_INTERVAL_PRESETS.map((preset) => {
                const selected = intervalMinutes === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => void handleChangeInterval(preset)}
                    className={`min-h-[34px] rounded-xl border px-2 text-xs font-extrabold transition active:scale-95 ${
                      selected
                        ? 'border-[#FCE38A] bg-[#C9A227] text-black'
                        : 'border-[#C9A227]/35 bg-black text-zinc-200 hover:border-[#C9A227]'
                    }`}
                  >
                    {formatPresetChipAr(preset)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={MIN_SALAWAT_INTERVAL}
                max={MAX_SALAWAT_INTERVAL}
                inputMode="numeric"
                value={customMinutesInput}
                onChange={(e) => setCustomMinutesInput(e.target.value)}
                aria-label="عدد الدقائق المخصص"
                className="font-mono-num min-h-[38px] w-24 rounded-xl border border-[#C9A227]/45 bg-black px-3 text-center text-sm font-bold text-[#FCE38A] outline-none focus:border-[#FCE38A]"
              />
              <span className="text-[11px] font-semibold text-zinc-300">
                دقيقة ({MIN_SALAWAT_INTERVAL}–{MAX_SALAWAT_INTERVAL})
              </span>
              <button
                type="button"
                onClick={() => void handleApplyCustomInterval()}
                className="mr-auto min-h-[38px] rounded-xl border border-[#C9A227] bg-[#C9A227]/20 px-3 text-xs font-extrabold text-[#FCE38A] transition active:scale-95"
              >
                حفظ المدة
              </button>
            </div>
          </div>
        </div>

        {/* Exact Two Buttons Requested: "شغل التذكير" & "وقف" */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={requestingPerms}
            onClick={() => void handleStartReminder()}
            className={`flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 px-4 text-sm font-extrabold shadow-[0_6px_22px_rgba(201,162,39,0.28)] transition active:scale-[0.98] ${
              reminderEnabled
                ? 'border-emerald-400 bg-emerald-600 text-white'
                : 'border-[#FCE38A] bg-gradient-to-l from-[#FCE38A] via-[#C9A227] to-[#9A7415] text-black'
            }`}
          >
            <Play className="h-5 w-5 fill-current" />
            <span>شغل التذكير</span>
          </button>

          <button
            type="button"
            onClick={() => void handleStopReminder()}
            className={`flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 px-4 text-sm font-extrabold transition active:scale-[0.98] ${
              !reminderEnabled
                ? 'border-zinc-700 bg-zinc-900 text-zinc-400'
                : 'border-rose-500/80 bg-rose-950/70 text-rose-200 hover:bg-rose-900/80'
            }`}
          >
            <Pause className="h-5 w-5" />
            <span>وقف</span>
          </button>
        </div>

        {/* Live Status Pill */}
        {reminderEnabled ? (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/45 bg-emerald-950/30 px-3.5 py-2.5 text-xs">
            <span className="flex items-center gap-1.5 font-bold text-emerald-300">
              <Volume2 className="h-4 w-4 shrink-0" />
              <span>يعمل تلقائيًا بالصوت فقط {formatIntervalAr(intervalMinutes)}</span>
            </span>
            {nextReminderText && (
              <span
                dir="ltr"
                className="font-mono-num rounded-lg bg-black/75 px-2.5 py-0.5 text-xs font-extrabold text-[#FCE38A]"
              >
                {nextReminderText}
              </span>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-xs font-semibold text-zinc-400">
            اضغط «شغل التذكير» لتشغيل صوت «صلي على النبي» {formatIntervalAr(intervalMinutes)} في الخلفية
          </div>
        )}

        {statusMessage && (
          <p className="rounded-xl border border-[#C9A227]/55 bg-[#141004] p-2.5 text-xs font-bold leading-relaxed text-[#FCE38A]">
            {statusMessage}
          </p>
        )}
      </div>

      {/* 5 Section-Scoped System Permissions */}
      <section className="space-y-2.5 rounded-3xl border-2 border-[#C9A227] bg-[#060502] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#FCE38A]" />
            <h3 className="text-sm font-extrabold text-[#FCE38A]">
              أذونات التشغيل التلقائي بالخلفية
            </h3>
          </div>
          <span className="text-[11px] font-bold text-zinc-400">
            يُطلب عند التشغيل
          </span>
        </div>

        <div className="space-y-2 text-xs">
          {/* 1. الإشعارات */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C9A227]/35 bg-[#0C0A04] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#C9A227]" />
              <span className="font-bold">١. إذن الإشعارات</span>
            </div>
            <button
              type="button"
              onClick={async () => {
                const st = await requestRealNotificationPermission();
                if (st === 'denied') await openNativeOrBrowserSettings();
              }}
              className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold ${
                notifGranted
                  ? 'bg-emerald-600/30 text-emerald-300'
                  : 'bg-[#C9A227] text-black'
              }`}
            >
              {notifGranted ? 'مفعل ✓' : 'تفعيل'}
            </button>
          </div>

          {/* 2. المنبه الدقيق */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C9A227]/35 bg-[#0C0A04] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#C9A227]" />
              <span className="font-bold">٢. المنبه الدقيق ({formatIntervalAr(intervalMinutes)})</span>
            </div>
            <button
              type="button"
              onClick={() => void openNativeExactAlarmSettings()}
              className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold ${
                exactAlarmGranted
                  ? 'bg-emerald-600/30 text-emerald-300'
                  : 'bg-[#C9A227] text-black'
              }`}
            >
              {exactAlarmGranted ? 'مفعل ✓' : 'فتح الإعدادات'}
            </button>
          </div>

          {/* 3. تجاهل تحسين البطارية */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C9A227]/35 bg-[#0C0A04] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <BatteryCharging className="h-4 w-4 text-[#C9A227]" />
              <span className="font-bold">٣. تجاهل تحسين البطارية</span>
            </div>
            <button
              type="button"
              onClick={() => void openNativeBatterySettings()}
              className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold ${
                batteryGranted
                  ? 'bg-emerald-600/30 text-emerald-300'
                  : 'bg-[#C9A227] text-black'
              }`}
            >
              {batteryGranted ? 'مفعل ✓' : 'فتح الإعدادات'}
            </button>
          </div>

          {/* 4. التشغيل بعد إعادة التشغيل */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C9A227]/35 bg-[#0C0A04] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Power className="h-4 w-4 text-[#C9A227]" />
              <span className="font-bold">٤. التشغيل بعد إعادة تشغيل الهاتف</span>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-extrabold ${
                reminderEnabled
                  ? 'bg-emerald-600/30 text-emerald-300'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{reminderEnabled ? 'مفعّل تلقائيًا ✓' : 'يُفعّل مع التشغيل'}</span>
            </span>
          </div>

          {/* 5. العمل في الخلفية */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C9A227]/35 bg-[#0C0A04] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#C9A227]" />
              <span className="font-bold">٥. العمل في الخلفية (بدون إشعار)</span>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  backgroundAlertsEnabled: true,
                  lockScreenKeepAlive: true,
                }))
              }
              className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold ${
                backgroundActive
                  ? 'bg-emerald-600/30 text-emerald-300'
                  : 'bg-[#C9A227] text-black'
              }`}
            >
              {backgroundActive ? 'مفعل ✓' : 'تفعيل'}
            </button>
          </div>
        </div>
      </section>

      {/* Golden Rosary Interactive Ring */}
      <section className="rounded-3xl border-2 border-[#C9A227] bg-[#040301] p-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {TARGET_OPTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  setStats((s) => ({...s, target: t, count: 0}))
                }
                className={`font-mono-num min-h-[32px] rounded-xl border px-2.5 text-xs font-bold ${
                  stats.target === t
                    ? 'border-[#C9A227] bg-[#C9A227] text-black'
                    : 'border-[#C9A227]/40 bg-black text-zinc-300'
                }`}
              >
                {t === 0 ? 'مفتوح' : t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label="صوت حبات السبحة"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                soundEnabled
                  ? 'border-[#C9A227] bg-[#C9A227]/20 text-[#FCE38A]'
                  : 'border-zinc-700 bg-black text-zinc-400'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setStats((s) => ({...s, count: 0}))}
              aria-label="تصفير العداد"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C9A227]/50 bg-black text-[#F3D56B]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Golden Beads Circle + Tap Center */}
        <div className="my-5 flex flex-col items-center justify-center">
          <div className="relative flex h-64 w-64 items-center justify-center">
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full"
              viewBox="0 0 260 260"
            >
              <circle
                cx="130"
                cy="130"
                r="114"
                fill="none"
                stroke="rgba(201,162,39,0.22)"
                strokeWidth="2"
              />
              {Array.from({length: beadCount}).map((_, i) => {
                const angleRad =
                  ((i / beadCount) * 360 - 90) * (Math.PI / 180);
                const cx = 130 + 114 * Math.cos(angleRad);
                const cy = 130 + 114 * Math.sin(angleRad);
                const lit = i < activeBeadIndex;
                return (
                  <circle
                    key={i}
                    cx={cx}
                    cy={cy}
                    r={lit ? 5.2 : 4}
                    fill={lit ? '#FCE38A' : '#1F1A0B'}
                    stroke="#C9A227"
                    strokeWidth={lit ? 1.5 : 1}
                  />
                );
              })}
            </svg>

            <button
              type="button"
              onClick={handleRosaryTap}
              className="z-10 flex h-44 w-44 flex-col items-center justify-center gap-1 rounded-full border-4 border-[#FCE38A] bg-gradient-to-b from-[#FCE38A] via-[#C9A227] to-[#9A7415] p-3 text-center text-black shadow-[0_0_40px_rgba(201,162,39,0.4)] active:scale-95"
            >
              <span className="font-mono-num text-4xl font-extrabold leading-none">
                {stats.count}
              </span>
              {stats.target > 0 && (
                <span className="font-mono-num text-xs font-bold text-black/75">
                  من {stats.target}
                </span>
              )}
              <span className="font-quran mt-1 text-sm font-bold leading-tight">
                صلي على النبي ﷺ
              </span>
            </button>
          </div>
        </div>

        {/* Stats Row + Voice Toggle */}
        <div className="grid grid-cols-3 gap-2 border-t border-[#C9A227]/30 pt-3 text-center">
          <div className="rounded-2xl border border-[#C9A227]/40 bg-[#0A0904] p-2">
            <span className="text-[10px] text-zinc-400">الدورات المكتملة</span>
            <p className="font-mono-num text-base font-bold text-[#FCE38A]">
              {stats.cycles}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C9A227]/40 bg-[#0A0904] p-2">
            <span className="text-[10px] text-zinc-400">الإجمالي الكلي</span>
            <p className="font-mono-num text-base font-bold text-[#C9A227]">
              {stats.totalAllTime}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !sheikhTapVoiceEnabled;
              setSheikhTapVoiceEnabled(next);
              if (!next) {
                stopSharedSalawatAudio();
              }
            }}
            className={`rounded-2xl border p-2 text-center ${
              sheikhTapVoiceEnabled
                ? 'border-[#C9A227] bg-[#C9A227] text-black'
                : 'border-[#C9A227]/40 bg-[#0A0904] text-[#FCE38A]'
            }`}
          >
            <span className="block text-[10px] font-bold">صوت اللمس</span>
            <span className="text-xs font-extrabold">
              {sheikhTapVoiceEnabled ? 'مفعّل' : 'مغلق'}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
};
