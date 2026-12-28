import {Capacitor, registerPlugin} from '@capacitor/core';
import {
  AppVersionInfo,
  NetworkTransportKind,
  UpdateCheckResult,
  UpdateDownloadProgress,
} from '../types/update';
import {detectRuntimePlatform} from '../utils/nativeBridge';

export type {
  AppVersionInfo,
  DownloadStatusKind,
  NetworkTransportKind,
  UpdateCheckResult,
  UpdateDownloadProgress,
} from '../types/update';

export const CURRENT_WEB_VERSION_CODE = 6;
export const CURRENT_WEB_VERSION_NAME = '1.5';
export const APP_PACKAGE_ID = 'com.alzahabi.adhan.app';

interface AppUpdaterNativePlugin {
  getAppVersionInfo(): Promise<AppVersionInfo>;
  getNetworkStatus?(): Promise<{networkTransport: NetworkTransportKind}>;
  setUpdateFeedUrl(opts: {updateUrl: string}): Promise<{
    saved: boolean;
    defaultUpdateUrl: string;
  }>;
  checkForUpdate(opts?: {updateUrl?: string; force?: boolean}): Promise<UpdateCheckResult>;
  dismissUpdate(opts: {versionCode: number}): Promise<{dismissed: boolean}>;
  downloadAndInstallApk(opts: {
    apkUrl: string;
    versionName?: string;
    versionCode?: number;
  }): Promise<UpdateDownloadProgress>;
  getDownloadStatus(): Promise<UpdateDownloadProgress>;
  installDownloadedApk(): Promise<{
    launched: boolean;
    canInstallPackages: boolean;
    needsInstallPermission: boolean;
  }>;
  openInstallUnknownAppsSettings(): Promise<{canInstallPackages: boolean}>;
  addListener(
    eventName: 'updateDownloadProgress',
    listenerFunc: (progress: UpdateDownloadProgress) => void,
  ): Promise<{remove: () => Promise<void>}>;
}

const AppUpdaterNative = registerPlugin<AppUpdaterNativePlugin>('AppUpdater');

const CUSTOM_UPDATE_URL_KEY = 'alzahabi_custom_update_json_url_v1';

function getConfiguredUpdateUrls(explicitUrl?: string): string[] {
  const urls: string[] = [];
  if (explicitUrl && explicitUrl.trim()) urls.push(explicitUrl.trim());
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(CUSTOM_UPDATE_URL_KEY);
      if (saved && saved.trim()) urls.push(saved.trim());
    }
  } catch {
    // ignore storage errors
  }
  const envPrimary = import.meta.env.VITE_UPDATE_JSON_URL as string | undefined;
  const envFallback = import.meta.env.VITE_UPDATE_FALLBACK_URL as
    | string
    | undefined;
  if (envPrimary && envPrimary.trim()) urls.push(envPrimary.trim());
  if (envFallback && envFallback.trim()) urls.push(envFallback.trim());
  urls.push('/version.json');
  urls.push('/update.json');
  return Array.from(new Set(urls));
}

function isAndroidNativeUpdaterReady(): boolean {
  return (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('AppUpdater')
  );
}

export async function dismissAppUpdate(versionCode: number): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('alzahabi_update_dismissed_day_v1', today);
      window.localStorage.setItem('alzahabi_update_dismissed_code_v1', String(versionCode));
    }
  } catch {}
  if (isAndroidNativeUpdaterReady()) {
    try {
      await AppUpdaterNative.dismissUpdate({versionCode});
    } catch {}
  }
}

export async function getNetworkTransport(): Promise<NetworkTransportKind> {
  if (isAndroidNativeUpdaterReady()) {
    try {
      const res = await AppUpdaterNative.getNetworkStatus?.();
      if (res?.networkTransport) return res.networkTransport;
    } catch {}
  }
  if (typeof navigator !== 'undefined') {
    const conn = (
      navigator as unknown as {
        connection?: {type?: string; effectiveType?: string};
      }
    ).connection;
    if (navigator.onLine === false) return 'none';
    if (conn?.type === 'wifi' || conn?.type === 'ethernet') return 'wifi';
    if (conn?.type === 'cellular') return 'cellular';
  }
  return 'unknown';
}

