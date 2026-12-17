import {Capacitor, registerPlugin} from '@capacitor/core';
import {detectRuntimePlatform} from '../utils/nativeBridge';

export const CURRENT_WEB_VERSION_CODE = 5;
export const CURRENT_WEB_VERSION_NAME = '1.4';
export const APP_PACKAGE_ID = 'com.alzahabi.adhan.app';

export interface AppVersionInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
  canInstallPackages: boolean;
  defaultUpdateUrl: string;
}

export interface UpdateCheckResult {
  configured: boolean;
  updateAvailable: boolean;
  currentVersionCode: number;
  currentVersionName: string;
  latestVersionCode: number;
  latestVersionName: string;
  apkUrl: string;
  changelog: string;
  sourceUrl?: string;
  canInstallPackages?: boolean;
  throttled?: boolean;
}

export type DownloadStatusKind =
  | 'idle'
  | 'pending'
  | 'running'
  | 'paused'
  | 'successful'
  | 'failed'
  | 'needs_permission';

export interface UpdateDownloadProgress {
  downloadId: number;
  status: DownloadStatusKind;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  reason?: number;
  canInstallPackages?: boolean;
  needsInstallPermission?: boolean;
}

interface AppUpdaterNativePlugin {
  getAppVersionInfo(): Promise<AppVersionInfo>;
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
const DISMISSED_KEY = 'alzahabi_dismissed_update_code_v1';
const LAST_CHECK_KEY = 'alzahabi_last_update_check_v1';
const CHECK_THROTTLE_MS = 24 * 60 * 60 * 1000; // 24 ساعة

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
  return Array.from(new Set(urls));
}

function isAndroidNativeUpdaterReady(): boolean {
  return (
    detectRuntimePlatform() === 'capacitor-android' &&
    Capacitor.isPluginAvailable('AppUpdater')
  );
}

function getDismissedCode(): number {
  try {
    return Number(window.localStorage.getItem(DISMISSED_KEY) || -1);
  } catch { return -1; }
}

export async function dismissAppUpdate(versionCode: number): Promise<void> {
  try { window.localStorage.setItem(DISMISSED_KEY, String(versionCode)); } catch {}
  if (isAndroidNativeUpdaterReady()) {
    try { await AppUpdaterNative.dismissUpdate({versionCode}); } catch {}
  }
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
  const force = Boolean(opts?.force);
  // FIX: throttle web - مرة واحدة في اليوم بس لو مش force
  if (!force && typeof window !== 'undefined') {
    try {
      const last = Number(window.localStorage.getItem(LAST_CHECK_KEY) || 0);
      if (last > 0 && Date.now() - last < CHECK_THROTTLE_MS) {
        return {
          configured: true, updateAvailable: false, throttled: true,
          currentVersionCode: CURRENT_WEB_VERSION_CODE,
          currentVersionName: CURRENT_WEB_VERSION_NAME,
          latestVersionCode: CURRENT_WEB_VERSION_CODE,
          latestVersionName: CURRENT_WEB_VERSION_NAME,
          apkUrl: '', changelog: '', canInstallPackages: true,
        };
      }
    } catch {}
  }

  if (isAndroidNativeUpdaterReady()) {
    const nativeRes = await AppUpdaterNative.checkForUpdate({
      updateUrl: opts?.updateUrl || '',
      force,
    });
    const currentCode = Number(nativeRes.currentVersionCode || 0);
    const latestCode = Number(nativeRes.latestVersionCode || 0);
    const apkUrl = String(nativeRes.apkUrl || '').trim();
    const dismissed = getDismissedCode();
    return {
      ...nativeRes,
      currentVersionCode: currentCode,
      latestVersionCode: latestCode,
      apkUrl,
      updateAvailable: latestCode > currentCode && Boolean(apkUrl) && latestCode !== dismissed,
    };
  }

  // Web/Preview fallback reading update.json cleanly
  const candidates = getConfiguredUpdateUrls(opts?.updateUrl);
  if (candidates.length === 0) {
    candidates.push('/update.json');
  }

  for (const baseUrl of candidates) {
    try {
      const sep = baseUrl.includes('?') ? '&' : '?';
      const resp = await fetch(`${baseUrl}${sep}t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!resp.ok) continue;
      const json = (await resp.json()) as {
        latestVersionCode?: number;
        latestVersionName?: string;
        apkUrl?: string;
        changelog?: string;
      };
      if (typeof json.latestVersionCode !== 'number') continue;
      try { window.localStorage.setItem(LAST_CHECK_KEY, String(Date.now())); } catch {}
      const apkUrl = String(json.apkUrl || '').trim();
      const dismissed = getDismissedCode();
      return {
        configured: true,
        updateAvailable:
          json.latestVersionCode > CURRENT_WEB_VERSION_CODE &&
          Boolean(apkUrl) && json.latestVersionCode !== dismissed,
        currentVersionCode: CURRENT_WEB_VERSION_CODE,
        currentVersionName: CURRENT_WEB_VERSION_NAME,
        latestVersionCode: json.latestVersionCode,
        latestVersionName: String(
          json.latestVersionName || json.latestVersionCode,
        ),
        apkUrl,
        changelog: String(json.changelog || ''),
        sourceUrl: baseUrl,
        canInstallPackages: true,
      };
    } catch {
      // try next candidate
    }
  }

  return {
    configured: false,
    updateAvailable: false,
    currentVersionCode: CURRENT_WEB_VERSION_CODE,
    currentVersionName: CURRENT_WEB_VERSION_NAME,
    latestVersionCode: CURRENT_WEB_VERSION_CODE,
    latestVersionName: CURRENT_WEB_VERSION_NAME,
    apkUrl: '',
    changelog: '',
    canInstallPackages: true,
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
