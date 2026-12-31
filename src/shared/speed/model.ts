import { z } from "zod";
export const devices = ["mobile", "desktop"] as const;
export type Device = (typeof devices)[number];
const localZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions();
    return true;
  } catch {
    return false;
  }
};
export const schedule = z
  .object({
    enabled: z.boolean(),
    day: z.number().int().min(0).max(6),
    hour: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    zone: z.string().max(80).refine(localZone),
    count: z.number().int().min(1).max(10),
    mode: z.enum(["mobile", "desktop", "both"]),
    pins: z.array(z.string().length(64)).max(10),
    revision: z.number().int().nonnegative(),
  })
  .refine(
    (v) => new Set(v.pins).size === v.pins.length && v.pins.length <= v.count,
  );
export type Schedule = z.infer<typeof schedule>;
export const defaults: Schedule = {
  enabled: false,
  day: 6,
  hour: "09:00",
  zone: "Asia/Tehran",
  count: 5,
  mode: "mobile",
  pins: [],
  revision: 0,
};
export type Page = {
  id: string;
  url: string;
  source: "key" | "audit" | "gsc" | "home" | "history";
  clicks?: number;
  impressions?: number;
  template?: string;
  audit?: string;
};
export type Member = Page & { why: "pin" | "key" | "audit" | "gsc" | "home" };
export type Metric = "score" | "lcp" | "cls";
type Vital = "lcp" | "inp" | "cls";
export type Reading = Record<Vital, number | null>;
export type Field = Reading & {
  scope: "page" | "origin";
  url: string;
  device: Device;
  at: string;
  start: string;
  end: string;
};
export type Rule = "lazy" | "image" | "blocking" | "js" | "shift" | "cache";
export type Finding = {
  id: string;
  rule: Rule;
  resource: string;
  proof: string;
  bytes: number | null;
  ms: number | null;
  priority: number;
  auditKey: string;
};
export function labValue(metric: string, n: number) {
  if (metric === "cls")
    return n.toLocaleString("fa-IR", { maximumFractionDigits: 4 });
  if (metric === "tbt" || metric === "inp")
    return Math.round(n).toLocaleString("fa-IR") + " میلی‌ثانیه";
  return (
    (n / 1000).toLocaleString("fa-IR", { maximumFractionDigits: 2 }) + " ثانیه"
  );
}
export type Lab = {
  device: Device;
  engine: "psi" | "audit";
  at: string;
  url: string;
  version: string | null;
  score: number;
  lcp: number | null;
  cls: number | null;
  fcp: number | null;
  tbt: number | null;
  si: number | null;
  findings: Finding[];
  passed: Rule[];
  audit?: string;
};
export type Failure =
  | "credit"
  | "quota"
  | "unconfigured"
  | "forbidden"
  | "invalid"
  | "missing"
  | "timeout"
  | "temporary"
  | "blocked"
  | "cancelled"
  | "expired"
  | "disabled"
  | "cooldown";
export type Issue = { code: Failure; retry?: string };
export type Probe = {
  ms: number;
  download: number;
  bytes: number;
  redirects: number;
  at: string;
};
export type Outcome = {
  quick?: boolean;
  probe?: Probe;
  charged?: number;
  lab?: Lab;
  field?: Field;
  labError?: Issue;
  fieldError?: Issue;
  cached?: boolean;
  fieldCached?: boolean;
};
export type Phase =
  | "queued"
  | "running"
  | "complete"
  | "partial"
  | "failed"
  | "cancelled";
