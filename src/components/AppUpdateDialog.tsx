import React from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {
  UpdateCheckResult,
  UpdateDownloadProgress,
} from '../services/appUpdater';

interface AppUpdateDialogProps {
  update: UpdateCheckResult;
  progress: UpdateDownloadProgress | null;
  errorMessage: string | null;
  onUpdateNow: () => void;
  onLater: () => void;
  onInstallNow: () => void;
  onOpenInstallPermission: () => void;
}

function formatMegabytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0';
  return (bytes / (1024 * 1024)).toFixed(1);
}

export const AppUpdateDialog: React.FC<AppUpdateDialogProps> = ({
  update,
  progress,
  errorMessage,
  onUpdateNow,
  onLater,
  onInstallNow,
  onOpenInstallPermission,
}) => {
  const status = progress?.status || 'idle';
  const isDownloading =
    status === 'pending' || status === 'running' || status === 'paused';
  const isPaused = status === 'paused';
  const isDownloaded = status === 'successful';
  const needsPerm =
    Boolean(progress?.needsInstallPermission) || status === 'needs_permission';
  const pct = Math.max(0, Math.min(100, progress?.progress || 0));

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تحديث جديد للتطبيق"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-[#070707] p-5 text-white shadow-[0_0_45px_rgba(201,162,39,0.3)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/15 text-[#FCE38A]">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-black leading-snug text-[#FCE38A]">
                في تحديث جديد - v{update.latestVersionName} - عايز تحدث دلوقتي؟
              </h2>
              <p className="mt-0.5 text-[11px] font-bold text-zinc-400">
                الإصدار الحالي: v{update.currentVersionName} (كود{' '}
                {update.currentVersionCode}) ← الجديد: v
                {update.latestVersionName} (كود {update.latestVersionCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLater}
            aria-label="إغلاق"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {update.changelog && (
          <div className="mt-3.5 rounded-2xl border border-[#C9A227]/35 bg-[#100D04] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200">
            <p className="mb-1 text-[11px] font-extrabold text-[#C9A227]">
              ما الجديد في هذا التحديث:
            </p>
            <p className="whitespace-pre-line">{update.changelog}</p>
          </div>
        )}

        <p className="mt-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-[11px] font-bold text-emerald-300">
          سيتم التحديث فوق التطبيق الحالي مباشرة مع الحفاظ الكامل على موقعك المحفوظ وإعدادات الأذان وأذوناتك بدون مسح أي بيانات.
        </p>

        {isDownloading && (
          <div className="mt-3.5 space-y-2 rounded-2xl border border-[#C9A227]/50 bg-black/80 p-3.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="flex items-center gap-1.5 text-[#FCE38A]">
                {isPaused ? (
                  <>
                    <WifiOff className="h-4 w-4 text-amber-400" />
                    <span>في انتظار عودة الإنترنت للاستكمال...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin text-[#C9A227]" />
                    <span>جاري تحميل التحديث في الخلفية...</span>
                  </>
                )}
              </span>
              <span className="tabular-nums text-[#FCE38A]">{pct}%</span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-[#C9A227] transition-all duration-300"
                style={{width: `${pct}%`}}
              />
            </div>

            {progress && progress.totalBytes > 0 && (
              <p className="text-[11px] font-bold text-zinc-400 tabular-nums">
                {formatMegabytes(progress.downloadedBytes)} MB /{' '}
                {formatMegabytes(progress.totalBytes)} MB
              </p>
            )}
          </div>
        )}

        {isDownloaded && (
          <div className="mt-3.5 rounded-2xl border border-emerald-500/50 bg-emerald-950/30 p-3 text-xs font-bold text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>تم تنزيل ملف التحديث بنجاح (100%)</span>
            </div>
          </div>
        )}

        {needsPerm && (
          <div className="mt-3 space-y-2 rounded-2xl border border-amber-500/60 bg-amber-950/30 p-3 text-xs font-bold text-amber-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                اسمح للتطبيق بتثبيت التحديثات من الإعدادات ثم اضغط تثبيت الآن.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenInstallPermission}
              className="flex min-h-[40px] w-full items-center justify-center rounded-xl bg-amber-400 px-3 text-xs font-black text-black active:scale-95"
            >
              فتح إذن تثبيت التطبيقات
            </button>
          </div>
        )}

        {errorMessage && (
          <p className="mt-3 rounded-xl border border-rose-500/50 bg-rose-950/30 px-3 py-2 text-xs font-bold text-rose-300">
            {errorMessage}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {isDownloaded ? (
            <button
              type="button"
              onClick={onInstallNow}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#C9A227] px-4 text-xs font-black text-black active:scale-95"
            >
              <Download className="h-4 w-4" />
              <span>تثبيت الآن</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isDownloading}
              onClick={onUpdateNow}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#C9A227] px-4 text-xs font-black text-black active:scale-95 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{isDownloading ? `${pct}%` : 'حدث دلوقتي'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLater}
            className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-[#C9A227]/60 bg-black px-4 text-xs font-extrabold text-[#FCE38A] active:scale-95"
          >
            بعدين
          </button>
        </div>
      </div>
    </div>
  );
};