export async function getAppVersionInfo(): Promise<AppVersionInfo> {
  if (isAndroidNativeUpdaterReady()) {
    try {
      return await AppUpdaterNative.getAppVersionInfo();
    } catch {
      // fall through
    }
  }
  const urls = getConfiguredUpdateUrls();
  return {
    versionCode: CURRENT_WEB_VERSION_CODE,
    versionName: CURRENT_WEB_VERSION_NAME,
    packageName: APP_PACKAGE_ID,
    canInstallPackages: true,
    defaultUpdateUrl: urls[0] || '/update.json',
    networkTransport: await getNetworkTransport(),
    justUpdated: false,
  };
}

export async function setCustomUpdateFeedUrl(
  updateUrl: string,
): Promise<string> {
  const clean = updateUrl.trim();
  try {
    if (typeof window !== 'undefined') {
      if (clean) {
        window.localStorage.setItem(CUSTOM_UPDATE_URL_KEY, clean);
      } else {
        window.localStorage.removeItem(CUSTOM_UPDATE_URL_KEY);
      }
    }
  } catch {
    // ignore
  }
  if (isAndroidNativeUpdaterReady()) {
    try {
      const res = await AppUpdaterNative.setUpdateFeedUrl({updateUrl: clean});
      return res.defaultUpdateUrl;
    } catch {
      // ignore
    }
  }
  return clean || '/update.json';
}