export type Shot = {
  id: string;
  page: Page;
  device: Device;
  kind: "manual" | "weekly" | "confirm";
  week?: string;
  at: string;
  phase: Phase;
} & Outcome;
export type Alert = {
  id: string;
  page: string;
  device: Device;
  metric: Metric | "crux";
  state: "waiting" | "unconfirmed" | "open" | "improved";
  base: number;
  value: number;
  at: string;
  week: string;
  reading: string;
  seen: boolean;
  baselineLab?: Lab;
  confirm?: number;
  confirmation?: string;
  hasInp?: boolean;
  recovery?: string;
  recovered?: string;
  origin?: string;
  period?: string;
  previous?: string;
  previousAt?: string;
};
export type Round = {
  week: string;
  at: string;
  zone: string;
  pages: Member[];
  mode: Schedule["mode"];
  slots: string[];
  confirm: string[];
  note: string;
};
export const metrics = ["score", "lcp", "cls"] as const;
export const rules = {
  lazy: [
    "تصویر اصلی دیر بارگیری می‌شود",
    "LCP",
    "بارگیری تنبل را فقط از تصویر اصلی مشخص‌شده بردارید.",
    "زمان شروع دریافت همین تصویر و LCP را مقایسه کنید.",
  ],
  image: [
    "حجم تصویر قابل کاهش است",
    "LCP",
    "تصویر را متناسب با ابعاد نمایش با WebP یا AVIF ارائه کنید.",
    "حجم منتقل‌شده و LCP را در همان دستگاه مقایسه کنید.",
  ],
  blocking: [
    "منبعی نمایش صفحه را متوقف می‌کند",
    "FCP",
    "سبک‌های ضروری را جدا و اجرای منابع غیرضروری را به تعویق بیندازید.",
    "FCP و LCP را مقایسه و ظاهر اولیه را بررسی کنید.",
  ],
  js: [
    "بخشی از جاوااسکریپت استفاده نمی‌شود",
    "TBT",
    "ماژول غیرضروری را هنگام نیاز بارگیری کنید.",
    "حجم کد بلااستفاده، TBT و کارکرد رابط را بررسی کنید.",
  ],
  shift: [
    "عنصر صفحه جابه‌جا شده است",
    "CLS",
    "علت را روی همین عنصر بررسی کنید. برای تصاویر فاقد ابعاد فضا رزرو کنید.",
    "جابه‌جایی عنصر و CLS را در تست بعدی مقایسه کنید.",
  ],
  cache: [
    "زمان نگهداری فایل در کش کوتاه است",
    "زمان کش",
    "برای فایل ثابت تحت کنترل سایت از نام نسخه‌دار و کش طولانی استفاده کنید.",
    "هدر Cache-Control و زمان نگهداری را دوباره بررسی کنید.",
  ],
} as const;
export const grade = (v: number | null, m: Vital) => {
  if (v === null) return "نامشخص";
  const [good, mid] = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] }[
    m
  ];
  return v <= good ? "خوب" : v <= mid ? "نیازمند بهبود" : "ضعیف";
};
export function fieldExplanation(lcp: number | null) {
  return lcp !== null
    ? "در ۷۵٪ بارگذاری‌ها، محتوای اصلی در " +
        labValue("lcp", lcp) +
        " یا کمتر نمایش داده شد."
    : "برای هر شاخص، ۷۵٪ نمونه‌های ثبت‌شده برابر این عدد یا کمتر بوده‌اند.";
}
export function verdict(f: Reading) {
  if (f.lcp === null || f.cls === null) return "نامشخص";
  return grade(f.lcp, "lcp") === "خوب" &&
    grade(f.cls, "cls") === "خوب" &&
    (f.inp === null || grade(f.inp, "inp") === "خوب")
    ? "قبول"
    : "رد";
}
export const scoreLabel = (n: number) =>
  n >= 90 ? "خوب" : n >= 50 ? "نیازمند بهبود" : "ضعیف";
export const listDevices = (mode: Schedule["mode"]): readonly Device[] =>
  mode === "both" ? devices : [mode];
export const errors: Record<Failure, string> = {
  credit: "شارژ اکانت یا سقف هزینهٔ پروژه کافی نیست",
  quota: "سهمیه کافی نیست",
  unconfigured: "اتصال CrUX تنظیم نشده",
  forbidden: "دسترسی سرویس و تنظیمات کلید را بررسی کنید",
  missing: "گوگل هنوز دادهٔ کافی برای این صفحه و مبدأ ندارد",
  timeout: "زمان پاسخ سرویس تمام شد",
  temporary: "سرویس موقتاً در دسترس نیست",
  invalid: "پاسخ معتبر یا قابل استفاده نبود",
  blocked: "صفحه یا دسترسی این پروژه معتبر نیست",
  cancelled: "پایش متوقف شد",
  expired: "مهلت اجرای این نوبت پایان یافت",
  disabled: "بررسی با PageSpeed غیرفعال است",
  cooldown: "از تست قبلی باید دست‌کم ۵ دقیقه بگذرد",
};
export const speedHref = (
  project: string,
  page: string,
  device: Device,
  shot?: string,
  finding?: string,
) =>
  "/p/" +
  encodeURIComponent(project) +
  "/speed?" +
  new URLSearchParams({
    pageId: page,
    device,
    ...(shot ? { shot } : {}),
    ...(finding ? { finding } : {}),
  });
