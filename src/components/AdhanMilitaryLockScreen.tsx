import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {
  AdhanSixPermissionKey,
  getMilitaryRequiredKeys,
  openAdhanPermissionSystemPage,
  openNativeBootAutostartSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from '../utils/permissions';

interface AdhanMilitaryLockScreenProps {
  snapshot: RealPermissionSnapshot;
  isRevoked?: boolean;
  onSaveLocation?: (loc: UserLocation) => void;
  onSnapshotUpdated: (snap: RealPermissionSnapshot) => void;
  onAllGranted: (snap: RealPermissionSnapshot) => void;
  onBack?: () => void;
}

const LABELS_AR: Record<AdhanSixPermissionKey, string> = {
  notifications: 'الإشعارات',
  location: 'الموقع الدقيق (GPS)',
  exactAlarm: 'المنبه الدقيق (Exact Alarm)',
  fullScreenIntent: 'شاشة الأذان على شاشة القفل',
  battery: 'تجاهل تحسين البطارية',
  overlay: 'الظهور فوق التطبيقات',
  backgroundActivity: 'التشغيل بالخلفية والتلقائي',
  phoneState: 'حالة المكالمات (عدم المقاطعة)',
};

export const AdhanMilitaryLockScreen: React.FC<AdhanMilitaryLockScreenProps> = ({
  snapshot,
  onSaveLocation,
  onSnapshotUpdated,
  onBack,
}) => {
  const [busyKey, setBusyKey] = useState<AdhanSixPermissionKey | null>(null);
  const actionLockRef = useRef(false);

  const requiredKeys = useMemo(() => getMilitaryRequiredKeys(), []);
  const allGranted = useMemo(
    () => requiredKeys.every((key) => Boolean(snapshot[key]?.granted)),
    [requiredKeys, snapshot],
  );

  const handleSaveGpsCoords = useCallback(
    ({latitude, longitude}: {latitude: number; longitude: number}) => {
      if (!onSaveLocation) return;
      const nearest = findNearestCity(latitude, longitude);
      onSaveLocation({
        latitude,
        longitude,
        city: nearest.city,
        country: nearest.country,
        isGps: true,
      });
    },
    [onSaveLocation],
  );

  const refreshFromSystem = useCallback(async () => {
    const fresh = await readRealPermissionsSnapshot();
    onSnapshotUpdated(fresh);
  }, [onSnapshotUpdated]);

  useEffect(() => {
    const unsub = subscribePermissionChanges(() => {
      void refreshFromSystem();
    });
    return () => {
      unsub();
    };
  }, [refreshFromSystem]);

  const handleActivateSingle = async (key: AdhanSixPermissionKey) => {
    if (actionLockRef.current || busyKey) return;
    setSessionAudioUnlocked(true);
    setBusyKey(key);
    actionLockRef.current = true;
    try {
      const after = await openAdhanPermissionSystemPage(key, handleSaveGpsCoords);
      onSnapshotUpdated(after);
    } finally {
      actionLockRef.current = false;
      setBusyKey(null);
    }
  };

  return (
    <div dir="rtl" className="mx-auto w-full max-w-md space-y-3 pb-6">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#C9A227]/50 bg-[#0D0A04] px-3 text-xs font-extrabold text-[#FCE38A] active:scale-95"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>رجوع</span>
        </button>
      )}

      {allGranted && (
        <div className="rounded-2xl border border-emerald-500/50 bg-[#071A12] px-3 py-2.5 text-center text-xs font-extrabold text-emerald-300">
          تم السماح ✅ — جميع أذونات الأذان مفعلة
        </div>
      )}

      <div className="space-y-2 rounded-2xl border border-[#C9A227]/60 bg-[#090804] p-3">
        {requiredKeys.map((key) => {
          const entry = snapshot[key];
          const granted = Boolean(entry?.granted);
          return (
            <div
              key={key}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                granted
                  ? 'border-emerald-500/40 bg-emerald-950/25'
                  : 'border-[#C9A227]/35 bg-black/60'
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">
                  {LABELS_AR[key]}
                </p>
                <p
                  className={`text-[10px] font-bold ${
                    granted ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {granted ? 'تم السماح ✅' : 'غير مفعل — اضغط للتفعيل'}
                </p>
              </div>
              {granted ? (
                <span className="shrink-0 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
                  تم السماح ✅
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busyKey === key}
                  onClick={() => void handleActivateSingle(key)}
                  className="min-h-[34px] shrink-0 rounded-lg bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95 disabled:opacity-50"
                >
                  {busyKey === key ? '...' : 'فعّل الآن'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => void openNativeBootAutostartSettings()}
        className="flex min-h-[42px] w-full items-center justify-center rounded-2xl bg-[#C9A227] px-4 text-xs font-extrabold text-black active:scale-[0.98]"
      >
        إعدادات التشغيل التلقائي والبطارية
      </button>
    </div>
  );
};
