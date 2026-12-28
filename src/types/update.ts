export type NetworkTransportKind = 'wifi' | 'cellular' | 'none' | 'unknown';

export type DownloadStatusKind =
  | 'idle'
  | 'pending'
  | 'running'
  | 'paused'
  | 'successful'
  | 'failed'
  | 'needs_permission';

export interface AppVersionInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
  canInstallPackages: boolean;
  defaultUpdateUrl: string;
  networkTransport?: NetworkTransportKind;
  justUpdated?: boolean;
  previousVersionCode?: number;
  isGooglePlay?: boolean;
}

export interface UpdateCheckResult {
  configured: boolean;
  updateAvailable: boolean;
  hasNewerVersion?: boolean;
  currentVersionCode: number;
  currentVersionName: string;
  latestVersionCode: number;
  latestVersionName: string;
  apkUrl: string;
  changelog: string;
  releaseNotes?: string;
  forceUpdate?: boolean;
  isGooglePlay?: boolean;
  sourceUrl?: string;
  canInstallPackages?: boolean;
  networkTransport?: NetworkTransportKind;
  throttled?: boolean;
}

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
