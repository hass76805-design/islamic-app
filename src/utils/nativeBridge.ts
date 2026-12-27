import {Capacitor, registerPlugin} from '@capacitor/core';
import {LocalNotifications, ScheduleOptions} from '@capacitor/local-notifications';

export interface ScheduledNativeAlert {
  tag: string;
  title: string;
  body: string;
  prayerName: string;
  voiceId: string;
  timestamp: number;
  audioUrl: string;
  type: string;
  dateKey?: string;
  prayerKey?: string;
  volume?: number;
}

export interface DesktopNativeBridge {
  isElectron: true;
  platform: string;
  scheduleAlerts: (alerts: ScheduledNativeAlert[]) => Promise<boolean>;
  showNotification: (payload: {
    title: string;
    body: string;
    tag: string;
    audioUrl?: string;
  }) => Promise<boolean>;
  dismissPrayerReminder: (dateKey: string, prayerKey: string) => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
  onTriggerAlertAudio?: (
    cb: (payload: {
      audioUrl: string;
      title: string;
      body: string;
      tag: string;
      type?: string;
      prayerName?: string;
      voiceId?: string;
    }) => void,
  ) => () => void;
}

export interface NativeFullScreenAdhanPayload {
  triggerFullScreenAdhan: boolean;
  prayerName?: string;
  voiceId?: string;
  audioUrl?: string;
  type?: string;
  dateKey?: string;
  prayerKey?: string;
  tag?: string;
}

interface NativeAdhanSchedulerPlugin {
  scheduleAllAlerts(opts: {alertsJson: string}): Promise<{scheduled: number}>;
  cancelAllAlerts(): Promise<void>;
  setSalawatConfig?(opts: {
    enabled: boolean;
    intervalMinutes: number;
    audioUrl?: string;
    voiceId?: string;
  }): Promise<{scheduled: boolean; nextAt?: number}>;
  savePrayerConfig?(opts: {configJson: string}): Promise<{saved: boolean}>;
  getSavedLocationPrefs?(): Promise<{
    savedOnce: boolean;
    latitude?: number;
    longitude?: number;
    city?: string;
    country?: string;
    isGps?: boolean;
  }>;
  saveLocationPrefs?(opts: {
    latitude: number;
    longitude: number;
    city: string;
    country: string;
    isGps: boolean;
    savedOnce?: boolean;
  }): Promise<{saved: boolean}>;
  isNativeAudioPlaying?(): Promise<{isPlaying: boolean}>;
  isCallActive?(): Promise<{isCallActive: boolean}>;
  ensurePrayerService?(): Promise<{started: boolean}>;
  dismissPrayerReminder(opts: {dateKey: string; prayerKey: string}): Promise<void>;
  stopActiveAdhan(): Promise<void>;
  scheduleTestAdhan(opts: {
    delaySeconds: number;
    prayerName: string;
    voiceId: string;
    audioUrl: string;
    volume?: number;
    type?: string;
    launchNativePreview?: boolean;
  }): Promise<{scheduledAt: number; previewOnly?: boolean}>;
  scheduleRealTestInOneMinute?(opts: {
    type: string;
    prayerName: string;
    voiceId?: string;
    audioUrl?: string;
  }): Promise<{scheduledAt: number; type?: string; prayerName?: string}>;
  scheduleSequenceTestInOneMinute?(): Promise<{
    scheduled: boolean;
    resultJson: string;
  }>;
  getUpcomingAlarms?(opts: {limit?: number}): Promise<{alarmsJson: string}>;
  getAlarmEventLog?(): Promise<{eventsJson: string}>;
  clearAlarmEventLog?(): Promise<void>;
  getOemBatteryGuide?(): Promise<{guideJson: string}>;
  openOemBatterySettings?(): Promise<{opened: boolean}>;
  downloadVoiceToLocal?(opts: {
    voiceId: string;
    url: string;
  }): Promise<{saved: boolean; path?: string}>;
  deleteLocalVoice?(opts: {
    voiceId: string;
  }): Promise<{deleted: boolean}>;
  consumePendingFullScreenAdhan(): Promise<NativeFullScreenAdhanPayload>;
  consumePendingPostPrayerDua?(): Promise<{
    openPostPrayerDua: boolean;
    prayerName?: string;
  }>;
  addListener(
    eventName: 'nativeFullScreenAdhan',
    listenerFunc: (payload: NativeFullScreenAdhanPayload) => void,
  ): Promise<{remove: () => Promise<void>}>;
  addListener(
    eventName: 'openPostPrayerDua',
    listenerFunc: (payload: {
      openPostPrayerDua: boolean;
      prayerName?: string;
    }) => void,
  ): Promise<{remove: () => Promise<void>}>;
}

