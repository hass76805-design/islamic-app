import {AdhanVoice} from '../types';
import {getHijriParts} from '../utils/hijri';
import {
  EID_TAKBEERAT_VOICES_3,
  FRIDAY_KAHF_VOICES_3,
  OFFLINE_ADHAN_VOICES_10,
  PRE_ADHAN_VOICES_10,
  TAWASIH_NAQSHABANDI,
} from './reciters';

export interface CatalogAudioEntry {
  id: string;
  section:
    | 'adhan'
    | 'iftar_cannon'
    | 'eid_takbeerat'
    | 'friday_kahf'
    | 'fajr_tawasih'
    | 'qiyam'
    | 'pre_prayer';
  titleAr: string;
  reciterAr: string;
  subtitleAr: string;
  url: string;
  portraitUrl: string | null;
  verifiedOffline: boolean;
}

export const VERIFIED_ADHAN_PORTRAITS: Record<string, string | null> = {
  'muezzin-makkah': '/sheikhs/mulla.jpg',
  'muezzin-alafasy': '/sheikhs/alafasy.jpg',
  'muezzin-jalil': '/sheikhs/jalil.webp',
  'muezzin-naina': '/sheikhs/naina.jpg',
  'muezzin-egyptian': null,
  'adhan-madinah-haram': null,
  'adhan-abdulbasit': '/sheikhs/abdulbasit.jpg',
  'adhan-minshawi': '/sheikhs/minshawi.jpg',
  'adhan-husary': '/sheikhs/husary.jpg',
  'adhan-qatami': '/sheikhs/qatami.jpg',
};

export const ADHAN_CATALOG: CatalogAudioEntry[] = OFFLINE_ADHAN_VOICES_10.map(
  (v: AdhanVoice) => ({
    id: v.id,
    section: 'adhan',
    titleAr: v.nameAr,
    reciterAr: v.muezzinAr,
    subtitleAr: v.descAr || v.locationAr,
    url: v.url,
    portraitUrl: VERIFIED_ADHAN_PORTRAITS[v.id] ?? null,
    verifiedOffline: true,
  }),
);

export const IFTAR_CANNON_CATALOG = {
  id: 'iftar-cannon',
  titleAr: 'مدفع الإفطار الرمضاني',
  availableOffline: false,
  expectedAssetPath: '/audio/iftar_cannon.mp3',
  missingNoteAr:
    'ملف صوت مدفع الإفطار غير متوفر حالياً داخل حزمة الأوفلاين — يفعّل التنبيه تلقائياً في شهر رمضان المبارك فور إرفاق الملف الصوتي الحقيقي.',
  isRamadanNow(date: Date = new Date()): boolean {
    return getHijriParts(date).month === 9;
  },
};

export const EID_TAKBEERAT_CATALOG: CatalogAudioEntry[] =
  EID_TAKBEERAT_VOICES_3.map((item) => ({
    id: item.id,
    section: 'eid_takbeerat',
    titleAr: item.titleAr,
    reciterAr: item.reciterAr,
    subtitleAr: 'تكبيرات العيد — متاح أوفلاين ✓',
    url: item.url,
    portraitUrl: item.id === 'eid-makkah-1' ? '/sheikhs/mulla.jpg' : null,
    verifiedOffline: true,
  }));

const KAHF_PORTRAITS: Record<string, string | null> = {
  'kahf-alafasy': '/sheikhs/alafasy.jpg',
  'kahf-abdulbasit': '/sheikhs/abdulbasit.jpg',
  'kahf-muaiqly': '/sheikhs/muaiqly.png',
};

export const FRIDAY_KAHF_CATALOG: CatalogAudioEntry[] =
  FRIDAY_KAHF_VOICES_3.map((item) => ({
    id: item.id,
    section: 'friday_kahf',
    titleAr: item.titleAr,
    reciterAr: item.reciterAr,
    subtitleAr: 'تلاوة يوم الجمعة المبارك — متاح أوفلاين ✓',
    url: item.url,
    portraitUrl: KAHF_PORTRAITS[item.id] ?? null,
    verifiedOffline: true,
  }));

export const FAJR_TAWASIH_CATALOG: CatalogAudioEntry[] =
  TAWASIH_NAQSHABANDI.map((item) => ({
    id: item.id,
    section: 'fajr_tawasih',
    titleAr: item.titleAr,
    reciterAr: item.reciterAr,
    subtitleAr: 'ابتهالات الفجر للشيخ سيد النقشبندي — متاح أوفلاين ✓',
    url: item.url,
    portraitUrl: '/sheikhs/naqshabandi.jpg',
    verifiedOffline: true,
  }));

export const QIYAM_CATALOG: {
  entries: CatalogAudioEntry[];
  missingAudioNoteAr: string;
} = {
  entries: [
    {
      id: 'qiyam-qunut-hisn',
      section: 'qiyam',
      titleAr: 'دعاء القنوت والتهجد — حصن المسلم',
      reciterAr: 'حصن المسلم',
      subtitleAr: 'دعاء قيام الليل المأثور — متاح أوفلاين ✓',
      url: '/audio/qiyam-qunut-hisn.mp3',
      portraitUrl: null,
      verifiedOffline: true,
    },
  ],
  missingAudioNoteAr:
    'تم استبعاد روابط البث الخارجي وسورة المزمل من قسم قيام الليل؛ المتاح أوفلاين حالياً هو دعاء القنوت والتهجد فقط.',
};

const PRE_PRAYER_PORTRAITS: Record<string, string | null> = {
  'pre-sheikh-alafasy': '/sheikhs/alafasy.jpg',
  'pre-sheikh-dosari': '/sheikhs/dosari.jpg',
  'pre-sheikh-abdulbasit': '/sheikhs/abdulbasit.jpg',
  'pre-sheikh-minshawi': '/sheikhs/minshawi.jpg',
  'pre-sheikh-husary': '/sheikhs/husary.jpg',
  'pre-sheikh-qatami': '/sheikhs/qatami.jpg',
  'pre-sheikh-ghamdi': '/sheikhs/ghamdi.jpg',
  'pre-sheikh-illa-salati': '/sheikhs/alafasy.jpg',
  'pre-sheikh-hisn': null,
  'pre-sheikh-takbeer': '/sheikhs/mulla.jpg',
};

export const PRE_PRAYER_ALERTS_CATALOG: CatalogAudioEntry[] =
  PRE_ADHAN_VOICES_10.map((item) => ({
    id: item.id,
    section: 'pre_prayer',
    titleAr: item.nameAr,
    reciterAr: item.muezzinAr,
    subtitleAr: item.descAr || item.locationAr,
    url: item.url,
    portraitUrl: PRE_PRAYER_PORTRAITS[item.id] ?? null,
    verifiedOffline: true,
  }));
