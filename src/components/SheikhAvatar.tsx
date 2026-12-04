import React from 'react';

interface SheikhAvatarProps {
  nameOrId: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SHEIKH_IMAGE_MAP: Record<string, string> = {
  minshawi: '/sheikhs/minshawi.jpg',
  abdulbasit: '/sheikhs/abdulbasit.jpg',
  alafasy: '/sheikhs/alafasy.jpg',
  sudais: '/sheikhs/sudais.jpg',
  dosari: '/sheikhs/dosari.jpg',
  muaiqly: '/sheikhs/muaiqly.png',
  husary: '/sheikhs/husary.jpg',
  ghamdi: '/sheikhs/ghamdi.jpg',
  ajamy: '/sheikhs/ajamy.png',
  shuraim: '/sheikhs/shuraim.png',
  banna: '/sheikhs/banna.webp',
  hudhaify: '/sheikhs/hudhaify.jpg',
  tablawi: '/sheikhs/tablawi.webp',
  jibreel: '/sheikhs/jibreel.webp',
  ayyub: '/sheikhs/ayyub.webp',
  basfar: '/sheikhs/basfar.webp',
  juhany: '/sheikhs/juhany.png',
  shatri: '/sheikhs/shatri.webp',
  qatami: '/sheikhs/qatami.jpg',
  rifai: '/sheikhs/rifai.webp',
  akhdar: '/sheikhs/akhdar.webp',
  matroud: '/sheikhs/matroud.jpg',
  abbad: '/sheikhs/abbad.webp',
  bukhatir: '/sheikhs/bukhatir.webp',
  budair: '/sheikhs/budair.jpg',
  qasim: '/sheikhs/qasim.jpg',
  thubayti: '/sheikhs/thubayti.jpg',
  alijaber: '/sheikhs/alijaber.jpg',
  qahtani: '/sheikhs/qahtani.webp',
  suwaid: '/sheikhs/suwaid.jpg',
  naina: '/sheikhs/naina.jpg',
  mustafa_ismail: '/sheikhs/mustafa_ismail.jpg',
  salama: '/sheikhs/salama.webp',
  nabil_rifai: '/sheikhs/nabil_rifai.webp',
  sahl_yassin: '/sheikhs/sahl_yassin.webp',
  tunaiji: '/sheikhs/tunaiji.webp',
  alaqmi: '/sheikhs/kalaqmi.jpg',
  souissi: '/sheikhs/souissi.webp',
  abdulkareem: '/sheikhs/abdulkareem.jpg',
  luhaidan: '/sheikhs/luhaidan.webp',
  jalil: '/sheikhs/jalil.webp',
  idrees: '/sheikhs/idrees.webp',
  muhaisni: '/sheikhs/muhaisni.jpg',
  kalbani: '/sheikhs/kalbani.jpg',
  hatem: '/sheikhs/hatem.webp',
  kouchi: '/sheikhs/kouchi.jpg',
  kazabri: '/sheikhs/kazabri.webp',
  sufi: '/sheikhs/sufi.webp',
  khayyat: '/sheikhs/khayyat.webp',
  yamani: '/sheikhs/yamani.jpg',
  mulla: '/sheikhs/mulla.jpg',
  naqshabandi: '/sheikhs/naqshabandi.jpg',
  shaarawy: '/sheikhs/shaarawy.jpg',
  alawadi: '/sheikhs/alawadi.jpg',
  suwaidan: '/sheikhs/suwaidan.jpg',
  amrkhaled: '/sheikhs/amrkhaled.jpg',
  islam_sobhi: '/sheikhs/islam_sobhi.webp',
  hadrawi: '/sheikhs/hadrawi.jpg',
  zamil: '/sheikhs/zamil.webp',
  hassan_saleh: '/sheikhs/hassan_saleh.webp',
  aziz_alili: '/sheikhs/aziz_alili.webp',
  rachid_bilal: '/sheikhs/rachid_bilal.webp',
};

function resolveAvatarSrc(key: string): string {
  const k = key.trim().toLowerCase();
  if (SHEIKH_IMAGE_MAP[k]) return SHEIKH_IMAGE_MAP[k];
  for (const [id, url] of Object.entries(SHEIKH_IMAGE_MAP)) {
    if (k.includes(id) || id.includes(k)) return url;
  }
  if (k.includes('عفاسي') || k.includes('الشفاسي')) return SHEIKH_IMAGE_MAP.alafasy;
  if (k.includes('سديس')) return SHEIKH_IMAGE_MAP.sudais;
  if (k.includes('معيقلي')) return SHEIKH_IMAGE_MAP.muaiqly;
  if (k.includes('عبدالباسط') || k.includes('عبد الباسط')) return SHEIKH_IMAGE_MAP.abdulbasit;
  if (k.includes('منشاوي')) return SHEIKH_IMAGE_MAP.minshawi;
  if (k.includes('حسري')) return SHEIKH_IMAGE_MAP.husary;
  if (k.includes('غامدي')) return SHEIKH_IMAGE_MAP.ghamdi;
  if (k.includes('دوسري')) return SHEIKH_IMAGE_MAP.dosari;
  if (k.includes('الشعراوي')) return SHEIKH_IMAGE_MAP.shaarawy;
  if (k.includes('العوضي')) return SHEIKH_IMAGE_MAP.alawadi;
  if (k.includes('السويدان')) return SHEIKH_IMAGE_MAP.suwaidan;
  if (k.includes('نقشبندي')) return SHEIKH_IMAGE_MAP.naqshabandi;
  return '/sheikhs/alafasy.jpg';
}

export const SheikhAvatar: React.FC<SheikhAvatarProps> = ({
  nameOrId,
  className = '',
  size = 'md',
}) => {
  const [hasError, setHasError] = React.useState(false);
  const src = resolveAvatarSrc(nameOrId);

  const sizeClasses = {
    sm: 'h-7 w-7 text-[10px]',
    md: 'h-10 w-10 text-xs',
    lg: 'h-14 w-14 text-sm',
    xl: 'h-20 w-20 text-base',
  }[size];

  const initials = nameOrId
    .replace(/الشيخ|الدكتور|د\.|فضيلة/g, '')
    .trim()
    .slice(0, 2);

  if (hasError) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-full border border-[#C9A227] bg-[#1C1604] font-extrabold text-[#FCE38A] shadow-sm ${sizeClasses} ${className}`}
      >
        <span>{initials || 'شيخ'}</span>
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full border-2 border-[#C9A227] bg-[#141004] shadow-sm ${sizeClasses} ${className}`}
    >
      <img
        src={src}
        alt={nameOrId}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
};
