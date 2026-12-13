import React from 'react';
import {AdhanSixPermissionKey} from '../utils/permissions';

export interface CompactMissingPermissionItem {
  key: AdhanSixPermissionKey;
  labelAr: string;
}

interface CompactPermissionsBoxProps {
  missingPermissions: CompactMissingPermissionItem[];
  onActivatePermission: (key: AdhanSixPermissionKey) => void;
}

/**
 * Ultra-compact single-box permissions bar above Home:
 * - Zero long descriptions, zero large icons, zero sub-pages.
 * - Shows ONLY missing permissions, 1 line each: "<Name> ❌ [ فعّل ]"
 * - Auto-hides immediately when all permissions are granted.
 */
export const CompactPermissionsBox: React.FC<CompactPermissionsBoxProps> = ({
  missingPermissions,
  onActivatePermission,
}) => {
  if (!missingPermissions || missingPermissions.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="تفعيل الأذونات"
      className="space-y-1.5 rounded-2xl border border-[#C9A227]/70 bg-[#120D05] p-2.5 text-white"
    >
      {missingPermissions.map((item) => (
        <div
          key={item.key}
          className="flex items-center justify-between gap-2 rounded-xl bg-black/55 px-2.5 py-1.5"
        >
          <span className="truncate text-xs font-bold text-white">
            {item.labelAr} ❌
          </span>
          <button
            type="button"
            onClick={() => onActivatePermission(item.key)}
            className="min-h-[30px] shrink-0 rounded-lg bg-[#C9A227] px-3 text-xs font-extrabold text-black active:scale-95"
          >
            فعّل
          </button>
        </div>
      ))}
    </section>
  );
};
