import {App} from '@capacitor/app';
import {
  Capacitor,
  type PermissionState as CapPermissionState,
  registerPlugin,
} from '@capacitor/core';
import {Geolocation} from '@capacitor/geolocation';
import {LocalNotifications} from '@capacitor/local-notifications';
import {PushNotifications} from '@capacitor/push-notifications';

export type RealPermissionStatus = 'granted' | 'denied' | 'prompt' | 'unsupported';

export type AppPermissionKey =
  | 'notifications'
  | 'location'
  | 'exactAlarm'
  | 'backgroundActivity'
  | 'battery'
  | 'bootCompleted'
  | 'overlay'
  | 'doNotDisturb'
  | 'fullScreenIntent'
  | 'phoneState';

export type AdhanSixPermissionKey =
  | 'notifications'
  | 'exactAlarm'
  | 'fullScreenIntent'
  | 'overlay'
  | 'battery'
  | 'backgroundActivity'
  | 'location'
  | 'phoneState';

export interface PermissionEntryState {
  key: AppPermissionKey;
  status: RealPermissionStatus;
  granted: boolean;
  nameAr: string;
  descAr: string;
  badgeLabelAr: string;
  fineGranted?: boolean;
  unsupportedOnDevice?: boolean;
}

export type RealPermissionSnapshot = Record<
  AppPermissionKey,
  PermissionEntryState
>;

export interface IslamiSettingsNativePlugin {
  openBatterySettings(): Promise<{success: boolean}>;
  openExactAlarmSettings(): Promise<{success: boolean}>;
  openOverlaySettings(): Promise<{success: boolean}>;
  checkPermissionsStatus?(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
}

export const IslamiSettings = registerPlugin<IslamiSettingsNativePlugin>(
  'IslamiSettings',
);

interface SystemPermissionsNativePlugin {
  checkSpecialPermissions(): Promise<
    Partial<Record<AppPermissionKey | 'fineLocation' | 'coarseLocation', string>> & {
      canScheduleExactAlarms?: boolean;
      exactAlarmSupported?: boolean;
      isIgnoringBatteryOptimizations?: boolean;
      isBackgroundRestricted?: boolean;
      isBootReceiverEnabled?: boolean;
      fineLocationGranted?: boolean;
      canUseFullScreenIntent?: boolean;
      phoneStateGranted?: boolean;
    }
  >;
  requestOverlayPermission(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  requestBatteryOptimization(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  requestExactAlarmPermission(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  openBackgroundSettings?(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  openBootAutostartSettings?(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  requestFineLocationPermission?(): Promise<
    Partial<Record<AppPermissionKey | 'fineLocation', string>>
  >;
  openLocationSettings?(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  requestDoNotDisturbPermission(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  requestPostNotifications?(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  openNotificationSettings?(): Promise<
    Partial<Record<AppPermissionKey, string>>
  >;
  requestFullScreenIntentPermission?(): Promise<
    Partial<Record<AppPermissionKey, string>> & {
      canUseFullScreenIntent?: boolean;
    }
  >;
  requestPhoneStatePermission?(): Promise<
    Partial<Record<AppPermissionKey, string>> & {
      phoneStateGranted?: boolean;
    }
  >;
  openPhoneSettings?(): Promise<Partial<Record<AppPermissionKey, string>>>;
  getFirstRunWizardCompleted?(): Promise<{completed: boolean}>;
  setFirstRunWizardCompleted?(opts: {completed: boolean}): Promise<{
    completed: boolean;
  }>;
  clearLegacyFlagsAndCheck?(): Promise<
    Partial<Record<AppPermissionKey | 'fineLocation' | 'coarseLocation', string>>
  >;
  openAppSettings(): Promise<Partial<Record<AppPermissionKey, string>>>;
}

export const SystemPermissions = registerPlugin<SystemPermissionsNativePlugin>(
  'SystemPermissions',
);

interface AdhanNativeIosPermPlugin {
  requestNotificationPermissions(): Promise<{
    granted: boolean;
    status: string;
    criticalAlert?: boolean;
  }>;
  requestLocationAlways(): Promise<{
    granted: boolean;
    status: string;
    always?: boolean;
    precise?: boolean;
  }>;
  checkPermissionsStatus(): Promise<{
    notifications: string;
    criticalAlert?: boolean;
    location: string;
    locationPrecise?: boolean;
    locationAlways?: boolean;
    backgroundRefresh?: string;
  }>;
  openAppSettings(): Promise<{opened: boolean}>;
}

const AdhanNativeIos = registerPlugin<AdhanNativeIosPermPlugin>('AdhanNative');

interface LegacyNativeAdhanBridge {
  getPermissionStatus?: () => Partial<
    Record<AppPermissionKey, boolean | string>
  >;
  requestAllPermissions?: () => Promise<
    Partial<Record<AppPermissionKey, boolean | string>>
  >;
  requestPermission?: (key: AppPermissionKey) => Promise<boolean | string>;
  openAppSettings?: () => Promise<boolean> | boolean;
}

function getLegacyNativeBridge(): LegacyNativeAdhanBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {AlZahabiAdhan?: LegacyNativeAdhanBridge};
  return win.AlZahabiAdhan || null;
}

export function isNativeCapacitorAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isDesktopElectron(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as unknown as {desktopNative?: {isElectron?: boolean}})
      .desktopNative?.isElectron,
  );
}

function hasIslamiSettingsPlugin(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('IslamiSettings')
    );
  } catch {
    return false;
  }
}

function hasSystemPermissionsPlugin(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('SystemPermissions')
    );
  } catch {
    return false;
  }
}

export function isNativeCapacitorIos(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  } catch {
    return false;
  }
}

function hasAdhanNativeIosPlugin(): boolean {
  try {
    return (
      isNativeCapacitorIos() && Capacitor.isPluginAvailable('AdhanNative')
    );
  } catch {
    return false;
  }
}

function mapCapacitorPermission(
  state: CapPermissionState | string | undefined,
): RealPermissionStatus {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  if (state === 'prompt' || state === 'prompt-with-rationale') return 'prompt';
  return 'prompt';
}

export function formatPermissionStatusAr(status: RealPermissionStatus): string {
  if (status === 'granted') return 'مفعل ✓';
  if (status === 'denied') return 'محظور - افتح الإعدادات';
  if (status === 'unsupported') return 'اضغط للتفعيل من الإعدادات';
  return 'غير مفعل - اضغط للتفعيل';
}

export function formatShortPermissionBadgeAr(
  status: RealPermissionStatus,
): string {
  if (status === 'granted') return 'مفعل ✓';
  if (status === 'denied') return 'محظور - افتح الإعدادات';
  if (status === 'unsupported') return 'اضغط للتفعيل من الإعدادات';
  return 'غير مفعل - اضغط للتفعيل';
}

let sessionGlobalAudioContext: AudioContext | null = null;

export function getOrCreateGlobalAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext})
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sessionGlobalAudioContext) {
    sessionGlobalAudioContext = new AudioCtx();
  }
  if (sessionGlobalAudioContext.state === 'suspended') {
    sessionGlobalAudioContext.resume().catch(() => {});
  }
  return sessionGlobalAudioContext;
}