const NativeAdhanScheduler = registerPlugin<NativeAdhanSchedulerPlugin>(
  'NativeAdhanScheduler',
);

interface AdhanNativeIosPlugin {
  scheduleAdhanCalendarTriggers(opts: {
    alertsJson: string;
  }): Promise<{scheduled: number}>;
  scheduleTestAdhanTimeInterval(opts: {
    delaySeconds: number;
    prayerName: string;
  }): Promise<{scheduledAt: number}>;
}

const AdhanNativeIos = registerPlugin<AdhanNativeIosPlugin>('AdhanNative');

export type RuntimePlatformKind =
  | 'electron'
  | 'capacitor-android'
  | 'capacitor-ios'
  | 'web';

export function getDesktopBridge(): DesktopNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {desktopNative?: DesktopNativeBridge};
  return win.desktopNative?.isElectron ? win.desktopNative : null;
}

export function detectRuntimePlatform(): RuntimePlatformKind {
  if (getDesktopBridge()) return 'electron';
  try {
    if (Capacitor.isNativePlatform()) {
      const p = Capacitor.getPlatform();
      if (p === 'android') return 'capacitor-android';
      if (p === 'ios') return 'capacitor-ios';
    }
  } catch {
    // ignore
  }
  return 'web';
}

export function getRuntimePlatformLabelAr(): string {
  const kind = detectRuntimePlatform();
  if (kind === 'electron') return 'تطبيق كمبيوتر مستقل (Windows / Mac)';
  if (kind === 'capacitor-android') return 'تطبيق أندرويد الأصلي (APK)';
  if (kind === 'capacitor-ios') return 'تطبيق آيفون الأصلي (iOS IPA)';
  return 'تطبيق ويب مستقل (PWA)';
}

function stableNumericNotificationId(tag: string): number {
  let hash = 2166136261;
  for (let i = 0; i < tag.length; i++) {
    hash ^= tag.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Positive signed 32-bit int (avoid 0)
  return (Math.abs(hash) % 2147483000) + 1;
}

/**
 * Ensures the branded "الإسلامي الذهبي" notification channels exist on Android 8+
 */
export async function ensureBrandedNativeChannels(): Promise<void> {
  if (detectRuntimePlatform() !== 'capacitor-android') return;
  if (!Capacitor.isPluginAvailable('LocalNotifications')) return;
  try {
    await LocalNotifications.createChannel({
      id: 'alzahabi_adhan_channel',
      name: 'الإسلامي الذهبي — الأذان والصلاة',
      description: 'تنبيهات الأذان والإقامة والتذكير قبل الصلاة بصوت المؤذن',
      importance: 5,
      visibility: 1,
      lights: true,
      lightColor: '#C9A227',
      vibration: true,
      sound: 'adhan.mp3',
    });
    await LocalNotifications.createChannel({
      id: 'alzahabi_reminders_channel',
      name: 'الإسلامي الذهبي — الأذكار والصلوات على النبي',
      description: 'تذكير أذكار الصباح والمساء والصلاة على النبي ﷺ',
      importance: 4,
      visibility: 1,
      lights: true,
      lightColor: '#C9A227',
      vibration: true,
    });
  } catch {
    // ignore if unsupported
  }
}

/**
 * Schedules upcoming prayer, pre-adhan, iqamah, azkar, and hourly Salawat alerts
 * natively across Electron Desktop (Windows/Mac), Android (AlarmManager + LocalNotifications),
 * and iOS (UNUserNotificationCenter 64-slot queue).
 */
function normalizeBundledAudioUrl(url: string | undefined, type: string): string {
  if (url && url.startsWith('/') && !url.startsWith('//')) return url;
  if (url && url.startsWith('http')) return url;
  if (type === 'iqamah') return '/audio/iqamah-makkah.mp3';
  if (type === 'qiyam') return '/audio/qiyam-qunut-hisn.mp3';
  if (type === 'pre-adhan') return '/audio/pre-adhan/alafasy-nisa-103.mp3';
  if (type === 'adhan' || type === 'test-adhan') return '/adhan-sounds/makkah.mp3';
  return url || '';
}

export async function downloadNativeVoiceFile(
  voiceId: string,
  url: string,
): Promise<boolean> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return false;
  }
  try {
    const res = await NativeAdhanScheduler.downloadVoiceToLocal?.({voiceId, url});
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function deleteNativeVoiceFile(voiceId: string): Promise<boolean> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return false;
  }
  try {
    const res = await NativeAdhanScheduler.deleteLocalVoice?.({voiceId});
    return Boolean(res?.deleted);
  } catch {
    return false;
  }
}

