import { sort } from "remeda";
import { grade, labValue, type Finding, type Lab } from "./model";

const fa = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
const sections: [RegExp, string][] = [
  [/jet-carousel/i, "گردونهٔ Jet Carousel"],
  [/slideshow|swiper|slick-|carousel|slider|rev_slide/i, "اسلایدشو"],
  [/masthead|site-header|elementor-location-header|\bheader\b/i, "سربرگ"],
  [/navbar|navigation|menu-|menu\b|\bnav\b/i, "منوی صفحه"],
  [/footer/i, "پاورقی"],
  [/banner|hero/i, "بنر"],
  [/gallery/i, "گالری"],
  [/breadcrumb/i, "مسیر راهنما"],
  [/cookie|consent/i, "نوار رضایت"],
  [/popup|modal/i, "پنجرهٔ بازشو"],
  [/elementor/i, "بخش المنتور"],
  [/\barticle\b/i, "محتوای مقاله"],
  [/\bmain\b/i, "محتوای اصلی"],
];
function element(value: string) {
  const part = sections.find(([re]) => re.test(value))?.[1];
  const leaf = value.split(">").at(-1)?.trim() ?? "";
  const tag = /^img\b/i.test(leaf)
    ? "تصویر"
    : /^h[1-6]\b/i.test(leaf)
      ? "عنوان"
      : /^p\b/i.test(leaf)
        ? "پاراگراف"
        : /^button\b/i.test(leaf)
          ? "دکمه"
          : "";
  return [tag, part].filter(Boolean).join(" ") || "بخش جابه‌جاشدهٔ صفحه";
}
function fileInfo(f: Finding) {
  const remote = f.resource.match(/^https?:\/\/([^/]+)/i)?.[1];
  const path = f.resource.replace(/^https?:\/\/[^/]+/i, "");
  const wp = path.match(/\/wp-content\/(plugins|themes)\/([^/]+)/i);
  const fusion = /\/fusion-(scripts|styles)\//i.test(path);
  const source = remote
    ? "دامنهٔ " + remote
    : fusion
      ? "خروجی Fusion"
      : wp
        ? (wp[1] === "plugins" ? "افزونهٔ " : "قالب ") + wp[2]
        : path.includes("/wp-includes/")
          ? "هستهٔ وردپرس"
          : path.includes("/wp-content/uploads/")
            ? "رسانه‌های وردپرس"
            : "فایل صفحه";
  const name = path.split("/").at(-1) || path;
  const kind = /\.css$/i.test(name)
    ? "CSS"
    : /\.[cm]?js$/i.test(name)
      ? "JavaScript"
      : /\.woff2?$/i.test(name)
        ? "فونت"
        : f.rule === "image" || f.rule === "lazy"
          ? "تصویر"
          : "منبع";
  const note = remote
    ? "تنظیمات این دامنه را بررسی کنید. اگر دسترسی ندارید، محل فراخوانی آن را در سایت خود تغییر دهید."
    : fusion
      ? "در تنظیمات بهینه‌سازی Fusion، فایل‌های ورودی را پیدا کنید و بعد از تغییر، کش Fusion را بازسازی کنید."
      : wp
        ? "تغییر را در تنظیمات " +
          source +
          " یا نحوهٔ فراخوانی فایل در همین صفحه اعمال کنید."
        : "";
  return {
    kind,
    source,
    note,
    name: name.length > 40 ? name.slice(0, 17) + "…" + name.slice(-15) : name,
  };
}
function movement(resource: string) {
  const slider = /slideshow|swiper|slick-|carousel|slider|rev_slide/i.test(
    resource,
  );
  const image = /\b(img|picture)\b/i.test(resource);
  const fix = slider
    ? "ارتفاع یا نسبت ابعاد قاب را پیش از اجرای اسلایدر برای هر اندازهٔ صفحه تعیین کنید. برای تصویر هر اسلاید عرض و ارتفاع واقعی بگذارید."
    : image
      ? "روی تصویر width و height واقعی بگذارید و نسبت ابعاد را تا پایان دریافت تصویر حفظ کنید."
      : "در مسیر Performance و بخش Layout Shifts مرورگر، تغییرات قبل از پرش را بررسی کنید. اگر محتوایی بالای این عنصر دیر اضافه می‌شود، از ابتدا فضای آن را رزرو کنید.";
  return {
    title: "جابه‌جایی هنگام بارگذاری",
    cause:
      "این بخش هنگام نمایش جابه‌جا شده است. برای یافتن علت، تغییر اندازهٔ خود بخش و محتوای بالای آن را بررسی کنید.",
    fix,
    check:
      "صفحه را با کش خالی بارگذاری کنید و در Layout Shifts جابه‌جایی همین بخش و مقدار CLS را مقایسه کنید.",
  };
}
function advice(f: Finding, kind: string) {
  switch (f.rule) {
    case "shift":
      return movement(f.resource);
    case "lazy":
      return {
        title: "تصویر اصلی دیر درخواست می‌شود",
        cause: "بارگذاری تنبل، شروع دریافت تصویر اصلی را عقب می‌اندازد.",
        fix: 'فقط برای همین تصویر loading="lazy" را بردارید و نشانی آن را در HTML اولیه قرار دهید. اگر تصویر اصلی صفحه است، fetchpriority="high" بگذارید.',
        check:
          "در Network بررسی کنید درخواست تصویر از همان ابتدای بارگذاری شروع شود و LCP را مقایسه کنید.",
      };
    case "image":
      return {
        title: "حجم تصویر قابل کاهش است",
        cause:
          "PageSpeed برای این تصویر امکان کاهش حجم انتقال را گزارش کرده است.",
        fix: "اندازهٔ نمایش تصویر را در همان دستگاه بررسی کنید. نسخه‌های WebP یا AVIF متناسب با عرض نمایش بسازید و با srcset و sizes ارائه کنید.",
        check:
          "در Network حجم تصویر انتخاب‌شده و کیفیت آن را با نسخهٔ قبلی مقایسه کنید.",
      };
    case "js":
      return {
        title: "کد اضافی در بارگذاری اولیه",
        cause:
          "بخشی از کد این فایل در تست اولیه اجرا نشده و دریافت آن هزینهٔ انتقال داشته است.",
        fix: "در Coverage مرورگر صفحه را ضبط کنید و منوها و فرم‌ها را هم امتحان کنید. بخش‌های لازم برای تعامل را هنگام استفاده بارگذاری کنید و فایل را فقط در صفحات نیازمند آن فراخوانی کنید.",
        check:
          "حجم کد استفاده‌نشده و زمان مسدود شدن را مقایسه و تعامل‌ها را دوباره امتحان کنید.",
      };
    case "cache":
      return {
        title: "مدت نگهداری کوتاه در کش",
        cause:
          "پس از پایان اعتبار کش، مرورگر ممکن است در بازدید بعدی دوباره فایل را درخواست کند.",
        fix: "فقط برای فایل ثابت با نام نسخه‌دار، در سرور یا CDN مقدار Cache-Control را به public, max-age=31536000, immutable تغییر دهید. هنگام تغییر محتوا نام فایل را عوض کنید.",
        check:
          "در Network هدر Cache-Control و استفاده از کش را در بازدید دوم بررسی کنید.",
      };
    case "blocking":
      return {
        title: "تأخیر در اولین نمایش صفحه",
        cause: "مرورگر قبل از اولین نمایش صفحه منتظر این منبع می‌ماند.",
        fix:
          kind === "CSS"
            ? "قواعد بخش قابل مشاهده در ابتدای صفحه را از همین فایل جدا و در HTML اولیه قرار دهید. بارگیری شیوه‌نامهٔ بخش‌های پایین صفحه را به تعویق بیندازید."
            : kind === "JavaScript"
              ? "وابستگی‌های اسکریپت را بررسی کنید. اگر برای نمایش اولیه لازم نیست، آن را با defer و با حفظ ترتیب وابستگی‌ها اجرا کنید."
              : "در Network زنجیرهٔ درخواست را پیدا کنید و فقط منابع غیرضروری برای اولین نمایش را به بعد از نمایش محتوا منتقل کنید.",
        check:
          "زمان اولین نمایش محتوا را مقایسه کنید و مطمئن شوید ظاهر اولیه، منو و اسلایدر درست کار می‌کنند.",
      };
  }
}
function action(f: Finding, kind: string) {
  switch (f.rule) {
    case "shift":
      return /slideshow|swiper|slick-|carousel|slider|rev_slide/i.test(
        f.resource,
      )
        ? "از ابتدا برای نمایش تصاویر فضای ثابت در نظر بگیرید."
        : /img|picture/i.test(f.resource)
          ? "از ابتدا فضای تصویر را با عرض و ارتفاع واقعی آن رزرو کنید."
          : "بررسی کنید کدام بخش درست پیش از این پرش تغییر اندازه می‌دهد.";
    case "blocking":
      return kind === "JavaScript"
        ? "کدهایی را که برای نمایش اولیه لازم نیستند، بعد از نمایش صفحه اجرا کنید."
        : kind === "CSS"
          ? "سبک‌های لازم برای اولین نمایش را از بقیهٔ فایل جدا کنید."
          : "بارگیری منابع غیرضروری را تا بعد از نمایش اولیه عقب بیندازید.";
    case "js":
      return "بخش‌های استفاده‌نشده را فقط هنگام نیاز بارگیری کنید.";
    case "lazy":
      return "بارگذاری تنبل تصویر اصلی را غیرفعال کنید.";
    case "image":
      return "نسخهٔ سبک‌تر تصویر را متناسب با ابعاد نمایش جایگزین کنید.";
    case "cache":
      return "زمان نگهداری فایل‌های ثابت نسخه‌دار را در کش بیشتر کنید.";
  }
}
export function diagnose(f: Finding) {
  const info = fileInfo(f);
  const shift = f.rule === "shift";
  const labels: Record<string, string> = {
    JavaScript: "اسکریپت",
    CSS: "سبک‌های صفحه",
  };
  const place = shift
    ? element(f.resource)
    : info.source + " · " + (labels[info.kind] ?? info.kind);
  const caption = shift ? place : place + " · " + info.name;
  return {
    ...advice(f, info.kind),
    action: action(f, info.kind),
    place,
    caption,
    note: shift ? "" : info.note,
  };
}
export function savings(f: Finding) {
  return [
    f.ms ? fa(f.ms) + " میلی‌ثانیه" : "",
    f.bytes
      ? f.bytes < 1024
        ? fa(f.bytes) + " بایت"
        : fa(f.bytes / 1024) + " کیلوبایت"
      : "",
  ]
    .filter(Boolean)
    .join(" و ");
}
function signal(l: Lab, f: Finding) {
  if (f.rule === "shift") return ["CLS", l.cls] as const;
  if (f.rule === "cache") return ["کش", null] as const;
  if (f.rule === "js") return ["TBT", l.tbt] as const;
  if (f.rule === "blocking" && (l.fcp ?? 0) > 1800)
    return ["FCP", l.fcp] as const;
  return ["LCP", l.lcp] as const;
}
function impact(l: Lab, f: Finding) {
  const [metric, n] = signal(l, f);
  const poor =
    metric === "CLS"
      ? grade(n, "cls") === "ضعیف"
      : metric === "LCP"
        ? grade(n, "lcp") === "ضعیف"
        : metric === "TBT"
          ? (n ?? 0) > 600
          : metric === "FCP" && (n ?? 0) > 3000;
  const high = poor || (f.rule !== "cache" && (f.ms ?? 0) >= 500);
  const low =
    !high &&
    (f.rule === "cache" ||
      ((f.ms ?? 0) < 100 &&
        (f.bytes ?? 0) < 20480 &&
        ((metric === "CLS" && grade(n, "cls") === "خوب") ||
          (metric === "TBT" && n !== null && n <= 200))));
  const rank = high ? 0 : low ? 2 : 1;
  const context =
    n === null ? "" : metric + " " + labValue(metric.toLowerCase(), n);
  const reason = poor
    ? "شاخص ضعیف صفحه"
    : high
      ? "برآورد کاهش زمان دست‌کم نیم ثانیه"
      : metric === "کش"
        ? "اثر در بازدید بعدی"
        : "شاخص مرتبط صفحه";
  return {
    rank,
    reason: context
      ? reason + " · " + context
      : metric === "کش"
        ? reason
        : "بر اساس گزارش منبع",
  };
}
export const priorityLabels = ["زیاد", "متوسط", "کم"];
export function compareImpact(a: Finding, b: Finding) {
  return (
    (b.ms ?? 0) - (a.ms ?? 0) ||
    (b.bytes ?? 0) - (a.bytes ?? 0) ||
    a.resource.localeCompare(b.resource)
  );
}
export function orderedIssues(lab: Lab) {
  const groups = new Map<
    string,
    ReturnType<typeof diagnose> &
      ReturnType<typeof impact> & { rule: Finding["rule"]; items: Finding[] }
  >();
  for (const f of lab.findings) {
    const details = diagnose(f);
    const order = impact(lab, f);
    const key = JSON.stringify([
      f.rule,
      details.place,
      details.fix,
      order.rank,
    ]);
    const group = groups.get(key);
    if (group) group.items.push(f);
    else groups.set(key, { ...details, ...order, rule: f.rule, items: [f] });
  }
  for (const g of groups.values()) g.items.sort(compareImpact);
  return sort(
    [...groups.values()],
    (a, b) => a.rank - b.rank || compareImpact(a.items[0], b.items[0]),
  );
}
export function noEvidence(l: Lab) {
  if (l.engine === "audit")
    return "ممیزی فقط عددهای عملکرد را ثبت کرده است. برای شناسایی فایل یا بخش مشکل‌دار، این صفحه را با PageSpeed بررسی کنید.";
  if (grade(l.cls, "cls") === "ضعیف")
    return "جابه‌جایی چیدمان زیاد است. در Performance مرورگر مسیر Layout Shifts را ضبط کنید تا عنصر جابه‌جاشده مشخص شود.";
  if (grade(l.lcp, "lcp") === "ضعیف")
    return "نمایش محتوای اصلی کند است. در Performance مرورگر عنصر LCP و زمان شروع دریافت آن را بررسی کنید.";
  return "در داده‌های این تست، فایل یا عنصر مشخصی برای اصلاح شناسایی نشد.";
}