export function setSessionAudioUnlocked(val: boolean) {
  if (val) {
    getOrCreateGlobalAudioContext();
  }
}

export function isSessionAudioUnlocked(): boolean {
  return Boolean(
    sessionGlobalAudioContext && sessionGlobalAudioContext.state === 'running',
  );
}

async function queryBrowserPermission(
  name: string,
): Promise<PermissionState | null> {
  if (
    typeof navigator === 'undefined' ||
    !('permissions' in navigator) ||
    typeof navigator.permissions?.query !== 'function'
  ) {
    return null;
  }
  try {
    const res = await navigator.permissions.query({
      name: name as PermissionName,
    });
    return res.state;
  } catch {
    return null;
  }
}

function normalizeBridgeStatus(
  val: boolean | string | undefined,
): RealPermissionStatus | null {
  if (val === true || val === 'granted') return 'granted';
  if (val === false || val === 'denied') return 'denied';
  if (val === 'prompt' || val === 'default' || val === 'prompt-with-rationale') {
    return 'prompt';
  }
  return null;
}

// ===== FIX: تأكيد المستخدم بنفسه - مش كلام الأندرويد =====
export const EXACT_ALARM_CONFIRMED_KEY = 'alzahabi_exact_alarm_confirmed_v1';
export const BACKGROUND_CONFIRMED_KEY = 'alzahabi_background_confirmed_v1';

export function isExactAlarmConfirmedByUser(): boolean {
  if (typeof window === 'undefined') return false;
  try { return window.localStorage.getItem(EXACT_ALARM_CONFIRMED_KEY) === '1'; } catch { return false; }
}
export function isBackgroundConfirmedByUser(): boolean {
  if (typeof window === 'undefined') return false;
  try { return window.localStorage.getItem(BACKGROUND_CONFIRMED_KEY) === '1'; } catch { return false; }
}
export function markExactAlarmConfirmedByUser() {
  try { window.localStorage.setItem(EXACT_ALARM_CONFIRMED_KEY, '1'); } catch {}
}
export function markBackgroundConfirmedByUser() {
  try { window.localStorage.setItem(BACKGROUND_CONFIRMED_KEY, '1'); } catch {}
}