export function isLocalBootPersistenceReady(): boolean {
  const platform = detectRuntimePlatform();
  if (platform === 'capacitor-android') {
    return Capacitor.isPluginAvailable('NativeAdhanScheduler');
  }
  if (platform === 'capacitor-ios') {
    return Capacitor.isPluginAvailable('LocalNotifications');
  }
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem('alzahabi_native_alerts_cache_v1');
    return Boolean(raw && raw.length > 2);
  } catch {
    return false;
  }
}

export async function syncAlertsToNativePlatform(
  alerts: ScheduledNativeAlert[],
): Promise<void> {
  const now = Date.now();
  const futureAlerts = alerts
    .filter((a) => a && typeof a.timestamp === 'number' && a.timestamp > now + 1500)
    .map((a) =>
      a.type === 'adhan' ||
      a.type === 'iqamah' ||
      a.type === 'qiyam' ||
      a.type === 'pre-adhan' ||
      a.type === 'test-adhan'
        ? {...a, audioUrl: normalizeBundledAudioUrl(a.audioUrl, a.type)}
        : a,
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  // Persist locally so Android BackgroundRunner / BootReceiver / Desktop offline restarts always have it
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(
        'alzahabi_native_alerts_cache_v1',
        JSON.stringify(futureAlerts.slice(0, 120)),
      );
    }
  } catch {
    // ignore storage quota
  }

  // 1. Electron Desktop (Windows + macOS)
  const desktop = getDesktopBridge();
  if (desktop) {
    try {
      await desktop.scheduleAlerts(futureAlerts);
    } catch {
      // ignore IPC failure
    }
  }

  // 2. Capacitor Native Android & iOS
  const platform = detectRuntimePlatform();
  if (platform === 'capacitor-android' || platform === 'capacitor-ios') {
    let androidNativeScheduled = 0;

    if (platform === 'capacitor-android') {
      await ensureBrandedNativeChannels();
      if (Capacitor.isPluginAvailable('NativeAdhanScheduler')) {
        try {
          if (futureAlerts.length === 0) {
            await NativeAdhanScheduler.cancelAllAlerts();
          } else {
            const res = await NativeAdhanScheduler.scheduleAllAlerts({
              alertsJson: JSON.stringify(futureAlerts.slice(0, 180)),
            });
            androidNativeScheduled = res?.scheduled || 0;
          }
        } catch {
          // fallback to Capacitor LocalNotifications below
        }
      }
    }

    if (Capacitor.isPluginAvailable('LocalNotifications')) {
      try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display === 'granted') {
          const pending = await LocalNotifications.getPending();
          const savedIdsRaw =
            typeof window !== 'undefined'
              ? window.localStorage.getItem('alzahabi_scheduled_notif_ids_v1')
              : null;
          let savedIds: number[] = [];
          try {
            if (savedIdsRaw) {
              const parsed = JSON.parse(savedIdsRaw);
              if (Array.isArray(parsed)) {
                savedIds = parsed.filter((id) => typeof id === 'number');
              }
            }
          } catch {
            savedIds = [];
          }
          const idsToCancel = Array.from(
            new Set([
              ...pending.notifications.map((n) => n.id),
              ...savedIds,
            ]),
          );
          if (idsToCancel.length > 0) {
            await LocalNotifications.cancel({
              notifications: idsToCancel.map((id) => ({id})),
            });
          }

          if (futureAlerts.length === 0) {
            if (typeof window !== 'undefined') {
              window.localStorage.setItem(
                'alzahabi_scheduled_notif_ids_v1',
                '[]',
              );
            }
            return;
          }

          // Never show top visual notifications for Salawat (audio-only requirement),
          // and on Android NEVER duplicate prayer alarms — NativeAdhanScheduler / AlarmManager owns them exclusively.
          const nonSalawatAlerts = futureAlerts.filter(
            (item) => item.type !== 'salawat',
          );
          const alertsForLocalNotif =
            platform === 'capacitor-android'
              ? nonSalawatAlerts.filter(
                  (item) =>
                    item.type !== 'adhan' &&
                    item.type !== 'iqamah' &&
                    item.type !== 'qiyam' &&
                    item.type !== 'pre-adhan' &&
                    item.type !== 'post-adhan-dua',
                )
              : nonSalawatAlerts;

          // iOS hard-caps pending local notifications at 64; prioritize critical prayer alerts first.
          const iosPriority = (t: string): number => {
            if (t === 'adhan' || t === 'iqamah' || t === 'qiyam') return 0;
            if (t === 'pre-adhan' || t === 'post-adhan-dua') return 1;
            if (t === 'kahf' || t === 'morning-azkar' || t === 'evening-azkar') {
              return 2;
            }
            if (t === 'salawat' || t === 'post-prayer-azkar') return 3;
            return 4;
          };

          const ordered =
            platform === 'capacitor-ios'
              ? [...alertsForLocalNotif].sort(
                  (a, b) =>
                    iosPriority(a.type) - iosPriority(b.type) ||
                    a.timestamp - b.timestamp,
                )
              : alertsForLocalNotif;

          const maxSlots = platform === 'capacitor-ios' ? 56 : 120;
          const sliced = ordered.slice(0, maxSlots);

          if (sliced.length > 0) {
            const notifications: ScheduleOptions['notifications'] = sliced.map(
              (item) => ({
                id: stableNumericNotificationId(item.tag),
                title: item.title || 'الإسلامي الذهبي',
                body: item.body || 'الإسلامي الذهبي',
                schedule: {
                  at: new Date(item.timestamp),
                  allowWhileIdle: true,
                },
                isExactNotification: true,
                foreground: true,
                channelId:
                  item.type === 'adhan' ||
                  item.type === 'iqamah' ||
                  item.type === 'qiyam'
                    ? 'alzahabi_adhan_channel'
                    : 'alzahabi_reminders_channel',
                sound:
                  item.type === 'adhan' ||
                  item.type === 'iqamah' ||
                  item.type === 'qiyam'
                    ? 'adhan.mp3'
                    : undefined,
                smallIcon: 'ic_stat_icon_config_sample',
                iconColor: '#C9A227',
                extra: {
                  id: item.tag,
                  tag: item.tag,
                  type: item.type,
                  audioUrl: item.audioUrl,
                  prayerNameAr: item.prayerName,
                  voiceId: item.voiceId,
                  dateKey: item.dateKey || '',
                  prayerKey: item.prayerKey || '',
                },
              }),
            );
            await LocalNotifications.schedule({notifications});
            if (typeof window !== 'undefined') {
              window.localStorage.setItem(
                'alzahabi_scheduled_notif_ids_v1',
                JSON.stringify(notifications.map((n) => n.id)),
              );
            }
          } else if (typeof window !== 'undefined') {
            window.localStorage.setItem(
              'alzahabi_scheduled_notif_ids_v1',
              '[]',
            );
          }

          if (
            platform === 'capacitor-ios' &&
            Capacitor.isPluginAvailable('AdhanNative')
          ) {
            try {
              await AdhanNativeIos.scheduleAdhanCalendarTriggers({
                alertsJson: JSON.stringify(sliced),
              });
            } catch {
              // ignore if plugin unavailable
            }
          }
        }
      } catch {
        // ignore Capacitor LocalNotifications errors
      }
    }
  }
}

