import type { Evidence } from "./evidence";
import { sort } from "remeda";
import { repairPlans } from "../speed/repairPlans";
import { REPORT_MAX_HTML_BYTES } from "@/types/schemas/reports";
import type { SlowSummary } from "@/shared/speed/summary";
import { summaryHtml, escapeText as esc } from "../speed/summaryHtml";
export const num = (v: number | null) =>
  v === null
    ? "نامشخص"
    : v.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
export type Section = {
  metrics?: Evidence;
  title: string;
  body: string;
  next: string;
  at?: string | null;
  level: "critical" | "review" | "available" | "missing" | "old" | "error";
};
const labels = {
  critical: "اولویت بالا",
  review: "نیازمند بررسی",
  available: "دارای داده",
  missing: "بدون داده",
  old: "قدیمی",
  error: "خواندن ناموفق",
};
const date = (at: string) =>
  new Date(at).toLocaleDateString("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
  });
export function section(
  title: string,
  body: string,
  next: string,
  at?: string | null,
  status:
    | Section["level"]
    | { level: Section["level"]; metrics: Evidence } = "available",
): Section {
  const { level, metrics } =
    typeof status === "string" ? { level: status, metrics: undefined } : status;
  const days =
    title === "رتبهٔ کلمات کلیدی" || title === "عملکرد جست‌وجو در گوگل"
      ? 14
      : 30;
  const stale =
    at &&
    (!Number.isFinite(Date.parse(at)) ||
      Date.now() - Date.parse(at) >= days * 86400000);
  return {
    title,
    body,
    next: stale
      ? "پیش از تصمیم‌گیری، دادهٔ این بخش را به‌روز کنید. " + next
      : next,
    at,
    ...(metrics ? { metrics } : {}),
    level: stale ? "old" : level,
  };
}
export const missing = (title: string, next: string) =>
  section(title, "نتیجه‌ای برای این بخش ثبت نشده است.", next, null, "missing");
const order = {
  critical: 0,
  review: 1,
  error: 2,
  old: 3,
  missing: 4,
  available: 5,
};
const style = `
*{box-sizing:border-box}body{max-width:58rem;margin:auto;padding:clamp(1rem,4vw,3rem);font:1rem/1.95 Tahoma,Arial,sans-serif;color:#1a2942;overflow-wrap:anywhere}
h1,h2,h3,p{margin:0}h1{font-size:clamp(1.45rem,4vw,2.1rem)}h2{font-size:1.25rem;margin-top:2rem;border-bottom:2px solid #21458c;padding-bottom:.45rem}h3{font-size:1.03rem}
header{border-top:5px solid #21458c;padding-block:.9rem}small,footer{color:#465973;font-size:.875rem}article{padding:1.25rem 0;border-bottom:1px solid #d8e0ec;break-inside:avoid}
.row,.numbers{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.4rem 1rem}.numbers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));text-align:center;gap:.8rem;font-size:.93rem;background:#f0f5fc;padding:1rem;border-radius:12px}@media(max-width:43rem){.numbers{grid-template-columns:repeat(2,minmax(0,1fr));font-size:.875rem;padding:.75rem}}.numbers strong{display:block;line-height:1.4;font-size:1.55rem;color:#153f84}
.lead{font-weight:bold;color:#193f78;background:#edf4ff;padding:.65rem 1rem;margin-block:.7rem}ol{padding-inline-start:1.4rem}li{padding-block:.25rem}
.badge{font-size:.85rem;font-weight:bold;color:#375374}.critical{color:#9b2419}.review,.old{color:#864100}footer{margin-top:2rem}a{color:#174798}
@media print{body{padding:0;font-size:10.5pt}h2,header{break-after:avoid}article{padding:.7rem 0}a{text-decoration:none}}
`;
export function finalDocument(
  site: string,
  at: string,
  parts: Section[],
  speed: SlowSummary | null,
  metadataBytes = 0,
) {
  const count = (...keys: Section["level"][]) =>
    parts.filter((p) => keys.includes(p.level)).length;
  const urgent = count("critical"),
    follow = count("review"),
    gaps = count("missing", "error", "old");
  const priorities = sort(
    parts.filter((x) => x.level !== "available"),
    (a, b) => order[a.level] - order[b.level],
  ).slice(0, 5);
  const summary =
    num(urgent) +
    " بخش با اولویت بالا · " +
    num(follow) +
    " نیازمند بررسی · " +
    num(gaps) +
    " بخش قدیمی یا بدون داده" +
    (speed ? "\nسرعت سایت · " + speed.headline : "");
  const chapters = parts
    .map(
      (x) =>
        '<article><div class="row"><h3>' +
        esc(x.title) +
        '</h3><span class="badge ' +
        x.level +
        '">' +
        labels[x.level] +
        "</span></div>" +
        (x.at && Number.isFinite(Date.parse(x.at))
          ? "<small>تاریخ داده · " + date(x.at) + "</small>"
          : "") +
        "<p>" +
        esc(x.body) +
        "</p><p><strong>گام بعدی</strong> · " +
        esc(x.next) +
        "</p></article>",
    )
    .join("");
  const list = priorities
    .map((p) => "<li><b>" + esc(p.title) + "</b> · " + esc(p.next) + "</li>")
    .join("");
  const title = "گزارش نهایی سئو";
  const html =
    '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    title +
    "</title><style>" +
    style +
    "</style></head><body><header><small>تهیه در " +
    date(at) +
    ' · <bdi dir="ltr">' +
    esc(site) +
    "</bdi></small><h1>" +
    title +
    '</h1></header><div class="numbers"><span><strong>' +
    num(parts.length) +
    "</strong> بخش</span><span><strong>" +
    num(urgent) +
    "</strong> اولویت بالا</span><span><strong>" +
    num(follow) +
    "</strong> نیازمند بررسی</span><span><strong>" +
    num(gaps) +
    "</strong> قدیمی یا بدون داده</span></div><main>" +
    (list ? "<h2>اولویت‌های رسیدگی</h2><ol>" + list + "</ol>" : "") +
    "<h2>وضعیت بخش‌های سئو</h2>" +
    chapters +
    (speed ? summaryHtml(speed) : "") +
    "</main><footer>این گزارش از داده‌های ذخیره‌شدهٔ همین پروژه در زمان تهیه ساخته شده است. تاریخ و پوشش منابع متفاوت است. نبود داده به معنی سلامت سایت نیست. وجود یک مشکل به‌تنهایی علت تغییر رتبه یا بازدید را مشخص نمی‌کند.</footer></body></html>";
  const extra = repairPlans(
    speed?.plans,
    Math.max(
      0,
      REPORT_MAX_HTML_BYTES -
        metadataBytes -
        new TextEncoder().encode(html).length,
    ),
  );
  return {
    title,
    summary,
    html: extra ? html.replace("</main>", () => extra + "</main>") : html,
  };
}
