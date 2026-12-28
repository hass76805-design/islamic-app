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
  souissi: '/sheikhs/souissi.webp',
  luhaidan: '/sheikhs/luhaidan.webp',
  jalil: '/sheikhs/jalil.webp',
  idrees: '/sheikhs/idrees.webp',
  kalbani: '/sheikhs/kalbani.jpg',
  hatem: '/sheikhs/hatem.webp',
  kouchi: '/sheikhs/kouchi.jpg',
  kazabri: '/sheikhs/kazabri.webp',
  sufi: '/sheikhs/sufi.webp',
  khayyat: '/sheikhs/khayyat.webp',
  mulla: '/sheikhs/mulla.jpg',
  naqshabandi: '/sheikhs/naqshabandi.jpg',
  shaarawy: '/sheikhs/shaarawy.jpg',
  alawadi: '/sheikhs/alawadi.jpg',
  suwaidan: '/sheikhs/suwaidan.jpg',
  amrkhaled: '/sheikhs/amrkhaled.jpg',
  zamil: '/sheikhs/zamil.webp',
  hassan_saleh: '/sheikhs/hassan_saleh.webp',
  aziz_alili: '/sheikhs/aziz_alili.webp',
  rachid_bilal: '/sheikhs/rachid_bilal.webp',
};

function resolveAvatarSrc(key: string): string | null {
  const k = key.trim().toLowerCase();
  if (!k) return null;
  if (SHEIKH_IMAGE_MAP[k]) return SHEIKH_IMAGE_MAP[k];
  for (const [id, url] of Object.entries(SHEIKH_IMAGE_MAP)) {
    if (k.includes(id) || (k.length >= 4 && id.includes(k))) return url;
  }
  if (k.includes('عفاسي')) return SHEIKH_IMAGE_MAP.alafasy;
  if (k.includes('سديس')) return SHEIKH_IMAGE_MAP.sudais;
  if (k.includes('معيقلي')) return SHEIKH_IMAGE_MAP.muaiqly;
  if (k.includes('عبدالباسط') || k.includes('عبد الباسط')) return SHEIKH_IMAGE_MAP.abdulbasit;
  if (k.includes('منشاوي')) return SHEIKH_IMAGE_MAP.minshawi;
  if (k.includes('حصر') || k.includes('حسري')) return SHEIKH_IMAGE_MAP.husary;
  if (k.includes('غامدي')) return SHEIKH_IMAGE_MAP.ghamdi;
  if (k.includes('دوسري')) return SHEIKH_IMAGE_MAP.dosari;
  if (k.includes('نعينع')) return SHEIKH_IMAGE_MAP.naina;
  if (k.includes('جليل')) return SHEIKH_IMAGE_MAP.jalil;
  if (k.includes('قطامي')) return SHEIKH_IMAGE_MAP.qatami;
  if (k.includes('ملا') || k.includes('علي أحمد') || k.includes('الحرم المكي') || k.includes('مكة')) return SHEIKH_IMAGE_MAP.mulla;
  if (k.includes('الشعراوي')) return SHEIKH_IMAGE_MAP.shaarawy;
  if (k.includes('العوضي')) return SHEIKH_IMAGE_MAP.alawadi;
  if (k.includes('السويدان')) return SHEIKH_IMAGE_MAP.suwaidan;
  if (k.includes('نقشبندي') || k.includes('النقشبندي')) return SHEIKH_IMAGE_MAP.naqshabandi;
  if (k.includes('شريم')) return SHEIKH_IMAGE_MAP.shuraim;
  if (k.includes('حذيفي')) return SHEIKH_IMAGE_MAP.hudhaify;
  if (k.includes('مصطفى إسماعيل') || k.includes('مصطفى اسماعيل')) return SHEIKH_IMAGE_MAP.mustafa_ismail;
  if (k.includes('طبلاوي')) return SHEIKH_IMAGE_MAP.tablawi;
  if (k.includes('بنا')) return SHEIKH_IMAGE_MAP.banna;
  if (k.includes('شاطري')) return SHEIKH_IMAGE_MAP.shatri;
  if (k.includes('عجمي')) return SHEIKH_IMAGE_MAP.ajamy;
  if (k.includes('أيوب') || k.includes('ايوب')) return SHEIKH_IMAGE_MAP.ayyub;
  if (k.includes('جبريل')) return SHEIKH_IMAGE_MAP.jibreel;
  if (k.includes('رفاعي')) return SHEIKH_IMAGE_MAP.rifai;
  if (k.includes('جهني')) return SHEIKH_IMAGE_MAP.juhany;
  if (k.includes('بدير')) return SHEIKH_IMAGE_MAP.budair;
  if (k.includes('قاسم')) return SHEIKH_IMAGE_MAP.qasim;
  if (k.includes('لحيدان')) return SHEIKH_IMAGE_MAP.luhaidan;
  if (k.includes('إدريس') || k.includes('ادريس') || k.includes('أبكر')) return SHEIKH_IMAGE_MAP.idrees;
  if (k.includes('عباد')) return SHEIKH_IMAGE_MAP.abbad;
  if (k.includes('بوخاطر')) return SHEIKH_IMAGE_MAP.bukhatir;
  if (k.includes('كلباني')) return SHEIKH_IMAGE_MAP.kalbani;
  if (k.includes('بصفر')) return SHEIKH_IMAGE_MAP.basfar;
  if (k.includes('مطرود')) return SHEIKH_IMAGE_MAP.matroud;
  if (k.includes('علي جابر')) return SHEIKH_IMAGE_MAP.alijaber;
  if (k.includes('قحطاني')) return SHEIKH_IMAGE_MAP.qahtani;
  if (k.includes('الثبيتي')) return SHEIKH_IMAGE_MAP.thubayti;
  if (k.includes('العفاسي')) return SHEIKH_IMAGE_MAP.alafasy;
  return null;
}

export const SheikhAvatar: React.FC<SheikhAvatarProps> = ({
  nameOrId,
  className = '',
  size = 'md',
}) => {
  const [hasError, setHasError] = React.useState(false);
  React.useEffect(() => {
    setHasError(false);
  }, [nameOrId]);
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

  if (!src || hasError) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-full border border-[#C9A227] bg-[#1C1604] font-extrabold text-[#FCE38A] shadow-sm ${sizeClasses} ${className}`}
      >
        <span>{initials || 'ص'}</span>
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