export async function stopActiveNativeAdhan(): Promise<void> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      await NativeAdhanScheduler.stopActiveAdhan();
    } catch {
      // ignore
    }
  }
}

export async function setNativeSalawatConfig(
  enabled: boolean,
  intervalMinutes = 10,
  audioUrl = '/audio/salawat-alafasy.mp3',
  voiceId = 'salawat-alafasy',
): Promise<void> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      await NativeAdhanScheduler.setSalawatConfig?.({
        enabled,
        intervalMinutes,
        audioUrl,
        voiceId,
      });
    } catch {
      // ignore
    }
  }
}

export async function syncNativePrayerConfig(config: Record<string, unknown>): Promise<void> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      await NativeAdhanScheduler.savePrayerConfig?.({
        configJson: JSON.stringify(config),
      });
    } catch {
      // ignore
    }
  }
}

export async function ensureNativePrayerService(): Promise<void> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      await NativeAdhanScheduler.ensurePrayerService?.();
    } catch {
      // ignore
    }
  }
}

export async function getSavedNativeLocationPrefs(): Promise<{
  savedOnce: boolean;
  latitude?: number;
  longitude?: number;
  city?: string;
  country?: string;
  isGps?: boolean;
} | null> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      return (await NativeAdhanScheduler.getSavedLocationPrefs?.()) || null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function saveNativeLocationPrefs(opts: {
  latitude: number;
  longitude: number;
  city: string;
  country: string;
  isGps: boolean;
  savedOnce?: boolean;
}): Promise<void> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      await NativeAdhanScheduler.saveLocationPrefs?.(opts);
    } catch {
      // ignore
    }
  }
}

