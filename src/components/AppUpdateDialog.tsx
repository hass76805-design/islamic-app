import React, {useState} from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Info,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wifi,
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
  const [showDetails, setShowDetails] = useState(false);
  const [cellularConfirmOpen, setCellularConfirmOpen] = useState(false);

  const status = progress?.status || 'idle';
  const isDownloading =
    status === 'pending' || status === 'running' || status === 'paused';
  const isPaused = status === 'paused';
  const isDownloaded = status === 'successful';
  const needsPerm =
    Boolean(progress?.needsInstallPermission) || status === 'needs_permission';
  const pct = Math.max(0, Math.min(100, progress?.progress || 0));

  const handlePrimaryUpdateClick = () => {
    if (update.networkTransport === 'cellular' && !cellularConfirmOpen) {
      setCellularConfirmOpen(true);
      return;
    }
    setCellularConfirmOpen(false);
    onUpdateNow();
  };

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
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black leading-snug text-[#FCE38A]">
                  يوجد تحديث جديد
                </h2>
                {update.forceUpdate && (
                  <span className="rounded-md border border-rose-500/50 bg-rose-950/80 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-300">
                    إجباري
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] font-bold text-zinc-400">
                الإصدار الحالي: v{update.currentVersionName} (كود {update.currentVersionCode}) ← الجديد: v{update.latestVersionName} (كود {update.latestVersionCode})
              </p>
            </div>
          </div>
          {!update.forceUpdate && (
            <button
              type="button"
              onClick={onLater}
              aria-label="إغلاق التحديث مؤقتاً"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Release Notes Banner */}
        <div className="mt-3 rounded-2xl border border-[#C9A227]/35 bg-[#100D04] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200">
          <p className="mb-1 text-[11px] font-extrabold text-[#C9A227]">
            ما الجديد في هذا التحديث:
          </p>
          <p className="whitespace-pre-line text-[11px] text-[#E6DFC8]">
            {update.releaseNotes || update.changelog || `تحسينات عامة واستقرار المنبهات بدقة كاملة.`}
          </p>
          <p className="mt-2 text-[10px] font-bold text-emerald-300">
            ✓ سيتم التثبيت فوق النسخة الحالية مع الحفاظ التام على موقعك وبياناتك وإعداداتك.
          </p>
        </div>

        {cellularConfirmOpen && !isDownloading && !isDownloaded && (
          <div className="mt-3.5 space-y-2 rounded-2xl border border-amber-500/60 bg-amber-950/30 p-3 text-xs font-bold text-amber-200">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                أنت متصل حالياً ببيانات الهاتف (وليست شبكة Wi-Fi). هل تريد المتابعة وتنزيل التحديث الآن؟
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setCellularConfirmOpen(false);
                  onUpdateNow();
                }}
                className="min-h-[38px] rounded-xl bg-[#C9A227] px-3 text-xs font-black text-black active:scale-95"
              >
                نعم، تنزيل الآن
              </button>
              <button
                type="button"
                onClick={() => setCellularConfirmOpen(false)}
                className="min-h-[38px] rounded-xl border border-zinc-600 bg-black px-3 text-xs font-bold text-zinc-300 active:scale-95"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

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
                    <span>جاري التحديث... {pct}%</span>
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
              <span>تم تنزيل التحديث بنجاح (100%)</span>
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
          <div className="mt-3 space-y-2 rounded-xl border border-rose-500/50 bg-rose-950/40 p-3 text-xs font-bold text-rose-300">
            <p>{errorMessage}</p>
            {update.apkUrl && (
              <button
                type="button"
                onClick={() => window.open(update.apkUrl, '_blank')}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#C9A227] bg-[#C9A227]/20 px-3 text-xs font-extrabold text-[#FCE38A] active:scale-95"
              >
                <ExternalLink className="h-4 w-4" />
                <span>التحميل المباشر عبر المتصفح كبديل</span>
              </button>
            )}
          </div>
        )}

        {/* Action Buttons: تحديث الآن / لاحقاً / فتح في المتصفح */}
        <div className={`mt-4 grid gap-2 ${update.forceUpdate ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {isDownloaded ? (
            <button
              type="button"
              onClick={onInstallNow}
              className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-2xl bg-[#C9A227] px-2 text-xs font-black text-black active:scale-95"
            >
              <Download className="h-4 w-4" />
              <span>تثبيت الآن</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isDownloading}
              onClick={handlePrimaryUpdateClick}
              className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-2xl bg-[#C9A227] px-2 text-xs font-black text-black active:scale-95 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{isDownloading ? `${pct}%` : 'تحديث الآن'}</span>
            </button>
          )}

          {!update.forceUpdate && (
            <button
              type="button"
              onClick={onLater}
              className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-[#C9A227]/60 bg-black px-2 text-xs font-extrabold text-[#FCE38A] active:scale-95"
            >
              لاحقاً
            </button>
          )}

          {update.apkUrl && (
            <button
              type="button"
              onClick={() => window.open(update.apkUrl, '_blank')}
              className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-2xl border border-zinc-700 bg-zinc-900 px-2 text-xs font-extrabold text-zinc-300 active:scale-95"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#C9A227]" />
              <span>في المتصفح</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
