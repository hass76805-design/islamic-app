import React, {useCallback, useEffect, useState} from 'react';
import {UserLocation} from '../types';
import {
  INITIAL_REAL_PERMISSION_SNAPSHOT,
  readRealPermissionsSnapshot,
  RealPermissionSnapshot,
  subscribePermissionChanges,
} from '../utils/permissions';
import {AdhanMilitaryLockScreen} from './AdhanMilitaryLockScreen';

export interface PermissionsViewProps {
  onBack?: () => void;
  onRequestGps?: () => void;
  onActivateAdhanEngine?: () => Promise<void> | void;
  onSaveLocation?: (loc: UserLocation) => void;
  noticeMessage?: string | null;
}

export const PermissionsView: React.FC<PermissionsViewProps> = ({
  onBack,
  onActivateAdhanEngine,
  onSaveLocation,
}) => {
  const [snap, setSnap] = useState<RealPermissionSnapshot>(
    INITIAL_REAL_PERMISSION_SNAPSHOT,
  );

  const checkPerms = useCallback(async () => {
    try {
      const next = await readRealPermissionsSnapshot();
      setSnap(next);
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    void checkPerms();
    const unsub = subscribePermissionChanges(() => {
      void checkPerms();
    });
    return () => {
      unsub();
    };
  }, [checkPerms]);

  return (
    <AdhanMilitaryLockScreen
      snapshot={snap}
      onSaveLocation={onSaveLocation}
      onSnapshotUpdated={setSnap}
      onBack={onBack}
      onAllGranted={async (grantedSnap) => {
        setSnap(grantedSnap);
        try {
          await onActivateAdhanEngine?.();
        } catch {
          // non-blocking
        }
        onBack?.();
      }}
    />
  );
};
