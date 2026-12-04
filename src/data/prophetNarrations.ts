export type StorySheikhId = 'alawadi' | 'suwaidan' | 'shaarawy' | 'amrkhaled';

export interface StorySheikhInfo {
  id: StorySheikhId;
  nameAr: string;
  shortNameAr: string;
  seriesTitleAr: string;
}

export interface ProphetNarrationEpisode {
  titleAr: string;
  url: string;
}

export const PROPHET_STORY_SHEIKHS: StorySheikhInfo[] = [
  {
    id: 'alawadi',
    nameAr: 'الشيخ نبيل العوضي',
    shortNameAr: 'نبيل العوضي',
    seriesTitleAr: 'سلسلة قصص الأنبياء والسيرة النبوية',
  },
  {
    id: 'suwaidan',
    nameAr: 'د. طارق السويدان',
    shortNameAr: 'طارق السويدان',
    seriesTitleAr: 'سلسلة قصص الأنبياء والسيرة النبوية',
  },
  {
    id: 'shaarawy',
    nameAr: 'الشيخ محمد متولي الشعراوي',
    shortNameAr: 'الشعراوي',
    seriesTitleAr: 'قصص الأنبياء والسيرة النبوية بالصوت',
  },
  {
    id: 'amrkhaled',
    nameAr: 'د. عمرو خالد',
    shortNameAr: 'عمرو خالد',
    seriesTitleAr: 'سلسلة قصص الأنبياء والقرآن',
  },
];

function archiveUrl(item: string, filePath: string): string {
  const encoded = filePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://archive.org/download/${encodeURIComponent(item)}/${encoded}`;
}

const SHAARAWY_FOLDER =
  'صوتيات للشيخ محمد متولى الشعراوى رحمه الله  قصص الانبياء/قصص الأنبياء الشعراوي';
const SHAARAWY_SEERAH_PREFIX =
  'Mohamed Metwally Al Shaarawy - السيرة النبوية - الشيخ محمد متولي الشعراوي';

export const PROPHET_NARRATIONS: Record<
  string,
  Partial<Record<StorySheikhId, ProphetNarrationEpisode[]>>