export async function checkIsNativeAudioPlaying(): Promise<boolean> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      const res = await NativeAdhanScheduler.isNativeAudioPlaying?.();
      return Boolean(res?.isPlaying);
    } catch {
      return false;
    }
  }
  return false;
}

export async function isNativeCallActive(): Promise<boolean> {
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      const res = await NativeAdhanScheduler.isCallActive?.();
      return Boolean(res?.isCallActive);
    } catch {
      return false;
    }
  }
  return false;
}

export async function dismissNativePrayerReminder(
  dateKey: string,
  prayerKey: string,
): Promise<void> {
  const desktop = getDesktopBridge();
  if (desktop) {
    try {
      await desktop.dismissPrayerReminder(dateKey, prayerKey);
    } catch {
      // ignore
    }
  }
  if (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      await NativeAdhanScheduler.dismissPrayerReminder({dateKey, prayerKey});
    } catch {
      // ignore
    }
  }
}

export async function triggerBrandedNativeNotification(
  title: string,
  body: string,
  tag: string,
  audioUrl?: string,
): Promise<boolean> {
  const desktop = getDesktopBridge();
  if (desktop) {
    try {
      await desktop.showNotification({title, body, tag, audioUrl});
      return true;
    } catch {
      return false;
    }
  }

  const platform = detectRuntimePlatform();
  if (
    (platform === 'capacitor-android' || platform === 'capacitor-ios') &&
    Capacitor.isPluginAvailable('LocalNotifications')
  ) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: stableNumericNotificationId(tag),
              title: title || 'الإسلامي الذهبي',
              body,
              schedule: {at: new Date(Date.now() + 250), allowWhileIdle: true},
              channelId: 'alzahabi_adhan_channel',
              smallIcon: 'ic_stat_icon_config_sample',
              iconColor: '#C9A227',
            },
          ],
        });
        return true;
      }
    } catch {
      // fallback to web Notification
    }
  }
  return false;
}

export interface NativeNotificationTriggerPayload {
  title?: string;
  body?: string;
  tag?: string;
  type?: string;
  audioUrl?: string;
  prayerNameAr?: string;
  voiceId?: string;
  dateKey?: string;
  prayerKey?: string;
}

/**
 * Listens for native Android/iOS Capacitor LocalNotifications received or tapped events
 */