export const INITIAL_REAL_PERMISSION_SNAPSHOT: RealPermissionSnapshot = {
  notifications: {
    key: 'notifications',
    status: 'prompt',
    granted: false,
    nameAr: 'إذن الإشعارات (POST_NOTIFICATIONS)',
    descAr: 'إظهار إشعارات الأذان والتنبيهات المسبقة من النظام حتى عند إغلاق التطبيق',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  location: {
    key: 'location',
    status: 'prompt',
    granted: false,
    nameAr: 'الموقع الدقيق (ACCESS_FINE_LOCATION)',
    descAr: 'حساب مواقيت الصلاة واتجاه القبلة بدقة حسب موقعك الفعلي',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  exactAlarm: {
    key: 'exactAlarm',
    status: 'prompt',
    granted: false,
    nameAr: 'إذن المنبه الدقيق (SCHEDULE_EXACT_ALARM)',
    descAr: 'تشغيل الأذان في اللحظة المحددة تمامًا دون تأخير من نظام أندرويد',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  backgroundActivity: {
    key: 'backgroundActivity',
    status: 'prompt',
    granted: false,
    nameAr: 'التشغيل في الخلفية (FOREGROUND_SERVICE)',
    descAr: 'تشغيل خدمة الأذان في الخلفية بشكل مستمر دون أن يوقفها النظام',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  battery: {
    key: 'battery',
    status: 'prompt',
    granted: false,
    nameAr: 'تجاهل تحسين البطارية (REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)',
    descAr: 'عشان الأذان يرن في وقته حتى لو البطارية هتخلص أو الموبايل مقفول',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  bootCompleted: {
    key: 'bootCompleted',
    status: 'prompt',
    granted: false,
    nameAr: 'التشغيل بعد إعادة التشغيل (RECEIVE_BOOT_COMPLETED)',
    descAr: 'إعادة جدولة منبهات الأذان الخمسة تلقائياً بعد إغلاق الموبايل وفتحه',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  overlay: {
    key: 'overlay',
    status: 'prompt',
    granted: false,
    nameAr: 'العرض فوق التطبيقات (SYSTEM_ALERT_WINDOW)',
    descAr: 'إظهار شاشة «الأذان الآن» فوق قفل الشاشة والتطبيقات الأخرى وقت الصلاة',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  doNotDisturb: {
    key: 'doNotDisturb',
    status: 'prompt',
    granted: false,
    nameAr: 'تجاوز عدم الإزعاج (ACCESS_NOTIFICATION_POLICY)',
    descAr: 'السماح بإسماع الأذان وقت الصلاة حتى مع تفعيل وضع عدم الإزعاج',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  fullScreenIntent: {
    key: 'fullScreenIntent',
    status: 'prompt',
    granted: false,
    nameAr: 'شاشة الأذان على القفل (USE_FULL_SCREEN_INTENT)',
    descAr: 'فتح شاشة الأذان مباشرة فوق شاشة القفل عند دخول وقت الصلاة',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
  phoneState: {
    key: 'phoneState',
    status: 'prompt',
    granted: false,
    nameAr: 'حالة المكالمات (READ_PHONE_STATE)',
    descAr: 'عدم مقاطعة مكالماتك الهاتفية أثناء رفع الأذان',
    badgeLabelAr: 'غير مفعل - اضغط للتفعيل',
  },
};

export async function readRealPermissionsSnapshot(): Promise<RealPermissionSnapshot> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return INITIAL_REAL_PERMISSION_SNAPSHOT;
  }
  const native = isNativeCapacitor();
  const nativeAndroid = isNativeCapacitorAndroid();
  const nativeIos = isNativeCapacitorIos();
  const legacyStatus = getLegacyNativeBridge()?.getPermissionStatus?.() || {};
  let specialNativeStatus: Record<string, string | boolean | undefined> = {};
  if (hasIslamiSettingsPlugin()) {
    try {
      const islamiSnap = await IslamiSettings.checkPermissionsStatus?.();
      if (islamiSnap) specialNativeStatus = {...specialNativeStatus, ...islamiSnap};
    } catch {}
  }
  if (hasSystemPermissionsPlugin()) {
    try {
      const sysSnap = await SystemPermissions.checkSpecialPermissions();
      specialNativeStatus = {...specialNativeStatus, ...sysSnap};
    } catch {}
  }
  if (hasAdhanNativeIosPlugin()) {
    try {
      const iosSnap = await AdhanNativeIos.checkPermissionsStatus();
      specialNativeStatus = {...specialNativeStatus, ...iosSnap};
    } catch {}
  }
  let notifStatus: RealPermissionStatus = 'unsupported';
  const specialNotif = normalizeBridgeStatus(specialNativeStatus.notifications as string | boolean | undefined);
  const legacyNotif = normalizeBridgeStatus(legacyStatus.notifications);
  if (isDesktopElectron()) {
    notifStatus = 'granted';
  } else if (nativeAndroid && specialNotif) {
    notifStatus = specialNotif;
  } else if (native) {
    let pushState: RealPermissionStatus | null = null;
    if (Capacitor.isPluginAvailable('PushNotifications')) {
      try { const capPush = await PushNotifications.checkPermissions(); pushState = mapCapacitorPermission(capPush.receive); } catch { pushState = null; }
    }
    let localState: RealPermissionStatus | null = null;
    if (Capacitor.isPluginAvailable('LocalNotifications')) {
      try { const capNotif = await LocalNotifications.checkPermissions(); localState = mapCapacitorPermission(capNotif.display); } catch { localState = null; }
    }
    if (specialNotif === 'granted' || pushState === 'granted' || localState === 'granted') notifStatus = 'granted';
    else if (specialNotif === 'denied' || pushState === 'denied' || localState === 'denied') notifStatus = 'denied';
    else notifStatus = specialNotif || pushState || localState || legacyNotif || 'prompt';
  } else if (specialNotif) notifStatus = specialNotif;
  else if (legacyNotif) notifStatus = legacyNotif;
  else if ('Notification' in window) {
    const perm = Notification.permission;
    notifStatus = perm === 'granted' ? 'granted' : perm === 'denied' ? 'denied' : 'prompt';
  } else {
    const permState = await queryBrowserPermission('notifications');
    if (permState) notifStatus = permState;
  }
  let locStatus: RealPermissionStatus = 'unsupported';
  let fineLocGranted = false;
  const specialLoc = normalizeBridgeStatus(specialNativeStatus.location as string | boolean | undefined);
  const specialFineLoc = normalizeBridgeStatus(specialNativeStatus.fineLocation as string | boolean | undefined);
  const legacyLoc = normalizeBridgeStatus(legacyStatus.location);
  if (nativeAndroid) {
    if (specialLoc) {
      locStatus = specialLoc;
      fineLocGranted = specialNativeStatus.fineLocationGranted === true || specialFineLoc === 'granted';
    } else if (Capacitor.isPluginAvailable('Geolocation')) {
      try {
        const capLoc = await Geolocation.checkPermissions();
        const mappedFine = mapCapacitorPermission(capLoc.location);
        const mappedCoarse = mapCapacitorPermission(capLoc.coarseLocation);
        if (mappedFine === 'granted' || mappedCoarse === 'granted') { locStatus = 'granted'; fineLocGranted = mappedFine === 'granted'; }
        else if (mappedFine === 'denied') locStatus = 'denied';
        else locStatus = 'prompt';
      } catch { locStatus = specialFineLoc || specialLoc || legacyLoc || 'prompt'; }
    } else locStatus = specialFineLoc || specialLoc || legacyLoc || 'prompt';
  } else if (nativeIos) {
    if (specialLoc === 'granted' && specialNativeStatus.locationPrecise !== false) { locStatus = 'granted'; fineLocGranted = true; }
    else if (Capacitor.isPluginAvailable('Geolocation')) {
      try {
        const capLoc = await Geolocation.checkPermissions();
        const mapped = mapCapacitorPermission(capLoc.location);
        if (mapped === 'granted' && specialNativeStatus.locationPrecise !== false) { locStatus = 'granted'; fineLocGranted = true; }
        else if (specialLoc === 'denied' || mapped === 'denied') locStatus = 'denied';
        else locStatus = 'prompt';
      } catch { locStatus = specialLoc || legacyLoc || 'prompt'; }
    } else locStatus = specialLoc || legacyLoc || 'prompt';
  } else if (specialLoc) { locStatus = specialLoc; fineLocGranted = locStatus === 'granted'; }
  else if (legacyLoc) { locStatus = legacyLoc; fineLocGranted = locStatus === 'granted'; }
  else if ('geolocation' in navigator) {
    const geoState = await queryBrowserPermission('geolocation');
    if (geoState === 'granted') { locStatus = 'granted'; fineLocGranted = true; }
    else if (geoState === 'denied') locStatus = 'denied';
    else locStatus = 'prompt';
  }

  // 3. Exact Alarm (live OS state)
  let exactAlarmStatus: RealPermissionStatus = nativeAndroid ? 'prompt' : 'unsupported';
  const specialExact = normalizeBridgeStatus(specialNativeStatus.exactAlarm as string | boolean | undefined);
  const legacyExact = normalizeBridgeStatus(legacyStatus.exactAlarm);
  if (nativeAndroid && specialExact) {
    exactAlarmStatus = specialExact;
  } else if (nativeAndroid && Capacitor.isPluginAvailable('LocalNotifications')) {
    try {
      const exact = await LocalNotifications.checkExactNotificationSetting();
      exactAlarmStatus = mapCapacitorPermission(exact.exact_alarm);
    } catch { exactAlarmStatus = specialExact || legacyExact || 'prompt'; }
  } else if (specialExact) exactAlarmStatus = specialExact;
  else if (legacyExact) exactAlarmStatus = legacyExact;

  // 4. Background (live OS state)
  let backgroundActivityStatus: RealPermissionStatus = nativeAndroid || nativeIos ? 'prompt' : 'unsupported';
  const specialBg = normalizeBridgeStatus((specialNativeStatus.backgroundActivity ?? specialNativeStatus.backgroundRefresh) as string | boolean | undefined);
  if (specialBg) {
    backgroundActivityStatus = specialBg;
  } else if (!native && typeof navigator !== 'undefined') {
    const hasSw = 'serviceWorker' in navigator;
    let isPersisted = false;
    try { if ('storage' in navigator && typeof navigator.storage?.persisted === 'function') isPersisted = await navigator.storage.persisted(); } catch { isPersisted = false; }
    backgroundActivityStatus = hasSw && isPersisted ? 'granted' : hasSw ? 'prompt' : 'unsupported';
  }

  let batteryStatus: RealPermissionStatus = nativeAndroid ? 'prompt' : 'unsupported';
  const specialBattery = normalizeBridgeStatus(specialNativeStatus.battery as string | boolean | undefined);
  const legacyBattery = normalizeBridgeStatus(legacyStatus.battery);
  if (specialBattery) batteryStatus = specialBattery;
  else if (legacyBattery) batteryStatus = legacyBattery;

  let bootCompletedStatus: RealPermissionStatus = nativeAndroid ? 'prompt' : 'unsupported';
  const specialBoot = normalizeBridgeStatus(specialNativeStatus.bootCompleted as string | boolean | undefined);
  if (specialBoot) bootCompletedStatus = specialBoot;

  let overlayStatus: RealPermissionStatus = nativeAndroid ? 'prompt' : 'unsupported';
  const specialOverlay = normalizeBridgeStatus(specialNativeStatus.overlay as string | boolean | undefined);
  const legacyOverlay = normalizeBridgeStatus(legacyStatus.overlay);
  if (specialOverlay) overlayStatus = specialOverlay;
  else if (legacyOverlay) overlayStatus = legacyOverlay;

  let dndStatus: RealPermissionStatus = nativeAndroid ? 'prompt' : 'unsupported';
  const specialDnd = normalizeBridgeStatus(specialNativeStatus.doNotDisturb as string | boolean | undefined);
  const legacyDnd = normalizeBridgeStatus(legacyStatus.doNotDisturb);
  if (specialDnd) dndStatus = specialDnd;
  else if (legacyDnd) dndStatus = legacyDnd;

  let fullScreenStatus: RealPermissionStatus = nativeAndroid ? 'prompt' : 'unsupported';
  const specialFullScreen = normalizeBridgeStatus(specialNativeStatus.fullScreenIntent as string | boolean | undefined);
  if (specialFullScreen) fullScreenStatus = specialFullScreen;
  else if (specialNativeStatus.canUseFullScreenIntent === true) fullScreenStatus = 'granted';

  let phoneStateStatus: RealPermissionStatus = nativeAndroid ? 'prompt' : 'unsupported';
  const specialPhoneState = normalizeBridgeStatus(specialNativeStatus.phoneState as string | boolean | undefined);
  if (specialPhoneState) phoneStateStatus = specialPhoneState;
  else if (specialNativeStatus.phoneStateGranted === true) phoneStateStatus = 'granted';

  return {
    notifications: {...INITIAL_REAL_PERMISSION_SNAPSHOT.notifications, status: notifStatus, granted: notifStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(notifStatus)},
    location: {...INITIAL_REAL_PERMISSION_SNAPSHOT.location, status: locStatus, granted: locStatus === 'granted', fineGranted: fineLocGranted, badgeLabelAr: formatShortPermissionBadgeAr(locStatus)},
    exactAlarm: {...INITIAL_REAL_PERMISSION_SNAPSHOT.exactAlarm, status: exactAlarmStatus, granted: exactAlarmStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(exactAlarmStatus), unsupportedOnDevice: nativeAndroid && specialNativeStatus.exactAlarmSupported === false},
    backgroundActivity: {...INITIAL_REAL_PERMISSION_SNAPSHOT.backgroundActivity, status: backgroundActivityStatus, granted: backgroundActivityStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(backgroundActivityStatus)},
    battery: {...INITIAL_REAL_PERMISSION_SNAPSHOT.battery, status: batteryStatus, granted: batteryStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(batteryStatus)},
    bootCompleted: {...INITIAL_REAL_PERMISSION_SNAPSHOT.bootCompleted, status: bootCompletedStatus, granted: bootCompletedStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(bootCompletedStatus)},
    overlay: {...INITIAL_REAL_PERMISSION_SNAPSHOT.overlay, status: overlayStatus, granted: overlayStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(overlayStatus)},
    doNotDisturb: {...INITIAL_REAL_PERMISSION_SNAPSHOT.doNotDisturb, status: dndStatus, granted: dndStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(dndStatus)},
    fullScreenIntent: {...INITIAL_REAL_PERMISSION_SNAPSHOT.fullScreenIntent, status: fullScreenStatus, granted: fullScreenStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(fullScreenStatus)},
    phoneState: {...INITIAL_REAL_PERMISSION_SNAPSHOT.phoneState, status: phoneStateStatus, granted: phoneStateStatus === 'granted', badgeLabelAr: formatShortPermissionBadgeAr(phoneStateStatus)},
  };
}

export function subscribePermissionChanges(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return () => {};
  const cleanups: Array<() => void> = [];
  if ('permissions' in navigator && typeof navigator.permissions?.query === 'function') {
    for (const permName of ['notifications', 'geolocation']) {
      navigator.permissions.query({name: permName as PermissionName}).then((status) => {
        const handler = () => onChange();
        if (typeof status.addEventListener === 'function') { status.addEventListener('change', handler); cleanups.push(() => status.removeEventListener('change', handler)); }
        else { status.onchange = handler; cleanups.push(() => { status.onchange = null; }); }
      }).catch(() => {});
    }
  }
  if (isNativeCapacitor() && Capacitor.isPluginAvailable('App')) {
    try {
      const stateHandlePromise = App.addListener('appStateChange', ({isActive}) => { if (isActive) onChange(); });
      const resumeHandlePromise = App.addListener('resume', () => { onChange(); });
      cleanups.push(() => {
        void stateHandlePromise.then((h) => h.remove()).catch(() => {});
        void resumeHandlePromise.then((h) => h.remove()).catch(() => {});
      });
    } catch {}
  }
  const onVisibleOrFocus = () => { if (document.visibilityState === 'visible') onChange(); };
  document.addEventListener('visibilitychange', onVisibleOrFocus);
  window.addEventListener('focus', onVisibleOrFocus);
  return () => {
    for (const fn of cleanups) fn();
    document.removeEventListener('visibilitychange', onVisibleOrFocus);
    window.removeEventListener('focus', onVisibleOrFocus);
  };
}

export async function requestRealNotificationPermission(): Promise<RealPermissionStatus> {
  if (isNativeCapacitor()) {
    if (hasAdhanNativeIosPlugin()) {
      try {
        const iosRes = await AdhanNativeIos.requestNotificationPermissions();
        if (iosRes.granted) return 'granted';
        if (iosRes.status === 'denied') return 'denied';
      } catch {}
    }
    if (Capacitor.isPluginAvailable('PushNotifications')) {
      try {
        const pushCur = await PushNotifications.checkPermissions();
        if (pushCur.receive !== 'granted') {
          const pushRes = await PushNotifications.requestPermissions();
          if (pushRes.receive === 'granted') { await ensureNativeAdhanChannels(); return 'granted'; }
        } else { await ensureNativeAdhanChannels(); return 'granted'; }
      } catch {}
    }
    if (Capacitor.isPluginAvailable('LocalNotifications')) {
      try {
        const current = await LocalNotifications.checkPermissions();
        if (current.display === 'granted') { await ensureNativeAdhanChannels(); return 'granted'; }
        const res = await LocalNotifications.requestPermissions();
        const mapped = mapCapacitorPermission(res.display);
        if (mapped === 'granted') { await ensureNativeAdhanChannels(); return 'granted'; }
        if (isNativeCapacitorAndroid() && hasSystemPermissionsPlugin()) {
          try {
            const sysRes = await SystemPermissions.requestPostNotifications?.();
            const sysMapped = normalizeBridgeStatus(sysRes?.notifications);
            if (sysMapped === 'granted') { await ensureNativeAdhanChannels(); return 'granted'; }
            if (sysMapped) return sysMapped;
          } catch {}
        }
        return mapped;
      } catch {}
    }
    if (isNativeCapacitorAndroid() && hasSystemPermissionsPlugin()) {
      try {
        const sysRes = await SystemPermissions.requestPostNotifications?.();
        const sysMapped = normalizeBridgeStatus(sysRes?.notifications);
        if (sysMapped) return sysMapped;
      } catch {}
    }
    return 'prompt';
  }
  const bridge = getLegacyNativeBridge();
  if (bridge?.requestPermission) {
    const res = await bridge.requestPermission('notifications').catch(() => null);
    if (res === true || res === 'granted') return 'granted';
    if (res === false || res === 'denied') return 'denied';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const result = await Notification.requestPermission();
    return result === 'granted' ? 'granted' : result === 'denied' ? 'denied' : 'prompt';
  } catch {
    const fallback = window.Notification.permission as NotificationPermission;
    return fallback === 'granted' ? 'granted' : fallback === 'denied' ? 'denied' : 'prompt';
  }
}

async function ensureNativeAdhanChannels() {
  if (!isNativeCapacitorAndroid() || !Capacitor.isPluginAvailable('LocalNotifications')) return;
  try {
    await LocalNotifications.createChannel({
      id: 'alzahabi_adhan_channel',
      name: 'الإسلامي الذهبي — الأذان والصلاة',
      description: 'تنبيهات الأذان والإقامة والتنبيه قبل الصلاة',
      importance: 5,
      visibility: 1,
      lights: true,
      lightColor: '#C9A227',
      vibration: true,
      sound: 'adhan.mp3',
    });
  } catch {}
}

export const CAIRO_DEFAULT_COORDS = {
  latitude: 30.0444,
  longitude: 31.2357,
  city: 'القاهرة',
  country: 'مصر',
};

export const BENI_SUEF_COORDS = {
  latitude: 29.0661,
  longitude: 31.0994,
  city: 'بني سويف',
  country: 'مصر',
};

export async function openNativeNotificationSettings(): Promise<void> {
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.openNotificationSettings?.(); return; } catch {}
  }
  if (isNativeCapacitorAndroid()) {
    await launchAndroidSettingIntent('android.settings.APP_NOTIFICATION_SETTINGS', 'package:com.alzahabi.adhan.app');
    return;
  }
  await openNativeOrBrowserSettings();
}

export function getMilitaryRequiredKeys(): AdhanSixPermissionKey[] {
  if (isNativeCapacitorAndroid()) return ['notifications', 'location', 'exactAlarm', 'fullScreenIntent', 'battery', 'overlay', 'backgroundActivity', 'phoneState'];
  if (isNativeCapacitorIos()) return ['notifications', 'location', 'backgroundActivity'];
  return ['notifications'];
}

export function areMilitaryAdhanPermissionsGranted(snap: RealPermissionSnapshot | null): boolean {
  if (!snap) return false;
  const required = getMilitaryRequiredKeys();
  return required.every((key) => Boolean(snap[key]?.granted));
}

export function areFirstFourAdhanPermissionsGranted(snap: RealPermissionSnapshot | null): boolean {
  return areMilitaryAdhanPermissionsGranted(snap);
}

const ADHAN_SIX_LABELS_AR: Record<AdhanSixPermissionKey, string> = {
  notifications: 'الإشعارات',
  exactAlarm: 'المنبه الدقيق',
  fullScreenIntent: 'شاشة الأذان على القفل',
  overlay: 'الظهور فوق التطبيقات',
  battery: 'تجاهل تحسين البطارية',
  backgroundActivity: 'التشغيل بالخلفية والتلقائي',
  location: 'الموقع (GPS)',
  phoneState: 'حالة المكالمات',
};

export function getMissingAdhanPermissionsList(snap: RealPermissionSnapshot | null): Array<{key: AdhanSixPermissionKey; labelAr: string}> {
  if (!snap) return [];
  const keys: AdhanSixPermissionKey[] = isNativeCapacitorAndroid()
    ? ['notifications', 'exactAlarm', 'fullScreenIntent', 'overlay', 'battery', 'backgroundActivity', 'location', 'phoneState']
    : isNativeCapacitorIos()
      ? ['notifications', 'backgroundActivity', 'location']
      : ['notifications', 'location'];
  return keys.filter((key) => !snap[key]?.granted).map((key) => ({key, labelAr: ADHAN_SIX_LABELS_AR[key]}));
}

export async function openNativeLocationSettings(): Promise<void> {
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.openLocationSettings?.(); return; } catch {}
  }
  await openNativeOrBrowserSettings();
}

export async function openNativeBackgroundSettings(): Promise<void> {
  markBackgroundConfirmedByUser();
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.openBackgroundSettings?.(); return; } catch {}
  }
  if (hasAdhanNativeIosPlugin()) {
    try { await AdhanNativeIos.openAppSettings(); return; } catch {}
  }
  if (typeof navigator !== 'undefined' && 'storage' in navigator && typeof navigator.storage?.persist === 'function') {
    await navigator.storage.persist().catch(() => false);
  }
  await openNativeOrBrowserSettings();
}

export async function openNativeBootAutostartSettings(): Promise<void> {
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.openBootAutostartSettings?.(); return; } catch {}
  }
  await openNativeOrBrowserSettings();
}

