/** Editorial structures are separate from the CMS storage type. */
export const writingProfiles = {
  guide: {
    label: "آموزش گام‌به‌گام",
    kind: "post",
    outline: [
      "پیش‌نیازها و نتیجهٔ مورد انتظار",
      "مراحل انجام",
      "چطور نتیجه را بررسی کنیم؟",
    ],
    prompt:
      "پیش‌نیاز و نتیجهٔ مورد انتظار را مشخص کن؛ مراحل را به ترتیب با معیار موفقیت هر مرحله بنویس. خطاهای رایج و راه‌حلشان را بیاور. اقدامات خطرناک را به متخصص ارجاع بده.",
  },
  comparison: {
    label: "مقایسه و راهنمای انتخاب",
    kind: "post",
    outline: [
      "معیارهای انتخاب",
      "مزایا و محدودیت‌های گزینه‌ها",
      "کدام گزینه برای چه شرایطی مناسب است؟",
    ],
    prompt:
      "گزینه‌ها را با معیارهای یکسان و مرتبط با نیاز مخاطب مقایسه کن. مزایا، محدودیت و مناسب‌بودن برای هر سناریو را توضیح بده. بدون دادهٔ آزمایش، ادعای تست عملی یا برندهٔ قطعی نکن؛ نبود اطلاعات را صریح بگو.",
  },
  troubleshooting: {
    label: "عیب‌یابی و حل مسئله",
    kind: "post",
    outline: [
      "نشانه‌ها و علت‌های احتمالی",
      "بررسی‌های اولیه و اقدام بعدی",
      "چه زمانی به متخصص نیاز داریم؟",
    ],
    prompt:
      "از نشانه‌های قابل مشاهده شروع کن؛ علت‌های محتمل را از تشخیص قطعی جدا کن. بررسی‌های کم‌خطر، نتیجهٔ هر بررسی و قدم بعد را بنویس. زمان توقف و مراجعه به متخصص را روشن کن؛ تشخیص از راه دور را قطعی نشان نده.",
  },
  reference: {
    label: "مقالهٔ مرجع تخصصی سایت",
    kind: "page",
    outline: [
      "تعریف و دامنهٔ موضوع",
      "سازوکار و کاربردها",
      "شرایط استفاده و محدودیت‌ها",
    ],
    prompt:
      "یک مرجع ماندگار بساز: تعریف دقیق، دامنهٔ بحث، مفاهیم پایه، سازوکار، کاربردها و محدودیت‌ها. اصطلاحات تخصصی را در اولین کاربرد توضیح بده. متن را به صفحهٔ فروش تبدیل نکن.",
  },
  service: {
    label: "معرفی خدمات",
    kind: "page",
    outline: ["این خدمت برای چه کسانی مناسب است؟", "دامنهٔ خدمت و مراحل انجام"],
    prompt:
      "مناسب‌بودن خدمت، موارد خارج از تعهد و مراحل انجام کار را شرح بده. عوامل هزینه را فقط با پشتوانه توضیح بده. برای تماس یا آماده‌کردن اطلاعات، بخش یا چک‌لیست ننویس. اگر راه تماس تأییدشده برای خواننده ضروری است، آن را در یک جملهٔ کوتاه در بدنه بیاور.",
  },
  product: {
    label: "معرفی محصول",
    kind: "page",
    outline: [
      "کاربرد و مشخصات محصول",
      "سازگاری و محدودیت‌ها",
      "معیارهای انتخاب",
    ],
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
  "internal-link-architecture": "معماری لینک‌های داخلی",
} as const;

export const writingDepth = {
  page: { minWords: 1_100, maxWords: 1_500 },
  post: { minWords: 1_300, maxWords: 1_800 },
} as const;

export function resolveWritingProfile(
  kind: "page" | "post",
  profile?: WritingProfile,
  targetPage?: string,
): WritingProfile {
  if (profile && writingProfiles[profile]?.kind === kind) return profile;
  if (kind === "post") return "guide";
  if (!targetPage) return "reference";
  try {
    const segments = new URL(targetPage).pathname.toLowerCase().split("/");
    const servicePaths = [
      "service",
      "services",
      encodeURIComponent("خدمات").toLowerCase(),
    ];
    const productPaths = [
      "product",
      "products",
      encodeURIComponent("محصولات").toLowerCase(),
    ];
    if (servicePaths.some((segment) => segments.includes(segment)))
      return "service";
    if (productPaths.some((segment) => segments.includes(segment)))
      return "product";
  } catch {
    return "reference";
  }
  return "reference";
}