export function subscribeNativeLocalNotificationEvents(
  onTrigger: (payload: NativeNotificationTriggerPayload) => void,
): () => void {
  const platform = detectRuntimePlatform();
  if (
    (platform !== 'capacitor-android' && platform !== 'capacitor-ios') ||
    !Capacitor.isPluginAvailable('LocalNotifications')
  ) {
    return () => {};
  }

  const handles: Array<{remove: () => Promise<void>}> = [];
  let disposed = false;

  void LocalNotifications.addListener('localNotificationReceived', (notif) => {
    const extra = (notif.extra || {}) as Record<string, string | undefined>;
    onTrigger({
      title: notif.title,
      body: notif.body,
      tag: extra.tag,
      type: extra.type,
      audioUrl: extra.audioUrl,
      prayerNameAr: extra.prayerNameAr,
      voiceId: extra.voiceId,
      dateKey: extra.dateKey,
      prayerKey: extra.prayerKey,
    });
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handles.push(h);
    })
    .catch(() => {});

  void LocalNotifications.addListener(
    'localNotificationActionPerformed',
    (event) => {
      const notif = event.notification;
      const extra = (notif?.extra || {}) as Record<string, string | undefined>;
      onTrigger({
        title: notif?.title,
        body: notif?.body,
        tag: extra.tag,
        type: extra.type,
        audioUrl: extra.audioUrl,
        prayerNameAr: extra.prayerNameAr,
        voiceId: extra.voiceId,
        dateKey: extra.dateKey,
        prayerKey: extra.prayerKey,
      });
    },
  )
    .then((h) => {
      if (disposed) void h.remove();
      else handles.push(h);
    })
    .catch(() => {});

  return () => {
    disposed = true;
    for (const h of handles) {
      void h.remove().catch(() => {});
    }
  };
}

export async function scheduleTestAdhanIn30Seconds(opts: {
  prayerName: string;
  voiceId: string;
  audioUrl: string;
  volume?: number;
  delaySeconds?: number;
  type?: 'adhan' | 'iqamah' | 'pre-adhan' | 'qiyam';
}): Promise<number> {
  const delaySeconds = opts.delaySeconds ?? 30;
  const scheduledAt = Date.now() + delaySeconds * 1000;
  const platform = detectRuntimePlatform();
  const alertType = opts.type || 'adhan';

  const localAudioUrl = normalizeBundledAudioUrl(opts.audioUrl, alertType);

  if (
    platform === 'capacitor-android' &&
    Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    try {
      await NativeAdhanScheduler.scheduleTestAdhan({
        delaySeconds: 0,
        prayerName: opts.prayerName,
        voiceId: opts.voiceId,
        audioUrl: localAudioUrl,
        volume: opts.volume ?? 1.0,
        type: alertType,
      });
    } catch {
      // never schedule a real alarm for previews
    }
    return 0;
  }

  if (
    platform === 'capacitor-ios' &&
    Capacitor.isPluginAvailable('AdhanNative')
  ) {
    try {
      await AdhanNativeIos.scheduleTestAdhanTimeInterval({
        delaySeconds,
        prayerName: opts.prayerName,
      });
    } catch {
      // ignore fallback to LocalNotifications
    }
  }

  if (
    (platform === 'capacitor-android' || platform === 'capacitor-ios') &&
    Capacitor.isPluginAvailable('LocalNotifications')
  ) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: stableNumericNotificationId('test-adhan-30s'),
              title: `🕌 حان الآن وقت صلاة ${opts.prayerName}`,
              body: `اختبار الأذان — ${opts.prayerName}`,
              schedule: {at: new Date(scheduledAt), allowWhileIdle: true},
              channelId: 'alzahabi_adhan_channel',
              sound: 'adhan.mp3',
              smallIcon: 'ic_stat_icon_config_sample',
              iconColor: '#C9A227',
              extra: {
                tag: 'test-adhan-30s',
                type: alertType,
                audioUrl: localAudioUrl,
                prayerNameAr: opts.prayerName,
                voiceId: opts.voiceId,
              },
            },
          ],
        });
        return scheduledAt;
      }
    } catch {
      // fall through
    }
  }

  const desktop = getDesktopBridge();
  if (desktop) {
    try {
      await desktop.scheduleAlerts([
        {
          tag: 'test-adhan-30s',
          title: '🕌 تجربة الأذان بملء الشاشة',
          body: `اختبار الأذان — ${opts.prayerName}`,
          prayerName: opts.prayerName,
          voiceId: opts.voiceId,
          timestamp: scheduledAt,
          audioUrl: localAudioUrl,
          type: 'adhan',
          volume: opts.volume ?? 1.0,
        },
      ]);
      return scheduledAt;
    } catch {
      // ignore
    }
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      reg.active?.postMessage({
        type: 'SCHEDULE_TEST_ADHAN_30S',
        payload: {
          delayMs: delaySeconds * 1000,
          prayerName: opts.prayerName,
          voiceId: opts.voiceId,
          audioUrl: localAudioUrl,
        },
      });
    } catch {
      // ignore
    }
  }

  return scheduledAt;
}

