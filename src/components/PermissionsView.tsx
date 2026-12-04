import React, {useCallback, useEffect, useState} from 'react';
import {
  AlarmClock,
  BellRing,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Zap,
} from 'lucide-react';
import {
  openNativeOrBrowserSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
} from '../utils/permissions';

interface PermissionsViewProps {
  onBack?: () => void;
  onRequestGps?: () => void;
  onActivateAdhanEngine?: () => Promise<void> | void;
}

export const PermissionsView: React.FC<PermissionsViewProps> = ({
  onRequestGps,
  onActivateAdhanEngine,
}) => {
  const [snapshot, setSnapshot] = useState<RealPermissionSnapshot | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [requestingAll, setRequestingAll] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const refreshPermissions = useCallback(async () => {
    const next = await readRealPermissionsSnapshot();
    setSnapshot(next);
  }, []);

  useEffect(() => {
    void refreshPermissions();
    const handleFocus = () => {
      void refreshPermissions();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [refreshPermissions]);

  // 1. Location Button handler
  const handleLocationClick = () => {
    setLoadingKey('location');
    setStatusMsg(null);
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        () => {
          setLoadingKey(null);
          setStatusMsg('مفعل ✓');
          onRequestGps?.();
          void refreshPermissions();
        },
        () => {
          setLoadingKey(null);
          setStatusMsg('غير مفعل - جارٍ فتح إعدادات الموقع...');
          window.location.href =
            'intent://settings#Intent;action=android.settings.LOCATION_SOURCE_SETTINGS;end';
          window.setTimeout(() => {
            void openNativeOrBrowserSettings();
          }, 300);
        },
        {timeout: 6000, enableHighAccuracy: true},
      );
    } else {
      setLoadingKey(null);
      window.location.href =
        'intent://settings#Intent;action=android.settings.LOCATION_SOURCE_SETTINGS;end';
    }
  };

  // 2. Notifications Button handler
  const handleNotificationsClick = async () => {
    setLoadingKey('notifications');
    setStatusMsg(null);
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const res = await Notification.requestPermission();
        if (res === 'granted') {
          setStatusMsg('مفعل ✓');
          if (onActivateAdhanEngine) {
            await onActivateAdhanEngine();
          }
        } else {
          setStatusMsg('غير مفعل - جارٍ فتح إعدادات الإشعارات...');
          window.location.href =
            'intent://settings#Intent;action=android.settings.APP_NOTIFICATION_SETTINGS;S.android.provider.extra.APP_PACKAGE=com.islami;end';
          window.setTimeout(() => {
            void openNativeOrBrowserSettings();
          }, 300);
        }
      } else {
        window.location.href =
          'intent://settings#Intent;action=android.settings.APP_NOTIFICATION_SETTINGS;S.android.provider.extra.APP_PACKAGE=com.islami;end';
      }
    } finally {
      setLoadingKey(null);
      void refreshPermissions();
    }
  };

  // 3. Battery & App Settings Button handler (توفير البطارية والتطبيقات فوق بعض)
  const handleBatteryAndOverlayClick = () => {
    setLoadingKey('battery');
    setStatusMsg(null);
    window.location.href =
      'intent://settings#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:com.islami;end';
    window.setTimeout(() => {
      void openNativeOrBrowserSettings();
      setLoadingKey(null);
    }, 400);
  };

  // 4. Exact Alarm Button handler
  const handleExactAlarmClick = () => {
    setLoadingKey('exactAlarm');
    setStatusMsg(null);
    window.location.href =
      'intent://settings#Intent;action=android.settings.REQUEST_SCHEDULE_EXACT_ALARM;end';
    window.setTimeout(() => {
      void openNativeOrBrowserSettings();
      setLoadingKey(null);
    }, 400);
  };

  // 5. "اطلب كل الاذونات" Button handler: executes them one by one, then opens App Settings
  const handleRequestAll = async () => {
    setRequestingAll(true);
    setStatusMsg(null);
    try {
      // 1. Notifications
      if (typeof window !== 'undefined' && 'Notification' in window) {
        await Notification.requestPermission().catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 400));

      // 2. Geolocation
      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => resolve(true),
            () => resolve(false),
            {timeout: 4000},
          );
        });
      }
      await new Promise((r) => setTimeout(r, 400));

      // 3. Open App settings page for remaining exact alarm / battery optimizations
      window.location.href =
        'intent://settings#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:com.islami;end';
      await openNativeOrBrowserSettings();

      setStatusMsg('تم طلب الأذونات والانتقال لإعدادات التطبيق ✓');
      await refreshPermissions();
    } finally {
      setRequestingAll(false);
    }
  };

  return (
    <div className="space-y-3.5 pb-8">
      {/* Top Banner */}
      <div className="rounded-3xl border-2 border-[#C9A227] bg-[#0A0802] p-4 text-white shadow-xl">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#C9A227] bg-[#C9A227]/20 text-[#FCE38A]">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#FCE38A]">
              أذونات النظام الحقيقية
            </h2>
            <p className="mt-0.5 text-xs text-zinc-300">
              اضغط على أي زر أدناه لتفعيل الإذن أو الانتقال مباشرة إلى صفحة إعدادات النظام في هاتفك.
            </p>
          </div>
        </div>

        {/* Big Green Request All Button */}
        <button
          type="button"
          disabled={requestingAll}
          onClick={handleRequestAll}
          className="mt-3.5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 via-emerald-600 to-[#1FA47A] px-4 text-sm font-extrabold text-white shadow-lg active:scale-[0.98] disabled:opacity-60"
        >
          {requestingAll ? (
            <>
              <RefreshCw className="h-5 w-5 animate-spin" />
              <span>جاري طلب الأذونات والانتقال للإعدادات...</span>
            </>
          ) : (
            <>
              <ShieldCheck className="h-5 w-5" />
              <span>اطلب كل الاذونات</span>
            </>
          )}
        </button>

        {statusMsg && (
          <p className="mt-2.5 text-center text-xs font-bold text-[#FCE38A]">
            {statusMsg}
          </p>
        )}
      </div>

      {/* Buttons List */}
      <div className="space-y-3">
        {/* 1. زر الموقع */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C9A227]/40 bg-[#0F0D05] p-4 text-white sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C9A227] bg-[#C9A227]/15 text-[#FCE38A]">
              <MapPin className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-xs font-extrabold text-[#FCE38A]">
                إذن الموقع الجغرافي
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                حساب مواقيت الصلاة واتجاه القبلة بدقة
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingKey === 'location'}
            onClick={handleLocationClick}
            className="min-h-[42px] min-w-[160px] rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow transition-all active:scale-95"
          >
            {loadingKey === 'location' ? 'جاري الفحص...' : 'مفعل / اضغط للتفعيل'}
          </button>
        </div>

        {/* 2. زر الاشعارات */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C9A227]/40 bg-[#0F0D05] p-4 text-white sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C9A227] bg-[#C9A227]/15 text-[#FCE38A]">
              <BellRing className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-xs font-extrabold text-[#FCE38A]">
                إذن الإشعارات
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                إظهار إشعارات الأذان والتنبيهات المسبقة
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingKey === 'notifications'}
            onClick={() => void handleNotificationsClick()}
            className="min-h-[42px] min-w-[160px] rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow transition-all active:scale-95"
          >
            {loadingKey === 'notifications'
              ? 'جاري الفحص...'
              : 'مفعل / اضغط للتفعيل'}
          </button>
        </div>

        {/* 3. زر البطارية والتطبيقات فوق بعض */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C9A227]/40 bg-[#0F0D05] p-4 text-white sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C9A227] bg-[#C9A227]/15 text-[#FCE38A]">
              <Zap className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-xs font-extrabold text-[#FCE38A]">
                البطارية والتطبيقات فوق بعض
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                تجاهل تحسين البطارية والعرض فوق التطبيقات الأخرى
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingKey === 'battery'}
            onClick={handleBatteryAndOverlayClick}
            className="min-h-[42px] min-w-[160px] rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow transition-all active:scale-95"
          >
            اضغط للتفعيل من الاعدادات
          </button>
        </div>

        {/* 4. زر التنبيه الدقيق Exact Alarm */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C9A227]/40 bg-[#0F0D05] p-4 text-white sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C9A227] bg-[#C9A227]/15 text-[#FCE38A]">
              <AlarmClock className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-xs font-extrabold text-[#FCE38A]">
                المنبه الدقيق (Exact Alarm)
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                تشغيل الأذان في اللحظة المحددة تماماً بدون تأخير
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingKey === 'exactAlarm'}
            onClick={handleExactAlarmClick}
            className="min-h-[42px] min-w-[160px] rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow transition-all active:scale-95"
          >
            اضغط للتفعيل من الاعدادات
          </button>
        </div>
      </div>

      {/* Footer Settings Direct Open */}
      <div className="rounded-2xl border border-[#C9A227]/40 bg-[#0B0903] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[#C9A227]" />
            <span className="text-xs font-bold text-[#FCE38A]">
              فتح أذونات التطبيقات في إعدادات الهاتف مباشرة
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              window.location.href =
                'intent://settings#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:com.islami;end';
              void openNativeOrBrowserSettings();
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#C9A227] bg-black px-3.5 text-xs font-bold text-[#FCE38A] active:scale-95"
          >
            <span>افتح الإعدادات</span>
          </button>
        </div>
      </div>
    </div>
  );
};