export async function requestRealLocationPermission(onSuccessCoords?: (coords: {latitude: number; longitude: number}) => void): Promise<RealPermissionStatus> {
  if (isNativeCapacitor()) {
    try {
      if (hasAdhanNativeIosPlugin()) {
        try {
          const iosLoc = await AdhanNativeIos.requestLocationAlways();
          if (!iosLoc.granted && iosLoc.status === 'denied') return 'denied';
        } catch {}
      }
      if (isNativeCapacitorAndroid() && hasSystemPermissionsPlugin()) {
        try {
          const sysRes = await SystemPermissions.requestFineLocationPermission?.();
          if (sysRes?.fineLocation === 'granted' || sysRes?.location === 'granted') {
            if (onSuccessCoords && Capacitor.isPluginAvailable('Geolocation')) {
              try {
                const pos = await Geolocation.getCurrentPosition({enableHighAccuracy: true, timeout: 9000});
                onSuccessCoords({latitude: pos.coords.latitude, longitude: pos.coords.longitude});
              } catch {}
            }
            return 'granted';
          }
        } catch {}
      }
      const res = await Geolocation.requestPermissions({permissions: ['location', 'coarseLocation']});
      const granted = res.location === 'granted';
      if (granted) {
        if (onSuccessCoords) {
          try {
            const pos = await Geolocation.getCurrentPosition({enableHighAccuracy: true, timeout: 9000});
            onSuccessCoords({latitude: pos.coords.latitude, longitude: pos.coords.longitude});
          } catch {}
        }
        return 'granted';
      }
      if (res.location === 'denied') return 'denied';
      return 'prompt';
    } catch { return 'prompt'; }
  }
  const bridge = getLegacyNativeBridge();
  if (bridge?.requestPermission) {
    const res = await bridge.requestPermission('location').catch(() => null);
    if (res === true || res === 'granted') return 'granted';
    if (res === false || res === 'denied') return 'denied';
  }
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return 'unsupported';
  return new Promise<RealPermissionStatus>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => { onSuccessCoords?.({latitude: pos.coords.latitude, longitude: pos.coords.longitude}); resolve('granted'); },
      async (err) => {
        if (err && err.code === 1) { resolve('denied'); return; }
        const geoState = await queryBrowserPermission('geolocation');
        if (geoState === 'granted') resolve('granted');
        else if (geoState === 'denied') resolve('denied');
        else resolve('prompt');
      },
      {enableHighAccuracy: true, timeout: 9000, maximumAge: 180000},
    );
  });
}