export async function checkForAppUpdate(opts?: {
  updateUrl?: string;
  force?: boolean;
}): Promise<UpdateCheckResult> {
  const force = Boolean(opts?.force ?? false);

  if (isAndroidNativeUpdaterReady()) {
    const nativeRes = await AppUpdaterNative.checkForUpdate({
      updateUrl: opts?.updateUrl || '',
      force,
    });
    const currentCode = Number(nativeRes.currentVersionCode || 0);
    const latestCode = Number(nativeRes.latestVersionCode || 0);
    const apkUrl = String(nativeRes.apkUrl || '').trim();
    const isGooglePlay = Boolean(nativeRes.isGooglePlay);
    const throttled = Boolean(nativeRes.throttled);
    const forceUpdate = Boolean(nativeRes.forceUpdate);
    const hasNewerVersion = latestCode > currentCode && Boolean(apkUrl);
    const updateAvailable = !isGooglePlay && hasNewerVersion && (!throttled || force);

    return {
      ...nativeRes,
      currentVersionCode: currentCode,
      latestVersionCode: latestCode,
      apkUrl,
      isGooglePlay,
      throttled,
      forceUpdate,
      hasNewerVersion,
      updateAvailable,
      releaseNotes: nativeRes.releaseNotes || nativeRes.changelog,
      networkTransport: nativeRes.networkTransport || (await getNetworkTransport()),
    };
  }

  // Web/Preview fallback reading version.json and update.json cleanly
  const candidates = getConfiguredUpdateUrls(opts?.updateUrl);
  if (candidates.length === 0) {
    candidates.push('/version.json');
    candidates.push('/update.json');
  }

  const transport = await getNetworkTransport();
  const today = new Date().toISOString().slice(0, 10);
  let dismissedToday = false;
  try {
    if (typeof window !== 'undefined') {
      dismissedToday = window.localStorage.getItem('alzahabi_update_dismissed_day_v1') === today;
    }
  } catch {}

  for (const baseUrl of candidates) {
    try {
      const sep = baseUrl.includes('?') ? '&' : '?';
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 6000);
      const resp = await fetch(`${baseUrl}${sep}t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      if (!resp.ok) continue;

      const json = (await resp.json()) as {
        versionCode?: number;
        latestVersionCode?: number;
        versionName?: string;
        latestVersionName?: string;
        apkUrl?: string;
        downloadUrl?: string;
        changelog?: string;
        releaseNotes?: string;
        forceUpdate?: boolean;
        isForced?: boolean;
      };

      const remoteCode = typeof json.versionCode === 'number'
        ? json.versionCode
        : typeof json.latestVersionCode === 'number'
          ? json.latestVersionCode
          : -1;
      if (remoteCode <= 0) continue;

      const remoteName = String(json.versionName || json.latestVersionName || remoteCode);
      const apkUrl = String(json.apkUrl || json.downloadUrl || '').trim();
      const notes = String(json.releaseNotes || json.changelog || '');
      const forceUpdate = Boolean(json.forceUpdate || json.isForced);
      const hasNewerVersion = remoteCode > CURRENT_WEB_VERSION_CODE && Boolean(apkUrl);
      const throttled = dismissedToday && !force && !forceUpdate;
      const updateAvailable = hasNewerVersion && !throttled;

      return {
        configured: true,
        updateAvailable,
        hasNewerVersion,
        throttled,
        forceUpdate,
        isGooglePlay: false,
        currentVersionCode: CURRENT_WEB_VERSION_CODE,
        currentVersionName: CURRENT_WEB_VERSION_NAME,
        latestVersionCode: remoteCode,
        latestVersionName: remoteName,
        apkUrl,
        changelog: notes,
        releaseNotes: notes,
        sourceUrl: baseUrl,
        canInstallPackages: true,
        networkTransport: transport,
      };
    } catch {
      // try next candidate
    }
  }

  return {
    configured: false,
    updateAvailable: false,
    hasNewerVersion: false,
    throttled: false,
    forceUpdate: false,
    isGooglePlay: false,
    currentVersionCode: CURRENT_WEB_VERSION_CODE,
    currentVersionName: CURRENT_WEB_VERSION_NAME,
    latestVersionCode: CURRENT_WEB_VERSION_CODE,
    latestVersionName: CURRENT_WEB_VERSION_NAME,
    apkUrl: '',
    changelog: '',
    releaseNotes: '',
    canInstallPackages: true,
    networkTransport: transport,
  };
}

export async function startApkUpdateDownload(opts: {
  apkUrl: string;
  versionName: string;
  versionCode: number;
}): Promise<UpdateDownloadProgress> {
  if (isAndroidNativeUpdaterReady()) {
    return await AppUpdaterNative.downloadAndInstallApk(opts);
  }
  if (typeof window !== 'undefined' && opts.apkUrl) {
    const a = document.createElement('a');
    a.href = opts.apkUrl;
    a.download = `alzahabi-adhan-v${opts.versionName}.apk`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  }
  return {
    downloadId: -1,
    status: 'successful',
    progress: 100,
    downloadedBytes: 0,
    totalBytes: 0,
    canInstallPackages: true,
  };
}

export async function getApkDownloadStatus(): Promise<UpdateDownloadProgress | null> {
  if (!isAndroidNativeUpdaterReady()) return null;
  try {
    return await AppUpdaterNative.getDownloadStatus();
  } catch {
    return null;
  }
}

export async function installDownloadedApk(): Promise<{
  launched: boolean;
  canInstallPackages: boolean;
  needsInstallPermission: boolean;
}> {
  if (!isAndroidNativeUpdaterReady()) {
    return {
      launched: false,
      canInstallPackages: true,
      needsInstallPermission: false,
    };
  }
  return await AppUpdaterNative.installDownloadedApk();
}

export async function openInstallUnknownAppsSettings(): Promise<boolean> {
  if (!isAndroidNativeUpdaterReady()) return true;
  try {
    const res = await AppUpdaterNative.openInstallUnknownAppsSettings();
    return Boolean(res.canInstallPackages);
  } catch {
    return false;
  }
}

export function subscribeUpdateDownloadProgress(
  onProgress: (progress: UpdateDownloadProgress) => void,
): () => void {
  if (!isAndroidNativeUpdaterReady()) {
    return () => {};
  }
  let disposed = false;
  let handle: {remove: () => Promise<void>} | null = null;

  void AppUpdaterNative.addListener('updateDownloadProgress', (progress) => {
    onProgress(progress);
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