> = {
  'pr-1': {
    alawadi: [
      {
        titleAr: 'بداية الخلق وخلق آدم عليه السلام',
        url: archiveUrl(
          '2024_20250102',
          '002 قصة بداية الخلق وكيف خلق الله العالم وخلق آدم عليه السلام.mp3',
        ),
      },
      {
        titleAr: 'سجود الملائكة وعصيان إبليس',
        url: archiveUrl(
          '2024_20250102',
          '003 قصة سجود الملائكة لآدم عليه السلام و عصيان إبليس لأمر الله.mp3',
        ),
      },
      {
        titleAr: 'الشجرة التي نُهي عنها آدم والهبوط',
        url: archiveUrl(
          '2024_20250102',
          '004 قصة الشجرة التي نُهى عنها آدم عليه السلام.mp3',
        ),
      },
      {
        titleAr: 'قابيل وهابيل وأول جريمة في التاريخ',
        url: archiveUrl(
          '2024_20250102',
          '005 قصة هابيل و قابيل و أول جريمة قتل في التاريخ.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'بدء الخليقة',
        url: archiveUrl('09_20251028', '01 - بدء الخليقة.mp3'),
      },
      {
        titleAr: 'قصة آدم عليه السلام',
        url: archiveUrl('09_20251028', '02 - آدم عليه السلام.mp3'),
      },
      {
        titleAr: 'قصة قابيل وهابيل',
        url: archiveUrl('09_20251028', '03 - قابيل وهابيل.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة آدم عليه السلام — الجزء الأول',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/adam_1.mp3`),
      },
      {
        titleAr: 'قصة آدم عليه السلام — الجزء الثاني',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/adam_2.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'خلق آدم عليه السلام',
        url: archiveUrl('y-2mate.com-36', 'y2mate.com - المحاضرة 3 خلق آدم عمرو خالد.mp3'),
      },
      {
        titleAr: 'قصة آدم في القرآن الكريم',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 4 قصة آدم في القرآن عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'قصة آدم وحواء في الجنة',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 5 قصة آدم وحواء عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'نزول آدم إلى الأرض',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 6 نزول آدم إلي الأرض عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'قصة قابيل وهابيل',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 7 قصة قابيل وهابيل عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-2': {
    alawadi: [
      {
        titleAr: 'واذكر في الكتاب إدريس عليه السلام',
        url: archiveUrl('2024_20250102', '054 واذكر في الكتاب إدريس.mp3'),
      },
    ],
    suwaidan: [
      {
        titleAr: 'نوح وإدريس عليهما السلام',
        url: archiveUrl('09_20251028', '04 - نوح وإدريس عليهم السلام.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله إدريس عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/edress.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'إدريس ونوح عليهما السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 8 إدريس ونوح عليهما السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-3': {
    alawadi: [
      {
        titleAr: 'قصة أول رسول يبعثه الله لأهل الأرض',
        url: archiveUrl(
          '2024_20250102',
          '006 قصة أول رسول يبعثه الله لأهل الأرض.mp3',
        ),
      },
      {
        titleAr: 'قصة نوح عليه السلام وصناعة الفلك',
        url: archiveUrl(
          '2024_20250102',
          '007 قصة نوح عليه السلام و صناعة الفلك.mp3',
        ),
      },
      {
        titleAr: 'قصة نوح عليه السلام والطوفان العظيم',
        url: archiveUrl(
          '2024_20250102',
          '008 قصة نوح عليه السلام و الطوفان العظيم.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة نوح وإدريس عليهما السلام',
        url: archiveUrl('09_20251028', '04 - نوح وإدريس عليهم السلام.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نوح عليه السلام — الجزء الأول',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/noha_1.mp3`),
      },
      {
        titleAr: 'قصة نوح عليه السلام — الجزء الثاني',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/noha_2.mp3`),
      },
      {
        titleAr: 'قصة نوح عليه السلام — الجزء الثالث',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/noha_3.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'إدريس ونوح عليهما السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 8 إدريس ونوح عليهما السلام عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'طوفان نوح عليه السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 9 طوفان نوح عليه السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-4': {
    alawadi: [
      {
        titleAr: 'هود عليه السلام يتحدى قوم عاد الجبابرة',
        url: archiveUrl(
          '2024_20250102',
          '009 هود عليه السلام يتحدى قومه قوم عاد الجبابرة.mp3',
        ),
      },
      {
        titleAr: 'الريح العقيم وهلاك قوم عاد',
        url: archiveUrl(
          '2024_20250102',
          '010 الريح العقيم و كيف أهلك الله قوم عاد بعد تجبرهم.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة هود وصالح عليهما السلام',
        url: archiveUrl('09_20251028', '05 - هود وصالح.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة هود عليه السلام — الجزء الأول',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/hud_1.mp3`),
      },
      {
        titleAr: 'قصة هود عليه السلام — الجزء الثاني',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/hud_2.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة هود عليه السلام وقوم عاد',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 10 هود عليه السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-5': {
    alawadi: [
      {
        titleAr: 'صالح عليه السلام واستكبار قوم ثمود',
        url: archiveUrl(
          '2024_20250102',
          '011 قصة نبي الله صالح عليه السلام و استكبار قوم ثمود.mp3',
        ),
      },
      {
        titleAr: 'ناقة الله وكيف أهلك الله ثمود',
        url: archiveUrl(
          '2024_20250102',
          '012 قصة ناقة الله و كيف أهلك الله قوم ثمود.mp3',
        ),
      },
      {
        titleAr: 'قصة التسعة رهط المفسدين',
        url: archiveUrl(
          '2024_20250102',
          '013 قصة التسعة رهط المفسدين مع نبي الله صالح عليه السلام.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'هود وصالح عليهما السلام',
        url: archiveUrl('09_20251028', '05 - هود وصالح.mp3'),
      },
      {
        titleAr: 'صالح وإبراهيم عليهما السلام',
        url: archiveUrl('09_20251028', '06 - صالح وإبراهيم.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله صالح عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/salah.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة صالح عليه السلام والناقة',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 11 صالح عليه السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-6': {
    alawadi: [
      {
        titleAr: 'بداية قصة خليل الله إبراهيم عليه السلام',
        url: archiveUrl(
          '2024_20250102',
          '014 قصة خليل الله إبراهيم عليه السلام.mp3',
        ),
      },
      {
        titleAr: 'إبراهيم عليه السلام وتحطيم الأصنام',
        url: archiveUrl(
          '2024_20250102',
          '015 قصة إبراهيم عليه السلام و تحطيم الأصنام.mp3',
        ),
      },
      {
        titleAr: 'مناظرة إبراهيم مع النمرود',
        url: archiveUrl(
          '2024_20250102',
          '016 قصة إبراهيم عليه السلام مع النمرود أعتى ملوك الأرض.mp3',
        ),
      },
      {
        titleAr: 'معجزة النار البرد والسلام',
        url: archiveUrl(
          '2024_20250102',
          '017 نار لا تحرق معجزة نبي الله إبراهيم عليه السلام و خروجه من النار سالماً.mp3',
        ),
      },
      {
        titleAr: 'معجزة الأربعة من الطير',
        url: archiveUrl(
          '2024_20250102',
          '022 أربعة من الطير .. ماذا طلب إبراهيم الخليل عليه السلام من ربه ؟.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'بداية دعوة إبراهيم عليه السلام',
        url: archiveUrl('09_20251028', '06 - صالح وإبراهيم.mp3'),
      },
      {
        titleAr: 'إبراهيم وإسماعيل عليهما السلام',
        url: archiveUrl('09_20251028', '07 - إبراهيم وإسماعيل.mp3'),
      },
      {
        titleAr: 'بناء الكعبة وقصة لوط',
        url: archiveUrl('09_20251028', '08 - بناء الكعبة ولوط.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة إبراهيم عليه السلام — الجزء 1',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ebraheem_1.mp3`),
      },
      {
        titleAr: 'قصة إبراهيم عليه السلام — الجزء 2',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ebraheem_2.mp3`),
      },
      {
        titleAr: 'قصة إبراهيم عليه السلام — الجزء 3',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ebraheem_3.mp3`),
      },
      {
        titleAr: 'قصة إبراهيم عليه السلام — الجزء 4',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ebraheem_4.mp3`),
      },
      {
        titleAr: 'قصة إبراهيم عليه السلام — الجزء 5',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ebraheem_5.mp3`),
      },
      {
        titleAr: 'قصة إبراهيم عليه السلام — الجزء 6',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ebraheem_6.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'نشأة إبراهيم عليه السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 13 نشأة إبراهيم عليه السلام عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'سيدنا إبراهيم والنار',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 14 سيدنا إبراهيم والنار عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-7': {
    alawadi: [
      {
        titleAr: 'قصة نبي الله لوط وأهل سدوم',
        url: archiveUrl(
          '2024_20250102',
          '020 قصة فاحشة سدوم و النهاية المفزعة لهم.mp3',
        ),
      },
      {
        titleAr: 'تكملة قصة لوط عليه السلام',
        url: archiveUrl(
          'Nabil_Al_Awadi_Stories_Of_The_Prophets',
          '05 - قصة لوط و شعيب و إسماعيل و إسحاق (عليهما الصلاة و السلام).mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'بناء الكعبة وقصة لوط عليه السلام',
        url: archiveUrl('09_20251028', '08 - بناء الكعبة ولوط.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله لوط عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/lout.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة لوط عليه السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 12 لوط عليه السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-8': {
    alawadi: [
      {
        titleAr: 'ترك هاجر وإسماعيل في مكة وتفجر زمزم',
        url: archiveUrl(
          '2024_20250102',
          '018 سيدنا إبراهيم يترك السيدة هاجر وإسماعيل عليهم السلام فى الصحراء بأمر من الله.mp3',
        ),
      },
      {
        titleAr: 'قصة الذبيح إسماعيل عليه السلام',
        url: archiveUrl(
          '2024_20250102',
          '019 قصة الذبيح إسماعيل عليه السلام.mp3',
        ),
      },
      {
        titleAr: 'بناء إبراهيم وإسماعيل البيت الحرام',
        url: archiveUrl(
          '2024_20250102',
          '021 قصة بناء إبراهيم و إسماعيل عليهما السلام البيت الحرام.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'إبراهيم وإسماعيل عليهما السلام',
        url: archiveUrl('09_20251028', '07 - إبراهيم وإسماعيل.mp3'),
      },
      {
        titleAr: 'بناء الكعبة المشرفة',
        url: archiveUrl('09_20251028', '08 - بناء الكعبة ولوط.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله إسماعيل عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ismaeel.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'إسماعيل وبئر زمزم',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 15 إسماعيل وبئر زمزم عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'قصة الذبح العظيم',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 16 قصة الذبح عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'بناء الكعبة — الجزء الأول',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 17 بناء الكعبه 1 عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'بناء الكعبة — الجزء الثاني',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 18 بناء الكعبه 2 عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-9': {
    alawadi: [
      {
        titleAr: 'قصة نبي الله إسحاق وإخوته عليهم السلام',
        url: archiveUrl(
          'Nabil_Al_Awadi_Stories_Of_The_Prophets',
          '05 - قصة لوط و شعيب و إسماعيل و إسحاق (عليهما الصلاة و السلام).mp3',
        ),
      },
      {
        titleAr: 'بشارة الخليل بإسحاق ويعقوب',
        url: archiveUrl(
          '2024_20250102',
          '014 قصة خليل الله إبراهيم عليه السلام.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'نسل إبراهيم وإسحاق ويعقوب عليهم السلام',
        url: archiveUrl('09_20251028', '07 - إبراهيم وإسماعيل.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'بيت الخليل وإسحاق عليهم السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ebraheem_6.mp3`),
      },
    ],
  },

  'pr-10': {
    alawadi: [
      {
        titleAr: 'بيت يعقوب عليه السلام ورؤيا يوسف',
        url: archiveUrl(
          '2024_20250102',
          '023 قصة رؤيا يوسف عليه السلام و حسد إخوته.mp3',
        ),
      },
      {
        titleAr: 'صبر يعقوب عليه السلام وفراقه الطويل',
        url: archiveUrl(
          '2024_20250102',
          '028 لقاء نبي الله يوسف الصديق بأخيه بعد فراق طويل.mp3',
        ),
      },
      {
        titleAr: 'اجتماع يعقوب بأهله وارتداد بصره',
        url: archiveUrl(
          '2024_20250102',
          '029 رؤيا يوسف الصديق عليه السلام تتحقق.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'نبي الله يعقوب وأبناؤه الأسباط',
        url: archiveUrl('09_20251028', '09 - يوسف.mp3'),
      },
      {
        titleAr: 'لقاء يعقوب عليه السلام في مصر',
        url: archiveUrl('09_20251028', '10 - يوسف.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'صبر يعقوب وبشارة يوسف عليهما السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yusf_1.mp3`),
      },
      {
        titleAr: 'لقاء يعقوب في مصر وتحقق الرؤيا',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yusf_5.mp3`),
      },
    ],
  },

  'pr-11': {
    alawadi: [
      {
        titleAr: 'رؤيا يوسف وحسد إخوته',
        url: archiveUrl(
          '2024_20250102',
          '023 قصة رؤيا يوسف عليه السلام و حسد إخوته.mp3',
        ),
      },
      {
        titleAr: 'قصة البئر وأكذوبة الذئب',
        url: archiveUrl(
          '2024_20250102',
          '024 قصة يوسف عليه السلام و أكذوبة الذئب.mp3',
        ),
      },
      {
        titleAr: 'الفتنة داخل قصر عزيز مصر',
        url: archiveUrl(
          '2024_20250102',
          '025 يوسف الصديق عليه السلام و فتنة داخل قصر عزيز مصر.mp3',
        ),
      },
      {
        titleAr: 'الدعوة داخل السجن',
        url: archiveUrl(
          '2024_20250102',
          '026 قصة يوسف عليه السلام و ماذا حدث داخل السجن.mp3',
        ),
      },
      {
        titleAr: 'يوسف الصديق عزيزًا لمصر',
        url: archiveUrl(
          '2024_20250102',
          '027 يوسف الصديق عليه السلام عزيزًا لمصر.mp3',
        ),
      },
      {
        titleAr: 'لقاء يوسف بأخيه بعد فراق طويل',
        url: archiveUrl(
          '2024_20250102',
          '028 لقاء نبي الله يوسف الصديق بأخيه بعد فراق طويل.mp3',
        ),
      },
      {
        titleAr: 'تحقق رؤيا يوسف واجتماع الشمل',
        url: archiveUrl(
          '2024_20250102',
          '029 رؤيا يوسف الصديق عليه السلام تتحقق.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة يوسف عليه السلام — الجزء الأول',
        url: archiveUrl('09_20251028', '09 - يوسف.mp3'),
      },
      {
        titleAr: 'قصة يوسف عليه السلام — الجزء الثاني',
        url: archiveUrl('09_20251028', '10 - يوسف.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة يوسف عليه السلام — الجزء 1',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yusf_1.mp3`),
      },
      {
        titleAr: 'قصة يوسف عليه السلام — الجزء 2',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yusf_2.mp3`),
      },
      {
        titleAr: 'قصة يوسف عليه السلام — الجزء 3',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yusf_3.mp3`),
      },
      {
        titleAr: 'قصة يوسف عليه السلام — الجزء 4',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yusf_4.mp3`),
      },
      {
        titleAr: 'قصة يوسف عليه السلام — الجزء 5',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yusf_5.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 1',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 19 يوسف عليه السلام 1 عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 2',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 20 يوسف عليه السلام 2 عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 3 (أ)',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 21 يوسف عليه السلام 3 أ عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 3 (ب)',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 22 يوسف عليه السلام 3 ب عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 4 (أ)',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 23 يوسف عليه السلام 4 أ عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 4 (ب)',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 24 يوسف عليه السلام 4 ب عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 5',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 25 يوسف عليه السلام 5 أ عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 6',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 27 يوسف عليه السلام 6 أ عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 7',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 29 يوسف عليه السلام 7 أ عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'يوسف عليه السلام — المحاضرة 8 (الختام)',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 32 يوسف عليه السلام 8 ب عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-12': {
    alawadi: [
      {
        titleAr: 'قصة نبي الله أيوب عليه السلام والصبر العظيم',
        url: archiveUrl('2024_20250102', '031 قصة أيوب عليه السلام.mp3'),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة أيوب ويونس وذي الكفل عليهم السلام',
        url: archiveUrl('09_20251028', '11 - أيوب و يونس وذو الكفل.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله أيوب عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/ayuob.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة أيوب عليه السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 35 أيوب عليه السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-13': {
    alawadi: [
      {
        titleAr: 'قصة شعيب عليه السلام خطيب الأنبياء',
        url: archiveUrl('2024_20250102', '030 قصة شعيب عليه السلام.mp3'),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة أصحاب الرس وشعيب عليه السلام',
        url: archiveUrl('09_20251028', '12 - أصحاب الرس وشعيب.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله شعيب عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/shooeib.mp3`),
      },
    ],
  },

  'pr-14': {
    alawadi: [
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج1',
        url: archiveUrl('2024_20250102', '033 قصة كليم الله موسى عليه السلام ج1.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج2',
        url: archiveUrl('2024_20250102', '034 قصة كليم الله موسى عليه السلام ج2.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج3',
        url: archiveUrl('2024_20250102', '035 قصة كليم الله موسى عليه السلام ج3.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج4',
        url: archiveUrl('2024_20250102', '036 قصة كليم الله موسى عليه السلام ج4.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج5',
        url: archiveUrl('2024_20250102', '037 قصة كليم الله موسى عليه السلام ج5.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج6',
        url: archiveUrl('2024_20250102', '038 قصة كليم الله موسى عليه السلام ج6.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج7',
        url: archiveUrl('2024_20250102', '039 قصة كليم الله موسى عليه السلام ج7.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج8',
        url: archiveUrl('2024_20250102', '040 قصة كليم الله موسى عليه السلام ج8.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج9',
        url: archiveUrl('2024_20250102', '041 قصة كليم الله موسى عليه السلام ج9.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج10',
        url: archiveUrl('2024_20250102', '042 قصة كليم الله موسى عليه السلام ج10.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج11',
        url: archiveUrl('2024_20250102', '043 قصة كليم الله موسى عليه السلام ج11.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج12',
        url: archiveUrl('2024_20250102', '044 قصة كليم الله موسى عليه السلام ج12.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج13',
        url: archiveUrl('2024_20250102', '045 قصة كليم الله موسى عليه السلام ج13.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج14',
        url: archiveUrl('2024_20250102', '046 قصة كليم الله موسى عليه السلام ج14.mp3'),
      },
      {
        titleAr: 'قصة كليم الله موسى عليه السلام — ج15',
        url: archiveUrl('2024_20250102', '047 قصة كليم الله موسى عليه السلام ج15.mp3'),
      },
      {
        titleAr: 'بنو إسرائيل والأرض المقدسة والتيه',
        url: archiveUrl(
          '2024_20250102',
          '048 فتح بيت المقدس ولماذا رفض بني إسرائيل دخول فلسطين بعد أمر سيدنا موسى عليه السلام.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'موسى مع فرعون — الجزء 1',
        url: archiveUrl('09_20251028', '13 - موسى مع فرعون.mp3'),
      },
      {
        titleAr: 'موسى مع فرعون — الجزء 2',
        url: archiveUrl('09_20251028', '14 - موسى مع فرعون.mp3'),
      },
      {
        titleAr: 'موسى مع قومه — الجزء 1',
        url: archiveUrl('09_20251028', '15 - موسى مع قومة.mp3'),
      },
      {
        titleAr: 'موسى مع قومه — الجزء 2',
        url: archiveUrl('09_20251028', '16 - موسى مع قومة.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'موسى وهارون عليهما السلام — الجزء 1',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_1.mp3`),
      },
      {
        titleAr: 'موسى وهارون عليهما السلام — الجزء 2',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_2.mp3`),
      },
      {
        titleAr: 'موسى وهارون عليهما السلام — الجزء 3',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_3.mp3`),
      },
      {
        titleAr: 'موسى وهارون عليهما السلام — الجزء 4',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_4.mp3`),
      },
      {
        titleAr: 'موسى وهارون عليهما السلام — الجزء 5',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_5.mp3`),
      },
      {
        titleAr: 'موسى وهارون عليهما السلام — الجزء 6',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_6.mp3`),
      },
      {
        titleAr: 'موسى وهارون عليهما السلام — الجزء 7',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_7.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'سيدنا موسى والخضر عليهما السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 36 سيدنا موسى والخضر عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-15': {
    alawadi: [
      {
        titleAr: 'بعثة هارون وزيرًا لموسى ومواجهة فرعون',
        url: archiveUrl('2024_20250102', '036 قصة كليم الله موسى عليه السلام ج4.mp3'),
      },
      {
        titleAr: 'هارون عليه السلام وفتنة السامري والعجل',
        url: archiveUrl('2024_20250102', '041 قصة كليم الله موسى عليه السلام ج9.mp3'),
      },
    ],
    suwaidan: [
      {
        titleAr: 'موسى وهارون مع فرعون',
        url: archiveUrl('09_20251028', '14 - موسى مع فرعون.mp3'),
      },
      {
        titleAr: 'موسى وهارون في فتنة العجل',
        url: archiveUrl('09_20251028', '15 - موسى مع قومة.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة موسى وهارون — الجزء 3',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_3.mp3`),
      },
      {
        titleAr: 'قصة موسى وهارون — الجزء 5 (موقف هارون من العجل)',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/mosaa_haroon_5.mp3`),
      },
    ],
  },

  'pr-16': {
    alawadi: [
      {
        titleAr: 'قصة إلياس واليسع وذي الكفل عليهم السلام',
        url: archiveUrl(
          '2024_20250102',
          '049 قصة أنبياء الله إلياس و اليسع و ذو الكفل عليهم السلام.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة أيوب ويونس وذي الكفل عليهم السلام',
        url: archiveUrl('09_20251028', '11 - أيوب و يونس وذو الكفل.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله ذي الكفل عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/zoelkfl.mp3`),
      },
    ],
  },

  'pr-17': {
    alawadi: [
      {
        titleAr: 'قصة داود مع جالوت وسر التابوت',
        url: archiveUrl(
          '2024_20250102',
          '050 قصة نبي الله داود مع جالوت و سر تابوت بني إسرائيل.mp3',
        ),
      },
      {
        titleAr: 'وورث سليمان داود عليهما السلام',
        url: archiveUrl('2024_20250102', '051 وورث سليمان داود.mp3'),
      },
    ],
    suwaidan: [
      {
        titleAr: 'إلياس واليسع وداود عليهم السلام',
        url: archiveUrl('09_20251028', '17 - الياس واليسع وداود.mp3'),
      },
      {
        titleAr: 'داود وسليمان عليهما السلام',
        url: archiveUrl('09_20251028', '18 - داود وسليمان.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله داود عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/dawood.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة داود عليه السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 33 داوود عليه السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-18': {
    alawadi: [
      {
        titleAr: 'وورث سليمان داود عليهما السلام',
        url: archiveUrl('2024_20250102', '051 وورث سليمان داود.mp3'),
      },
      {
        titleAr: 'مملكة سليمان عليه السلام — الجزء الأول',
        url: archiveUrl(
          '2024_20250102',
          '052 قصة مملكة سليمان عليه السلام _ الجزء الأول.mp3',
        ),
      },
      {
        titleAr: 'مملكة سليمان عليه السلام — الجزء الثاني',
        url: archiveUrl(
          '2024_20250102',
          '053 قصة مملكة سليمان عليه السلام _ الجزء الثاني.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'داود وسليمان عليهما السلام',
        url: archiveUrl('09_20251028', '18 - داود وسليمان.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة سليمان عليه السلام — الجزء 1',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/soliman_1.mp3`),
      },
      {
        titleAr: 'قصة سليمان عليه السلام — الجزء 2',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/soliman_2.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة سليمان عليه السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 34 سليمان عليه السلام عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-19': {
    alawadi: [
      {
        titleAr: 'قصة أنبياء الله إلياس واليسع وذي الكفل',
        url: archiveUrl(
          '2024_20250102',
          '049 قصة أنبياء الله إلياس و اليسع و ذو الكفل عليهم السلام.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة إلياس واليسع وداود عليهم السلام',
        url: archiveUrl('09_20251028', '17 - الياس واليسع وداود.mp3'),
      },
    ],
  },

  'pr-20': {
    alawadi: [
      {
        titleAr: 'قصة أنبياء الله إلياس واليسع وذي الكفل',
        url: archiveUrl(
          '2024_20250102',
          '049 قصة أنبياء الله إلياس و اليسع و ذو الكفل عليهم السلام.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة إلياس واليسع وداود عليهم السلام',
        url: archiveUrl('09_20251028', '17 - الياس واليسع وداود.mp3'),
      },
    ],
  },

  'pr-21': {
    alawadi: [
      {
        titleAr: 'قصة يونس عليه السلام وماذا حدث في بطن الحوت',
        url: archiveUrl(
          '2024_20250102',
          '032 قصة يونس عليه السلام و ماذا حدث في بطن الحوت.mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة أيوب ويونس وذي الكفل عليهم السلام',
        url: archiveUrl('09_20251028', '11 - أيوب و يونس وذو الكفل.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة نبي الله يونس عليه السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/yuns.mp3`),
      },
    ],
  },

  'pr-22': {
    alawadi: [
      {
        titleAr: 'قصة زكريا ويحيى عليهما السلام',
        url: archiveUrl(
          'Nabil_Al_Awadi_Stories_Of_The_Prophets',
          '09 - قصة يوشع و داوود و سليمان و زكريا و يحي (عليهما الصلاة و السلام).mp3',
        ),
      },
      {
        titleAr: 'حقبة آل عمران وكفالة مريم عليها السلام',
        url: archiveUrl('2024_20250102', '056 حقبة آل عمران.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة زكريا ويحيى عليهما السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/zak_yahea.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة آل عمران وزكريا ومريم عليهم السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 38 قصة آل عمران عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-23': {
    alawadi: [
      {
        titleAr: 'قصة زكريا ويحيى عليهما السلام',
        url: archiveUrl(
          'Nabil_Al_Awadi_Stories_Of_The_Prophets',
          '09 - قصة يوشع و داوود و سليمان و زكريا و يحي (عليهما الصلاة و السلام).mp3',
        ),
      },
      {
        titleAr: 'حقبة آل عمران وميلاد يحيى عليه السلام',
        url: archiveUrl('2024_20250102', '056 حقبة آل عمران.mp3'),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة عزير ويحيى عليهما السلام',
        url: archiveUrl('09_20251028', '19 - عزير ويحيى.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة زكريا ويحيى عليهما السلام',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/zak_yahea.mp3`),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'قصة آل عمران وبشارة يحيى عليه السلام',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 38 قصة آل عمران عمرو خالد.mp3',
        ),
      },
    ],
  },

  'pr-24': {
    alawadi: [
      {
        titleAr: 'حقبة آل عمران ومريم عليها السلام',
        url: archiveUrl('2024_20250102', '056 حقبة آل عمران.mp3'),
      },
      {
        titleAr: 'ميلاد المسيح عيسى ابن مريم عليه السلام',
        url: archiveUrl('2024_20250102', '057 ميلاد المسيح.mp3'),
      },
      {
        titleAr: 'الحواريون والمائدة ورفع عيسى عليه السلام',
        url: archiveUrl('2024_20250102', '058 المائدة.mp3'),
      },
      {
        titleAr: 'سيرة عيسى عليه السلام الكاملة',
        url: archiveUrl(
          'Nabil_Al_Awadi_Stories_Of_The_Prophets',
          '10 - قصة عيسي (عليه الصلاة و السلام).mp3',
        ),
      },
    ],
    suwaidan: [
      {
        titleAr: 'قصة عيسى عليه السلام',
        url: archiveUrl('09_20251028', '20 - عيسى.mp3'),
      },
    ],
    shaarawy: [
      {
        titleAr: 'قصة عيسى عليه السلام — الجزء 1',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/isaa_1.mp3`),
      },
      {
        titleAr: 'قصة عيسى عليه السلام — الجزء 2',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/isaa_2.mp3`),
      },
      {
        titleAr: 'قصة عيسى عليه السلام — الجزء 3',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/isaa_3.mp3`),
      },
      {
        titleAr: 'قصة عيسى عليه السلام — الجزء 4',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/isaa_4.mp3`),
      },
      {
        titleAr: 'قصة عيسى عليه السلام — الجزء 5',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/isaa_5.mp3`),
      },
      {
        titleAr: 'قصة عيسى عليه السلام — الجزء 6',
        url: archiveUrl('www.arabp2p.com_202506', `${SHAARAWY_FOLDER}/isaa_6.mp3`),
      },
    ],
  },

  'pr-25': {
    alawadi: Array.from({length: 30}, (_, i) => {
      const num = String(i + 1).padStart(2, '0');
      return {
        titleAr: `السيرة النبوية الشريفة — الحلقة ${i + 1}`,
        url: archiveUrl('seera_nabawiya_al3awadi', `seera${num}.mp3`),
      };
    }),
    suwaidan: Array.from({length: 22}, (_, i) => {
      const num = String(i + 1).padStart(2, '0');
      return {
        titleAr: `السيرة النبوية — الحلقة ${i + 1}`,
        url: archiveUrl(
          'al-seerah-nabawiyyah-tareq-suwaidan',
          `${num} - السيرة النبوية.mp3`,
        ),
      };
    }),
    shaarawy: [
      {
        titleAr: 'الرسول ﷺ قبل البعثة',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD16/010 - محمد صلي الله عليه و سلم - الرسول قبل البعثة.mp3`,
        ),
      },
      {
        titleAr: 'تلقي الرسول ﷺ للوحي',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD4/014 - القران - تلقى الرسول للوحي.mp3`,
        ),
      },
      {
        titleAr: 'الإسراء والمعراج وعام الحزن والطائف',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD4/010 - الاسراء و المعراج - عام الحزن وحادث الطائف.mp3`,
        ),
      },
      {
        titleAr: 'الهجرة النبوية الشريفة — إن الله معنا',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD3/007 - الهجرة - إن الله معنا.mp3`,
        ),
      },
      {
        titleAr: 'غزوة بدر يوم الفرقان',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD13/007 - غزوة بدر - تسمية بدر بيوم الفرقان.mp3`,
        ),
      },
      {
        titleAr: 'تواضع رسول الله ﷺ عند فتح مكة',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD11/006 - فتح مكة - تواضع رسول الله عند الفتح.mp3`,
        ),
      },
      {
        titleAr: 'النبي ﷺ قبيل وفاته',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD20/007 - وفاة النبي - النبي قبيل وفاته.mp3`,
        ),
      },
      {
        titleAr: 'الإعلام بوفاة النبي ﷺ وموقف الصحابة',
        url: archiveUrl(
          'Prophetic_biography_by_Al_Shaarawy',
          `${SHAARAWY_SEERAH_PREFIX}/CD20/005 - وفاة النبي - الإعلام بوفاة النبي.mp3`,
        ),
      },
    ],
    amrkhaled: [
      {
        titleAr: 'السيرة النبوية — الجزء الأول',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 39 سيرة النبي ص 1 عمرو خالد.mp3',
        ),
      },
      {
        titleAr: 'السيرة النبوية — الجزء الثاني',
        url: archiveUrl(
          'y-2mate.com-36',
          'y2mate.com - المحاضرة 40 سيرة النبي ص 2 عمرو خالد.mp3',
        ),
      },
    ],
  },
};

export function getProphetNarrations(
  prophetId: string,
): Array<{sheikh: StorySheikhInfo; episodes: ProphetNarrationEpisode[]}> {
  const map = PROPHET_NARRATIONS[prophetId];
  if (!map) return [];
  const results: Array<{
    sheikh: StorySheikhInfo;
    episodes: ProphetNarrationEpisode[];
  }> = [];
  for (const sheikh of PROPHET_STORY_SHEIKHS) {
    const eps = map[sheikh.id];
    if (eps && eps.length > 0) {
      results.push({sheikh, episodes: eps});
    }
  }
  return results;
}
