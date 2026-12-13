import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {findNearestCity} from '../data/cities';
import {UserLocation} from '../types';
import {
  AdhanSixPermissionKey,
  getMissingAdhanPermissionsList,
  openAdhanPermissionSystemPage,
  openNativeBootAutostartSettings,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  setSessionAudioUnlocked,
  subscribePermissionChanges,
} from '../utils/permissions';
import {CompactPermissionsBox} from './CompactPermissionsBox';

interface AdhanMilitaryLockScreenProps {
  snapshot: RealPermissionSnapshot;
  isRevoked?: boolean;
  onSaveLocation?: (loc: UserLocation) => void;
  onSnapshotUpdated: (snap: RealPermissionSnapshot) => void;
  onAllGranted: (snap: RealPermissionSnapshot) => void;
  onBack?: () => void;
}

export const AdhanMilitaryLockScreen: React.FC<AdhanMilitaryLockScreenProps> = ({
  snapshot,
  onSaveLocation,
  onSnapshotUpdated,
  onBack,
}) => {
  const [busyKey, setBusyKey] = useState<AdhanSixPermissionKey | null>(null);
  const actionLockRef = useRef(false);

  const missingPermissions = useMemo(
    () => getMissingAdhanPermissionsList(snapshot),
    [snapshot],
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

      {missingPermissions.length > 0 ? (
        <CompactPermissionsBox
          missingPermissions={missingPermissions}
          onActivatePermission={(key) => void handleActivateSingle(key)}
        />
      ) : (
        <div className="rounded-2xl border border-emerald-500/50 bg-[#071A12] px-3 py-2.5 text-center text-xs font-extrabold text-emerald-300">
          جميع الأذونات مفعلة ✅
        </div>
      )}

      <button
        type="button"
        onClick={() => void openNativeBootAutostartSettings()}
        className="flex min-h-[42px] w-full items-center justify-center rounded-2xl bg-[#C9A227] px-4 text-xs font-extrabold text-black active:scale-[0.98]"
      >
        فعّل التشغيل التلقائي
      </button>
    </div>
  );
};