export async function openNativeBatterySettings(): Promise<void> {
  try { if ('vibrate' in navigator) navigator.vibrate(35); } catch {}
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.requestBatteryOptimization(); return; } catch {}
  }
  if (isNativeCapacitorAndroid() && hasIslamiSettingsPlugin()) {
    try { await IslamiSettings.openBatterySettings(); return; } catch {}
  }
  await launchAndroidSettingIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS', 'package:com.alzahabi.adhan.app');
}

export async function openNativeExactAlarmSettings(): Promise<void> {
  markExactAlarmConfirmedByUser();
  try { if ('vibrate' in navigator) navigator.vibrate(35); } catch {}
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.requestExactAlarmPermission(); return; } catch {}
  }
  if (isNativeCapacitorAndroid() && Capacitor.isPluginAvailable('LocalNotifications')) {
    try { await LocalNotifications.changeExactNotificationSetting(); return; } catch {}
  }
  if (isNativeCapacitorAndroid() && hasIslamiSettingsPlugin()) {
    try { await IslamiSettings.openExactAlarmSettings(); return; } catch {}
  }
  await launchAndroidSettingIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM', 'package:com.alzahabi.adhan.app');
}

export async function openNativeOverlaySettings(): Promise<void> {
  try { if ('vibrate' in navigator) navigator.vibrate(35); } catch {}
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.requestOverlayPermission(); return; } catch {}
  }
  if (isNativeCapacitorAndroid() && hasIslamiSettingsPlugin()) {
    try { await IslamiSettings.openOverlaySettings(); return; } catch {}
  }
  await launchAndroidSettingIntent('android.settings.action.MANAGE_OVERLAY_PERMISSION', 'package:com.alzahabi.adhan.app');
}

