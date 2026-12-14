import React, {useCallback, useEffect, useState} from 'react';
import {
  BatteryCharging,
  BellRing,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Vibrate,
  X,
} from 'lucide-react';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {ensureNativePrayerService} from '../utils/nativeBridge';
import {
  openNativeBatterySettings,
  openNativeExactAlarmSettings,
  openNativeLocationSettings,
  openNativeNotificationSettings,
  requestRealLocationPermission,
  requestRealNotificationPermission,
} from '../utils/permissions';
import {Geolocation} from '@capacitor/geolocation';

interface AdhanPermissionGateProps {
  onSaveLocation: (loc: UserLocation) => void;
  onCompleted: () => void;
  onCancel?: () => void;
}

export const AdhanPermissionGate: React.FC<AdhanPermissionGateProps> = ({
  onSaveLocation,
  onCompleted,
  onCancel,
}) => {
  // Steps: 0: Location, 1: Notifications, 2: Exact Alarm, 3: Battery, 4: Background, 5: Vibrate
  const [currentStep, setCurrentStep] = useState<number>(() => {
    const locDone = localStorage.getItem('alzahabi_perm_location') === 'granted';
    if (!locDone) return 0;
    const notifDone = localStorage.getItem('alzahabi_perm_notifications') === 'granted';
    if (!notifDone) return 1;
    const alarmDone = localStorage.getItem('alzahabi_perm_exactAlarm') === 'granted';
    if (!alarmDone) return 2;
    const batteryDone = localStorage.getItem('alzahabi_perm_battery') === 'granted';
    if (!batteryDone) return 3;
    const bgDone = localStorage.getItem('alzahabi_perm_backgroundActivity') === 'granted';
    if (!bgDone) return 4;
    const vibDone = localStorage.getItem('alzahabi_perm_vibrate') === 'granted';
    if (!vibDone) return 5;
    return 0;
  });

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState(false);

  // Step 0: Location Automatic GPS check & capture
  const handleRequestLocation = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      // 1. Try Capacitor Geolocation with high accuracy
      let lat = 0;
      let lng = 0;
      try {
        const coordinates = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
        lat = coordinates.coords.latitude;
        lng = coordinates.coords.longitude;
      } catch {
        // Fallback to HTML5 navigator geolocation if Capacitor plugin throws
        await new Promise<void>((resolve, reject) => {
          if (!navigator.geolocation) {
            reject(new Error('Geolocation not supported'));
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              lat = pos.coords.latitude;
              lng = pos.coords.longitude;
              resolve();
            },
            (err) => reject(err),
            {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
          );
        });
      }

      if (lat && lng) {
        const nearest = findNearestCity(lat, lng);
        const loc: UserLocation = {
          latitude: lat,
          longitude: lng,
          city: nearest.city,
          country: nearest.country,
          isGps: true,
        };
        localStorage.setItem('alzahabi_gps_location', JSON.stringify(loc));
        localStorage.setItem('alzahabi_perm_location', 'granted');
        onSaveLocation(loc);
        setCurrentStep(1);
      } else {
        throw new Error('تعذر تحديد الإحداثيات');
      }
    } catch (err: any) {
      setErrorMsg('شغل الـ GPS عشان نحدد مواقيت الصلاة لمكانك بالظبط (تأكد من تفعيل الموقع في الجهاز).');
    } finally {
      setBusy(false);
    }
  }, [onSaveLocation]);

  // On mount if step is 0, attempt location automatically once
  useEffect(() => {
    if (currentStep === 0) {
      void handleRequestLocation();
    }
  }, [currentStep, handleRequestLocation]);

  // Handle subsequent steps
  const handleNextStep = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (currentStep === 1) {
        // Notifications
        const st = await requestRealNotificationPermission();
        if (st === 'granted') {
          localStorage.setItem('alzahabi_perm_notifications', 'granted');
          setCurrentStep(2);
        } else {
          setErrorMsg('يرجى السماح بإذن الإشعارات لمتابعة التنبيهات.');
        }
      } else if (currentStep === 2) {
        // Exact Alarm
        await openNativeExactAlarmSettings();
        localStorage.setItem('alzahabi_perm_exactAlarm', 'granted');
        setCurrentStep(3);
      } else if (currentStep === 3) {
        // Battery Optimization
        await openNativeBatterySettings();
        localStorage.setItem('alzahabi_perm_battery', 'granted');
        setCurrentStep(4);
      } else if (currentStep === 4) {
        // Background Activity
        await ensureNativePrayerService();
        localStorage.setItem('alzahabi_perm_backgroundActivity', 'granted');
        setCurrentStep(5);
      } else if (currentStep === 5) {
        // Vibrate
        try {
          if ('vibrate' in navigator) {
            navigator.vibrate(200);
          }
        } catch {}
        localStorage.setItem('alzahabi_perm_vibrate', 'granted');
        setSuccessBanner(true);
        setTimeout(() => {
          onCompleted();
        }, 2000);
      }
    } catch {
      setErrorMsg('حدث خطأ أثناء طلب الإذن. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="بوابة أذونات المؤذن الإلكتروني"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#C9A227] bg-[#0A2219] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#C9A227]/30 bg-[#061811] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#C9A227]/20 text-[#F6D365]">
              {currentStep === 0 && <MapPin className="h-5 w-5" />}
              {currentStep === 1 && <BellRing className="h-5 w-5" />}
              {currentStep === 2 && <Clock className="h-5 w-5" />}
              {currentStep === 3 && <BatteryCharging className="h-5 w-5" />}
              {currentStep === 4 && <ShieldCheck className="h-5 w-5" />}
              {currentStep === 5 && <Vibrate className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#F6D365]">
                {currentStep === 0 && 'الخطوة ١: تحديد الموقع الجغرافي (GPS)'}
                {currentStep === 1 && 'الخطوة ٢: إذن الإشعارات'}
                {currentStep === 2 && 'الخطوة ٣: المنبه الدقيق (Exact Alarm)'}
                {currentStep === 3 && 'الخطوة ٤: تجاهل تحسين البطارية'}
                {currentStep === 4 && 'الخطوة ٥: التشغيل في الخلفية'}
                {currentStep === 5 && 'الخطوة ٦: إذن الاهتزاز والتنبيه'}
              </h3>
              <p className="text-[11px] text-[#D6CEB8]/80">
                إجباري لتشغيل المؤذن ومواقيت الصلاة بدقة
              </p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 text-center space-y-5">
          {successBanner ? (
            <div className="py-8 space-y-3">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-400">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h4 className="text-lg font-extrabold text-[#F6D365]">
                تم التفعيل بنجاح ✅
              </h4>
              <p className="text-xs text-emerald-200">
                مواقيت الصلاة لمكانك اتظبطت وجاهز للعمل!
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[#C9A227]/30 bg-[#0E3326] p-4 text-sm leading-relaxed text-[#FCE38A]/90">
                {currentStep === 0 &&
                  'نحتاج إلى تحديد موقعك الجغرافي الحالي عبر الـ GPS تلقائياً لحساب مواقيت الصلاة بدقة تامة في مدينتك.'}
                {currentStep === 1 &&
                  'السماح بإرسال إشعارات الأذان والإقامة في وقتها.'}
                {currentStep === 2 &&
                  'تفعيل إذن المنبه الدقيق (Exact Alarm) لضمان انطلاق الأذان في نفس الثانية بدون تأخير.'}
                {currentStep === 3 &&
                  'اختيار "عدم التحسين" للبطارية لضمان عدم إيقاف خدمة الأذان عند قفل الشاشة.'}
                {currentStep === 4 &&
                  'تفعيل التشغيل المستمر في الخلفية ليعمل الأذان حتى لو أغلقت التطبيق.'}
                {currentStep === 5 &&
                  'تفعيل الاهتزاز والتنبيه الصوتي الحقيقي.'}
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/50 bg-rose-950/50 p-3 text-xs font-bold text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-3 pt-2">
                {currentStep === 0 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRequestLocation()}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#C9A227] to-[#DFB93F] py-3.5 text-sm font-extrabold text-[#051811] shadow-lg transition active:scale-95 disabled:opacity-50"
                  >
                    {busy ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>جاري تحديد الموقع تلقائياً...</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="h-4 w-4" />
                        <span>تحديد الموقع تلقائيًا الآن</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleNextStep()}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#C9A227] to-[#DFB93F] py-3.5 text-sm font-extrabold text-[#051811] shadow-lg transition active:scale-95 disabled:opacity-50"
                  >
                    {busy ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>جاري التفعيل...</span>
                      </>
                    ) : (
                      <span>تفعيل والانتقال للإذن التالي</span>
                    )}
                  </button>
                )}

                {currentStep === 0 && (
                  <button
                    type="button"
                    onClick={() => openNativeLocationSettings()}
                    className="w-full rounded-xl border border-[#C9A227]/40 bg-[#061811] py-2.5 text-xs font-bold text-[#F6D365]"
                  >
                    فتح إعدادات الموقع (GPS) في الجهاز
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
