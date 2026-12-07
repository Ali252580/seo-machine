/** Editorial structures are separate from the CMS storage type. */
export const writingProfiles = {
  guide: {
    label: "آموزش گام‌به‌گام",
    kind: "post",
    prompt:
      "پیش‌نیاز و نتیجهٔ مورد انتظار را مشخص کن؛ مراحل را به ترتیب با معیار موفقیت هر مرحله بنویس. خطاهای رایج و راه‌حلشان را بیاور. اقدامات خطرناک را به متخصص ارجاع بده.",
  },
  comparison: {
    label: "مقایسه و راهنمای انتخاب",
    kind: "post",
    prompt:
      "گزینه‌ها را با معیارهای یکسان و مرتبط با نیاز مخاطب مقایسه کن. مزایا، محدودیت و مناسب‌بودن برای هر سناریو را توضیح بده. بدون دادهٔ آزمایش، ادعای تست عملی یا برندهٔ قطعی نکن؛ نبود اطلاعات را صریح بگو.",
  },
  troubleshooting: {
    label: "عیب‌یابی و حل مسئله",
    kind: "post",
    prompt:
      "از نشانه‌های قابل مشاهده شروع کن؛ علت‌های محتمل را از تشخیص قطعی جدا کن. بررسی‌های کم‌خطر، نتیجهٔ هر بررسی و قدم بعد را بنویس. زمان توقف و مراجعه به متخصص را روشن کن؛ تشخیص از راه دور را قطعی نشان نده.",
  },
  reference: {
    label: "مقالهٔ مرجع تخصصی سایت",
    kind: "page",
    prompt:
      "یک مرجع ماندگار بساز: تعریف دقیق، دامنهٔ بحث، مفاهیم پایه، سازوکار، کاربردها و محدودیت‌ها. اصطلاحات تخصصی را در اولین کاربرد توضیح بده. متن را به صفحهٔ فروش تبدیل نکن.",
  },
  service: {
    label: "معرفی خدمات",
    kind: "page",
    prompt:
      "مناسب‌بودن خدمت، موارد خارج از تعهد، مراحل همکاری و اطلاعات لازم برای درخواست را شرح بده. عوامل هزینه را فقط با پشتوانه توضیح بده. شواهد اعتماد و دعوت به اقدام فقط از اطلاعات واقعی پروژه باشد.",
  },
  product: {
    label: "معرفی محصول",
    kind: "page",
    prompt:
      "کاربرد، مشخصات تأییدشده، سازگاری، محدودیت و معیار انتخاب محصول را توضیح بده. ویژگی فنی را به فایدهٔ واقعی وصل کن. موجودی، قیمت، گارانتی یا مقایسهٔ برتری بدون مدرک ننویس.",
  },
} as const;
export type WritingProfile = keyof typeof writingProfiles;
export const writingProfileNames = Object.keys(writingProfiles) as [
  WritingProfile,
  ...WritingProfile[],
];
export const writingSkillLabels = {
  "keyword-research": "تحقیق کلمهٔ کلیدی",
  "keyword-clustering": "هدف جست‌وجو و خوشه‌بندی",
  "seo-audit": "ممیزی سئو",
  "seo-content": "کیفیت و اعتبار محتوا",
} as const;

export function resolveWritingProfile(
  kind: "page" | "post",
  profile?: WritingProfile,
): WritingProfile {
  return profile && writingProfiles[profile]?.kind === kind
    ? profile
    : kind === "post"
      ? "guide"
      : "reference";
}
