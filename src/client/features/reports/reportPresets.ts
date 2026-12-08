import type { ReportTemplate } from "@/types/schemas/report-templates";

type Section = { title: string; guidance: string; fields: string[] };
type Preset = {
  id: string;
  name: string;
  description: string;
  audience: string;
  data: string;
  source: { name: string; url: string };
  sections: Section[];
};
export const reportPresets: Preset[] = [
  {
    id: "monthly-seo",
    name: "گزارش ماهانهٔ سئو برای مدیر",
    description:
      "عملکرد جست‌وجو و نتیجهٔ کسب‌وکار را کنار هم بگذارید و اولویت ماه بعد را تعیین کنید.",
    audience: "مدیر کسب‌وکار یا مشتری",
    data: "سرچ کنسول؛ در صورت اتصال، GA4 و سوابق اقدامات پروژه",
    source: {
      name: "نمونهٔ گزارش ماهانهٔ Semrush",
      url: "https://www.semrush.com/my_reports/lp/report-templates/monthly-seo-report/",
    },
    sections: [
      {
        title: "نتیجهٔ این ماه",
        guidance:
          "ماه کامل گزارش و دورهٔ مقایسه را با تاریخ مشخص کنید. مهم‌ترین تغییر را به زبان مدیر و همراه با عدد بنویسید.",
        fields: ["بازه و دورهٔ مقایسه", "مهم‌ترین نتیجه"],
      },
      {
        title: "عملکرد و نتیجهٔ تجاری",
        guidance:
          "کلیک و نمایش را از سرچ کنسول بگیرید. اگر GA4 متصل است، نشست و رویداد کلیدی کانال Organic Search را جداگانه بیاورید. برای هر شاخص مقدار فعلی، قبلی و تغییر را بنویسید.",
        fields: [
          "کلیک و نمایش جست‌وجو",
          "نشست و رویداد کلیدی ارگانیک (اختیاری)",
        ],
      },
      {
        title: "صفحات و اقدامات اثرگذار",
        guidance:
          "برای یک صفحهٔ رشدکرده یا افت‌کرده نشانی و تغییر کلیک را ثبت کنید. اقدامات انجام‌شده را فقط از سوابق پروژه نقل کنید. هم‌زمانی تغییر و رشد را علت قطعی اعلام نکنید.",
        fields: ["صفحه و شاهد تغییر", "اقدام ثبت‌شده"],
      },
      {
        title: "تصمیم ماه بعد",
        guidance:
          "یک اقدام اصلی پیشنهاد دهید و بگویید موفقیت آن با چه شاخصی و در کدام بازه سنجیده می‌شود.",
        fields: ["اقدام اولویت‌دار", "شاخص و موعد بازبینی"],
      },
    ],
  },
  {
    id: "technical-audit",
    name: "گزارش ممیزی فنی سایت",
    description:
      "مشکلات خزش و نمایه‌سازی را با نمونهٔ واقعی ثبت کنید تا تیم فنی ترتیب اصلاح و روش آزمون را بداند.",
    audience: "مسئول فنی و مدیر سئو",
    data: "آخرین ممیزی سایت؛ در صورت دسترسی، بررسی URL در سرچ کنسول",
    source: {
      name: "راهنما و چک‌لیست ممیزی Ahrefs",
      url: "https://ahrefs.com/blog/seo-audit/",
    },
    sections: [
      {
        title: "دامنهٔ ممیزی",
        guidance:
          "تاریخ ممیزی، دامنه، تعداد صفحات بررسی‌شده و محدودیت خزش را ثبت کنید. نتیجهٔ یک نمونه را به کل سایت تعمیم ندهید.",
        fields: ["تاریخ و دامنه", "پوشش خزش"],
      },
      {
        title: "خطاهای تأییدشده",
        guidance:
          "خطاهای پاسخ سرور، پیوند شکسته، مسدودبودن خزش یا canonical ناسازگار را فقط در صورت مشاهده ثبت کنید. وضعیت ایندکس گوگل را صرفاً با شاهد مستقل گزارش کنید.",
        fields: ["نوع خطا و URL نمونه", "شاهد و تعداد URLهای درگیر"],
      },
      {
        title: "ترتیب اصلاح",
        guidance:
          "مسدودشدن دسترسی به صفحات مهم را مقدم بدانید. دلیل اولویت، دامنهٔ اثر و تغییر مشخص موردنیاز را بنویسید.",
        fields: ["اصلاح پیشنهادی", "دلیل اولویت و تیم مسئول پیشنهادی"],
      },
      {
        title: "آزمون پس از اصلاح",
        guidance:
          "برای همان نشانی نمونه، نتیجهٔ مورد انتظار و روش خزش یا بررسی مجدد را مشخص کنید.",
        fields: ["URL و روش آزمون", "معیار پذیرش"],
      },
    ],
  },
  {
    id: "traffic-drop",
    name: "گزارش بررسی افت ترافیک گوگل",
    description:
      "مشخص کنید کاهش کلیک از کدام صفحه‌ها یا عبارت‌ها شروع شده و برای تشخیص علت چه بررسی دیگری لازم است.",
    audience: "تحلیلگر سئو و تیم محتوا",
    data: "سرچ کنسول در دو بازهٔ قابل مقایسه؛ Google Trends در صورت دسترسی",
    source: {
      name: "راهنمای بررسی افت ترافیک Google Search Central",
      url: "https://developers.google.com/search/docs/monitor-debug/debugging-search-traffic-drops",
    },
    sections: [
      {
        title: "زمان و اندازهٔ افت",
        guidance:
          "تاریخ شروع تغییر را مشخص کنید. کلیک و نمایش را در دو بازهٔ هم‌طول و برای یک نوع جست‌وجو مقایسه کنید. اگر افت تأیید نشد، همین نتیجه را ثبت کنید.",
        fields: ["بازه‌ها و نوع جست‌وجو", "کلیک و نمایش در دو دوره"],
      },
      {
        title: "افت در کجا متمرکز است؟",
        guidance:
          "صفحات و عبارت‌ها را بر اساس کاهش مطلق کلیک مرتب کنید. بررسی کنید آیا افت محدود به گروهی از صفحات، دستگاه یا کشور است.",
        fields: ["صفحه یا عبارت", "کاهش کلیک و بخش درگیر"],
      },
      {
        title: "شواهد و فرضیه‌ها",
        guidance:
          "افت هم‌زمان نمایش و کلیک را از افت کلیک با نمایش پایدار جدا کنید. فصل‌مندی، تغییر تقاضا یا مشکل فنی را با دادهٔ سال قبل، Trends یا بررسی URL بسنجید. علت اثبات‌نشده را فرضیه بنامید.",
        fields: ["فرضیه و شواهد موجود", "شاهد مخالف یا دادهٔ مفقود"],
      },
      {
        title: "بررسی بعدی",
        guidance:
          "یک بررسی کم‌هزینه انتخاب کنید که بتواند میان دو توضیح تمایز بگذارد. برای تغییر گستردهٔ سایت به شواهد بیشتری نیاز است.",
        fields: ["آزمون پیشنهادی", "نتیجه‌ای که تصمیم را تغییر می‌دهد"],
      },
    ],
  },
];