export async function requestRealExactAlarmPermission(): Promise<RealPermissionStatus> {
  await openNativeExactAlarmSettings();
  const snap = await readRealPermissionsSnapshot();
  return snap.exactAlarm.status;
}

export async function requestRealBatteryPersistencePermission(): Promise<RealPermissionStatus> {
  await openNativeBatterySettings();
  const snap = await readRealPermissionsSnapshot();
  return snap.battery.status;
}

export async function requestRealOverlayPermission(): Promise<RealPermissionStatus> {
  await openNativeOverlaySettings();
  const snap = await readRealPermissionsSnapshot();
  return snap.overlay.status;
}

export async function requestRealDoNotDisturbPermission(): Promise<RealPermissionStatus> {
  if (hasSystemPermissionsPlugin()) {
    try {
      const snap = await SystemPermissions.requestDoNotDisturbPermission();
      return normalizeBridgeStatus(snap.doNotDisturb) || 'prompt';
    } catch { return 'prompt'; }
  }
  const bridge = getLegacyNativeBridge();
  if (bridge?.requestPermission) {
    const res = await bridge.requestPermission('doNotDisturb').catch(() => null);
    if (res === true || res === 'granted') return 'granted';
    if (res === false || res === 'denied') return 'denied';
  }
  return isNativeCapacitorAndroid() ? 'prompt' : 'unsupported';
}

export async function requestRealBackgroundActivityPermission(): Promise<RealPermissionStatus> {
  await openNativeBackgroundSettings();
  const snap = await readRealPermissionsSnapshot();
  return snap.backgroundActivity.status;
}

export async function requestRealBootCompletedPermission(): Promise<RealPermissionStatus> {
  await openNativeBootAutostartSettings();
  const snap = await readRealPermissionsSnapshot();
  return snap.bootCompleted.status;
}

export const FIRST_RUN_WIZARD_STORAGE_KEY = 'alzahabi_first_run_perms_v2';

// FIX النهائي: دي مبتمسحش تأكيد المنبه والخلفية خالص - عشان كده مش هينسى تاني
export function clearLegacyPermissionStorageFlags(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FIRST_RUN_WIZARD_STORAGE_KEY);
    window.localStorage.removeItem('permissions_done');
  } catch {}
}

export async function areAllRequiredPermissionsRealGranted(): Promise<{allGranted: boolean; snapshot: RealPermissionSnapshot}> {
  // ملحوظة: شلنا clearLegacyPermissionStorageFlags من هنا - عشان ميمسحش التأكيد كل مرة
  if (isNativeCapacitorAndroid() && hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.clearLegacyFlagsAndCheck?.(); } catch {}
  }
  const snapshot = await readRealPermissionsSnapshot();
  if (!isNativeCapacitorAndroid()) return {allGranted: true, snapshot};
  const allGranted = areMilitaryAdhanPermissionsGranted(snapshot);
  return {allGranted, snapshot};
}

export async function getFirstRunWizardCompleted(): Promise<boolean> {
  const {allGranted} = await areAllRequiredPermissionsRealGranted();
  return allGranted;
}

export async function setFirstRunWizardCompleted(_completed: boolean): Promise<void> {
  // شلنا المسح من هنا كمان - عشان التأكيد يفضل محفوظ
  if (isNativeCapacitorAndroid() && hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.setFirstRunWizardCompleted?.({completed: true}); } catch {}
  }
}

export const FIRST_RUN_NOTIF_PROMPTED_KEY = 'alzahabi_notif_prompted_once_v1';