export async function consumePendingNativeFullScreenAdhan(): Promise<NativeFullScreenAdhanPayload | null> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return null;
  }
  try {
    const res = await NativeAdhanScheduler.consumePendingFullScreenAdhan();
    return res?.triggerFullScreenAdhan ? res : null;
  } catch {
    return null;
  }
}

export function subscribeNativeFullScreenAdhan(
  onTrigger: (payload: NativeFullScreenAdhanPayload) => void,
): () => void {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return () => {};
  }
  let disposed = false;
  let handle: {remove: () => Promise<void>} | null = null;

  void NativeAdhanScheduler.addListener('nativeFullScreenAdhan', (payload) => {
    if (payload?.triggerFullScreenAdhan) {
      onTrigger(payload);
    }
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handle = h;
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (handle) void handle.remove().catch(() => {});
  };
}

export async function consumePendingPostPrayerDua(): Promise<{
  openPostPrayerDua: boolean;
  prayerName?: string;
} | null> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return null;
  }
  try {
    const res = await NativeAdhanScheduler.consumePendingPostPrayerDua?.();
    return res?.openPostPrayerDua ? res : null;
  } catch {
    return null;
  }
}

export function subscribeOpenPostPrayerDua(
  onOpen: (payload: {openPostPrayerDua: boolean; prayerName?: string}) => void,
): () => void {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return () => {};
  }
  let disposed = false;
  let handle: {remove: () => Promise<void>} | null = null;

  void NativeAdhanScheduler.addListener('openPostPrayerDua', (payload) => {
    if (payload?.openPostPrayerDua) {
      onOpen(payload);
    }
  })
    .then((h) => {
      if (disposed) void h.remove();
      else handle = h;
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (handle) void handle.remove().catch(() => {});
  };
}

export type UnifiedAlertEventType =
  | 'pre-adhan'
  | 'adhan'
  | 'iqamah'
  | 'post-adhan-dua'
  | 'qiyam'
  | 'eid'
  | 'iftar'
  | 'tawasih';