export type TemplateDraft = Pick<
  ReportTemplate,
  "name" | "instructions" | "description"
>;
export function presetDraft(p: Preset): TemplateDraft {
  return {
    name: p.name,
    description: p.description,
    instructions: [
      `برای ${p.audience} به فارسی بنویس. منابع دادهٔ موردنیاز شامل ${p.data} است.`,
      ...p.sections.map(
        (s, i) =>
          `${(i + 1).toLocaleString("fa-IR")}. ${s.title} — ${s.guidance}`,
      ),
      "در پایان، منبع هر عدد، تاریخ برداشت و محدودیت پوشش را ذکر کن. دادهٔ در دسترس نبود را صریح بنویس و آن را صفر فرض نکن. اگر دادهٔ اصلی در دسترس نیست، گزارش عملکرد نساز و دادهٔ لازم را درخواست کن.",
      `مرجع ساختار گزارش (منبع آمار پروژه نیست): ${p.source.url}`,
    ].join("\n\n"),
  };
}

const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function presetWorksheet(p: Preset) {
  const field = (label: string) =>
    `<label><span>${escape(label)}</span><span role="textbox" aria-label="${escape(label)}" contenteditable="plaintext-only"></span></label>`;
  return `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(p.name)}</title><style>
*{box-sizing:border-box}body{max-width:52rem;margin:auto;padding:1.6rem;color:#173235;font:1rem/1.8 Tahoma,Arial,sans-serif}h1{font-size:1.7rem}h2{font-size:1.15rem;border-bottom:1px solid #cad7d4}p{margin:.4rem 0}.help{background:#edf6f2;padding:.7rem}section{break-inside:avoid}label{display:block;margin:.5rem 0}label span:first-child{font-weight:bold;font-size:.85rem}[contenteditable]{display:block;min-height:2em;border:1px dashed #829791;padding:.25rem .5rem;white-space:pre-wrap;overflow-wrap:anywhere}a{color:#145c58}footer{margin-top:1.5rem}@media print{body{padding:0;font-size:10pt}.help{display:none}[contenteditable]{border:0;border-bottom:1px solid #abb8b4}h1,h2{break-after:avoid}}
</style><body><header><small>OpenSEO · کاربرگ گزارش</small><h1>${escape(p.name)}</h1><p>${escape(p.description)}</p><p class="help">داخل کادرها بنویسید. پیش از بستن صفحه، از منوی چاپ مرورگر «ذخیره به صورت PDF» را انتخاب کنید. نوشته‌ها خودکار ذخیره نمی‌شوند.</p>${field("پروژه و تاریخ گزارش")}<p>دادهٔ موردنیاز · ${escape(p.data)}</p></header><main>${p.sections.map((s, i) => `<section><h2>${(i + 1).toLocaleString("fa-IR")} · ${escape(s.title)}</h2><p>${escape(s.guidance)}</p>${s.fields.map(field).join("")}</section>`).join("")}</main><footer>${field("منابع داده، تاریخ برداشت و محدودیت‌ها")}الگوی ساختار · <a href="${escape(p.source.url)}">${escape(p.source.name)}</a></footer></body></html>`;
}