export async function requestSingleFirstRunNotificationPermissionOnce(): Promise<RealPermissionStatus> {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    const alreadyAsked = window.localStorage.getItem(FIRST_RUN_NOTIF_PROMPTED_KEY) === '1';
    const snap = await readRealPermissionsSnapshot();
    if (snap.notifications.granted) {
      window.localStorage.setItem(FIRST_RUN_NOTIF_PROMPTED_KEY, '1');
      return 'granted';
    }
    if (alreadyAsked) {
      return snap.notifications.status;
    }
    window.localStorage.setItem(FIRST_RUN_NOTIF_PROMPTED_KEY, '1');
    if (isNativeCapacitorAndroid() && hasSystemPermissionsPlugin()) {
      // On Android 13+ prompt natively once if status is 'prompt'
      if (snap.notifications.status === 'prompt') {
        return await requestRealNotificationPermission();
      }
      return snap.notifications.status;
    }
    if (!isNativeCapacitor() && 'Notification' in window && Notification.permission === 'default') {
      return await requestRealNotificationPermission();
    }
    if (isNativeCapacitorIos() && snap.notifications.status === 'prompt') {
      return await requestRealNotificationPermission();
    }
    return snap.notifications.status;
  } catch {
    return 'prompt';
  }
}

export async function openNativeFullScreenIntentSettings(): Promise<void> {
  if (!isNativeCapacitorAndroid()) return;
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.requestFullScreenIntentPermission?.(); return; } catch {}
  }
  await launchAndroidSettingIntent('android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT', 'package:com.alzahabi.adhan.app');
}

export async function openNativePhoneSettings(): Promise<void> {
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.openPhoneSettings?.(); return; } catch {}
  }
  await openNativeOrBrowserSettings();
}

export async function requestRealPhoneStatePermission(): Promise<RealPermissionStatus> {
  if (!isNativeCapacitorAndroid()) return 'unsupported';
  if (hasSystemPermissionsPlugin()) {
    try {
      const snap = await SystemPermissions.requestPhoneStatePermission?.();
      const mapped = normalizeBridgeStatus(snap?.phoneState as string | boolean | undefined);
      if (mapped) return mapped;
    } catch {}
  }
  return (await readRealPermissionsSnapshot()).phoneState.status;
}

export async function requestRealFullScreenIntentPermission(): Promise<RealPermissionStatus> {
  await openNativeFullScreenIntentSettings();
  const snap = await readRealPermissionsSnapshot();
  return snap.fullScreenIntent.status;
}

export async function requestFullScreenIntentIfNeeded(): Promise<void> {
  if (!isNativeCapacitorAndroid() || !hasSystemPermissionsPlugin()) return;
  try { await SystemPermissions.requestFullScreenIntentPermission?.(); } catch {}
}

export async function openAdhanPermissionSystemPage(key: AdhanSixPermissionKey, onGpsCoords?: (coords: {latitude: number; longitude: number}) => void): Promise<RealPermissionSnapshot> {
  switch (key) {
    case 'notifications': {
      const current = await readRealPermissionsSnapshot();
      if (!current.notifications.granted) {
        if (current.notifications.status === 'denied' && (isNativeCapacitorAndroid() || isNativeCapacitorIos())) await openNativeNotificationSettings();
        else {
          const reqStatus = await requestRealNotificationPermission();
          if (reqStatus !== 'granted' && (isNativeCapacitorAndroid() || isNativeCapacitorIos())) await openNativeNotificationSettings();
        }
      }
      break;
    }
    case 'exactAlarm': await openNativeExactAlarmSettings(); break;
    case 'fullScreenIntent': await openNativeFullScreenIntentSettings(); break;
    case 'overlay': await openNativeOverlaySettings(); break;
    case 'battery': await openNativeBatterySettings(); break;
    case 'backgroundActivity': await openNativeBackgroundSettings(); break;
    case 'phoneState': await requestRealPhoneStatePermission(); break;
    case 'location': {
      const res = await requestRealLocationPermission(onGpsCoords);
      if (res !== 'granted' && (isNativeCapacitorAndroid() || isNativeCapacitorIos())) await openNativeLocationSettings();
      break;
    }
  }
  return readRealPermissionsSnapshot();
}

export async function requestPermissionByKey(key: AppPermissionKey, onGpsCoords?: (coords: {latitude: number; longitude: number}) => void): Promise<RealPermissionStatus> {
  const snap = await readRealPermissionsSnapshot();
  if (snap[key]?.status === 'denied') {
    if (key === 'notifications') await openNativeNotificationSettings();
    else if (key === 'location') await openNativeLocationSettings();
    else if (key === 'backgroundActivity') await openNativeBackgroundSettings();
    else if (key === 'bootCompleted') await openNativeBootAutostartSettings();
    else if (key === 'exactAlarm') await openNativeExactAlarmSettings();
    else if (key === 'battery') await openNativeBatterySettings();
    else if (key === 'overlay') await openNativeOverlaySettings();
    else if (key === 'fullScreenIntent') await openNativeFullScreenIntentSettings();
    else if (key === 'phoneState') await openNativePhoneSettings();
    else await openNativeOrBrowserSettings();
    return (await readRealPermissionsSnapshot())[key].status;
  }
  let res: RealPermissionStatus = 'prompt';
  switch (key) {
    case 'notifications': res = await requestRealNotificationPermission(); break;
    case 'location': res = await requestRealLocationPermission(onGpsCoords); break;
    case 'exactAlarm': res = await requestRealExactAlarmPermission(); break;
    case 'backgroundActivity': res = await requestRealBackgroundActivityPermission(); break;
    case 'battery': res = await requestRealBatteryPersistencePermission(); break;
    case 'bootCompleted': res = await requestRealBootCompletedPermission(); break;
    case 'overlay': res = await requestRealOverlayPermission(); break;
    case 'doNotDisturb': res = await requestRealDoNotDisturbPermission(); break;
    case 'fullScreenIntent': res = await requestRealFullScreenIntentPermission(); break;
    case 'phoneState': res = await requestRealPhoneStatePermission(); break;
  }
  if (res === 'denied' && key !== 'phoneState' && key !== 'fullScreenIntent') await openNativeOrBrowserSettings();
  return res;
}