export async function launchNativeAlertPreview(opts: {
  type: UnifiedAlertEventType;
  prayerName: string;
  voiceId?: string;
  audioUrl?: string;
}): Promise<boolean> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return false;
  }
  try {
    await NativeAdhanScheduler.scheduleTestAdhan({
      delaySeconds: 0,
      prayerName: opts.prayerName,
      voiceId: opts.voiceId || '',
      audioUrl: opts.audioUrl || '',
      type: opts.type,
      launchNativePreview: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function scheduleRealAlarmTestIn60s(opts: {
  type: UnifiedAlertEventType;
  prayerName: string;
  voiceId?: string;
  audioUrl?: string;
}): Promise<number> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return 0;
  }
  try {
    const res = await NativeAdhanScheduler.scheduleRealTestInOneMinute?.({
      type: opts.type,
      prayerName: opts.prayerName,
      voiceId: opts.voiceId || '',
      audioUrl: opts.audioUrl || '',
    });
    return res?.scheduledAt || 0;
  } catch {
    return 0;
  }
}

export interface UpcomingNativeAlarm {
  reqCode: number;
  type: string;
  prayerKey?: string;
  prayerName: string;
  dateKey?: string;
  title?: string;
  timeText: string;
  triggerAtMs: number;
  voiceName: string;
  useAlarmClock: boolean;
  bookedInSystem: boolean;
}

export interface NativeAlarmEventEntry {
  timestamp: number;
  timeText: string;
  type: string;
  prayerName: string;
  voiceName: string;
  status: 'FIRED' | 'SKIPPED_CALL' | 'SKIPPED_DUPLICATE' | 'FAILED' | string;
  reason: string;
}

export interface NativeOemBatteryGuide {
  vendorKey: string;
  vendorName: string;
  manufacturer: string;
  model: string;
  summary: string;
  steps: string[];
}

export async function getUpcomingNativeAlarms(
  limit = 20,
): Promise<UpcomingNativeAlarm[]> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return [];
  }
  try {
    const res = await NativeAdhanScheduler.getUpcomingAlarms?.({limit});
    const parsed = JSON.parse(res?.alarmsJson || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function getNativeAlarmEventLog(): Promise<NativeAlarmEventEntry[]> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return [];
  }
  try {
    const res = await NativeAdhanScheduler.getAlarmEventLog?.();
    const parsed = JSON.parse(res?.eventsJson || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function clearNativeAlarmEventLog(): Promise<void> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return;
  }
  try {
    await NativeAdhanScheduler.clearAlarmEventLog?.();
  } catch {
    // ignore
  }
}

export async function getNativeOemBatteryGuide(): Promise<NativeOemBatteryGuide | null> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return null;
  }
  try {
    const res = await NativeAdhanScheduler.getOemBatteryGuide?.();
    const parsed = JSON.parse(res?.guideJson || '{}');
    return parsed?.vendorKey ? parsed : null;
  } catch {
    return null;
  }
}

export async function openNativeOemBatterySettings(): Promise<boolean> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return false;
  }
  try {
    const res = await NativeAdhanScheduler.openOemBatterySettings?.();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function scheduleFullSequenceTestIn60s(): Promise<{
  scheduled: boolean;
  bookedCount: number;
  steps: Array<{type: string; title: string; triggerAtMs: number; booked: boolean}>;
}> {
  if (
    detectRuntimePlatform() !== 'capacitor-android' ||
    !Capacitor.isPluginAvailable('NativeAdhanScheduler')
  ) {
    return {scheduled: false, bookedCount: 0, steps: []};
  }
  try {
    const res = await NativeAdhanScheduler.scheduleSequenceTestInOneMinute?.();
    const parsed = JSON.parse(res?.resultJson || '{}');
    return {
      scheduled: Boolean(parsed?.scheduled),
      bookedCount: Number(parsed?.bookedCount || 0),
      steps: Array.isArray(parsed?.steps) ? parsed.steps : [],
    };
  } catch {
    return {scheduled: false, bookedCount: 0, steps: []};
  }
}

export function exportAllLocalStorageBackup(): string {
  if (typeof window === 'undefined') return '{}';
  const snapshot: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (!k) continue;
    if (k.startsWith('alzahabi_') || k.startsWith('ana_muslim_')) {
      const val = window.localStorage.getItem(k);
      if (val !== null) snapshot[k] = val;
    }
  }
  return JSON.stringify(
    {
      app: 'الإسلامي الذهبي',
      exportedAt: new Date().toISOString(),
      data: snapshot,
    },
    null,
    2,
  );
}

export function importAllLocalStorageBackup(rawJson: string): number {
  if (typeof window === 'undefined') return 0;
  const parsed = JSON.parse(rawJson) as {data?: Record<string, string>};
  if (!parsed || typeof parsed.data !== 'object' || !parsed.data) {
    throw new Error('ملف النسخ الاحتياطي غير صالح');
  }
  let count = 0;
  for (const [k, v] of Object.entries(parsed.data)) {
    if (
      (k.startsWith('alzahabi_') || k.startsWith('ana_muslim_')) &&
      typeof v === 'string'
    ) {
      window.localStorage.setItem(k, v);
      count++;
    }
  }
  return count;
}