export async function requestAllRealPermissions(onGpsCoords?: (coords: {latitude: number; longitude: number}) => void): Promise<RealPermissionSnapshot> {
  try { await requestRealNotificationPermission(); } catch {}
  try { await requestRealLocationPermission(onGpsCoords); } catch {}
  if (typeof navigator !== 'undefined' && 'storage' in navigator && typeof navigator.storage?.persist === 'function') await navigator.storage.persist().catch(() => false);
  if (isNativeCapacitorAndroid()) {
    try {
      const current = await readRealPermissionsSnapshot();
      if (!current.exactAlarm.granted) await openNativeExactAlarmSettings().catch(() => {});
      if (!current.battery.granted) await openNativeBatterySettings().catch(() => {});
      if (!current.doNotDisturb.granted) await requestRealDoNotDisturbPermission().catch(() => {});
      if (!current.overlay.granted) await openNativeOverlaySettings().catch(() => {});
    } catch {}
  }
  const bridge = getLegacyNativeBridge();
  if (bridge?.requestAllPermissions) await bridge.requestAllPermissions().catch(() => undefined);
  return readRealPermissionsSnapshot();
}

export const LOCATION_SAVED_ONCE_KEY = 'alzahabi_location_saved_once_v1';

export function hasSavedLocationOnce(): boolean {
  if (typeof window === 'undefined') return false;
  try { return window.localStorage.getItem(LOCATION_SAVED_ONCE_KEY) === '1'; } catch { return false; }
}

export function markLocationSavedOnce(): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(LOCATION_SAVED_ONCE_KEY, '1'); } catch {}
}

export async function captureLocationOnceIfNeeded(onGpsCoords?: (coords: {latitude: number; longitude: number}) => void): Promise<RealPermissionStatus> {
  if (hasSavedLocationOnce()) return 'granted';
  let captured = false;
  const status = await requestRealLocationPermission((coords) => {
    captured = true;
    markLocationSavedOnce();
    onGpsCoords?.(coords);
  });
  if (status === 'granted' && !captured) markLocationSavedOnce();
  return status;
}

export async function requestAdhanCorePermissions(opts?: {onGpsCoords?: (coords: {latitude: number; longitude: number}) => void}): Promise<RealPermissionSnapshot> {
  try { await requestRealNotificationPermission(); } catch {}
  if (!hasSavedLocationOnce()) {
    try { await captureLocationOnceIfNeeded(opts?.onGpsCoords); } catch {}
  }
  if (typeof navigator !== 'undefined' && 'storage' in navigator && typeof navigator.storage?.persist === 'function') await navigator.storage.persist().catch(() => false);
  if (isNativeCapacitorAndroid()) {
    try {
      const current = await readRealPermissionsSnapshot();
      if (!current.exactAlarm.granted) await openNativeExactAlarmSettings().catch(() => {});
      if (!current.battery.granted) await openNativeBatterySettings().catch(() => {});
    } catch {}
  }
  const bridge = getLegacyNativeBridge();
  if (bridge?.requestAllPermissions) await bridge.requestAllPermissions().catch(() => undefined);
  return readRealPermissionsSnapshot();
}

export async function openNativeOrBrowserSettings(): Promise<boolean> {
  const appWithOptionalSettings = App as unknown as {openAppSettings?: () => Promise<void>; openUrl?: (opts: {url: string}) => Promise<{completed?: boolean}>};
  if (isNativeCapacitor() && typeof appWithOptionalSettings.openAppSettings === 'function') {
    try { await appWithOptionalSettings.openAppSettings(); return true; } catch {}
  }
  if (hasAdhanNativeIosPlugin()) {
    try {
      const iosOpened = await AdhanNativeIos.openAppSettings();
      if (iosOpened?.opened) return true;
    } catch {}
  }
  if (hasSystemPermissionsPlugin()) {
    try { await SystemPermissions.openAppSettings(); return true; } catch {}
  }
  if (isNativeCapacitor()) {
    try {
      if (typeof appWithOptionalSettings.openUrl === 'function') {
        await appWithOptionalSettings.openUrl({url: 'app-settings:'});
        return true;
      }
    } catch {}
  }
  const bridge = getLegacyNativeBridge();
  if (bridge?.openAppSettings) {
    try {
      const opened = await bridge.openAppSettings();
      if (opened) return true;
    } catch {}
  }
  return false;
}

export const OPEN_SETTINGS_STEPS_AR = [
  '١. على هاتف Android: افتح الإعدادات ← التطبيقات ← الإسلامي الذهبي ← الأذونات، واسمح بالإشعارات والموقع.',
  '٢. في إعدادات التطبيق نفسه: افتح «التنبيهات والتذكيرات» (Alarms & reminders) واسمح بها، ومن قسم «البطارية» اختر «غير مقيد» (Unrestricted)، ومن «الظهور في الأعلى» اسمح بالتراكب.',
  '٣. على آيفون (iOS): افتح الإعدادات ← الإسلامي الذهبي ← الإشعارات واسمح بالتنبيهات والأصوات الدائمة.',
  '٤. على الكمبيوتر (Windows / Mac): تأكد من السماح بإشعارات النظام للتطبيق وسيعمل في شريط المهام تلقائيًا.',
];

export async function launchAndroidSettingIntent(action: string, dataUri?: string): Promise<void> {
  if (typeof window === 'undefined' || !isNativeCapacitor()) return;
  try { if ('vibrate' in navigator) navigator.vibrate(35); } catch {}
  if (isNativeCapacitorAndroid() && hasIslamiSettingsPlugin()) {
    if (action.includes('REQUEST_SCHEDULE_EXACT_ALARM')) { await IslamiSettings.openExactAlarmSettings(); return; }
    if (action.includes('IGNORE_BATTERY_OPTIMIZATION') || action.includes('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS')) { await IslamiSettings.openBatterySettings(); return; }
    if (action.includes('MANAGE_OVERLAY_PERMISSION')) { await IslamiSettings.openOverlaySettings(); return; }
  }
  const packageData = dataUri || 'package:com.alzahabi.adhan.app';
  const intentUrlWithData = `intent:#Intent;action=${action};data=${packageData};end`;
  const intentUrlPlain = `intent:#Intent;action=${action};end`;
  let opened = false;
  try {
    const appAny = App as unknown as {openUrl?: (opts: {url: string}) => Promise<{completed: boolean}>};
    if (typeof appAny.openUrl === 'function') {
      const res = await appAny.openUrl({url: intentUrlWithData});
      if (res?.completed !== false) opened = true;
    }
  } catch { opened = false; }
  if (!opened) {
    try {
      const a = document.createElement('a');
      a.href = intentUrlWithData;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      opened = true;
    } catch {}
  }
  if (!opened) {
    try { window.location.assign(intentUrlWithData); opened = true; } catch {
      try { window.location.href = intentUrlWithData; opened = true; } catch {
        try { window.location.href = intentUrlPlain; } catch {}
      }
    }
  }
  window.setTimeout(async () => {
    try {
      const appAny = App as unknown as {openUrl?: (opts: {url: string}) => Promise<{completed: boolean}>};
      if (typeof appAny.openUrl === 'function') await appAny.openUrl({url: 'app-settings:'});
      else window.location.href = 'app-settings:';
    } catch { void openNativeOrBrowserSettings(); }
  }, 600);
}
