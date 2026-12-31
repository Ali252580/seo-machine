import type { SlowSummary } from "@/shared/speed/summary";
import { summaryHtml } from "../speed/summaryHtml";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import {
  previousPeriod,
  sumSearchTotals,
  buildStrikingDistanceRows,
} from "@/server/features/gsc/searchPerformanceReport";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { formatPersianDate } from "@/shared/format";

export function snapshotPeriods(days: 7 | 28, now = new Date()) {
  const { endDate } = resolveDateRange({}, now);
  const start = new Date(endDate);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const current = { startDate: start.toISOString().slice(0, 10), endDate };
  return { current, previous: previousPeriod(current.startDate, endDate) };
}

const num = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
// All external strings are inserted into text nodes only.
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function buildSearchSnapshot(input: {
  site: string;
  country?: "all" | "irn";
  periods: ReturnType<typeof snapshotPeriods>;
  current: GscSearchAnalyticsRow[];
  previous: GscSearchAnalyticsRow[];
  queryPages: GscSearchAnalyticsRow[];
  speed?: SlowSummary | null;
  rankNotes?: string[];
}) {
  if (!input.current.length) return null;
  const now = sumSearchTotals(input.current);
  const before = input.previous.length ? sumSearchTotals(input.previous) : null;
  const range = (r: { startDate: string; endDate: string }) =>
    `${formatPersianDate(r.startDate)} تا ${formatPersianDate(r.endDate)}`;
  const countryLabel = input.country === "irn" ? "ایران" : "همهٔ کشورها";
  const title = `عملکرد جست‌وجوی گوگل${input.country === "irn" ? " در ایران" : ""} · ${range(input.periods.current)}`;
  const change = before ? now.clicks - before.clicks : null;
  const verdict =
    change === null
      ? `در این بازه ${num(now.clicks)} کلیک ثبت شد. برای دورهٔ قبل داده‌ای در دست نیست.`
      : change === 0
        ? `تعداد کلیک‌ها نسبت به دورهٔ قبل تغییری نکرد (${num(now.clicks)} کلیک).`
        : `کلیک‌های سایت نسبت به دورهٔ قبل ${num(Math.abs(change))} کلیک ${change > 0 ? "بیشتر" : "کمتر"} شد.`;
  const best = buildStrikingDistanceRows(
    input.queryPages.filter((r) => r.impressions > 0),
    1,
  )[0];
  const action = best
    ? `<p>صفحهٔ <bdi>${esc(best.page)}</bdi> را برای عبارت «${esc(best.query)}» بازبینی کنید. این صفحه ${num(best.impressions)} نمایش داشته و میانگین جایگاه آن ${num(best.position)} بوده است. بررسی کنید پاسخ کاربر در عنوان و ابتدای همین صفحه روشن باشد.</p>`
    : "<p>در ردیف‌های بررسی‌شده، عبارتی با میانگین جایگاه ۵ تا ۲۰ پیدا نشد. در تحلیل سرچ کنسول، صفحات پربازدید را با دورهٔ قبل مقایسه کنید.</p>";
  const metrics = (t: typeof now | null) =>
    t
      ? [
          num(t.clicks),
          num(t.impressions),
          t.impressions ? num(t.ctr * 100) + "٪" : "—",
          t.impressions ? num(t.position) : "—",
        ]
      : ["—", "—", "—", "—"];
  const a = metrics(now),
    b = metrics(before);
  const rows = ["کلیک", "نمایش", "نرخ کلیک", "میانگین جایگاه"]
    .map(
      (name, i) =>
        `<tr><th scope="row">${name}</th><td>${a[i]}</td><td>${b[i]}</td></tr>`,
    )
    .join("");
  return {
    title,
    summary:
      verdict + (input.speed ? "\nسرعت سایت · " + input.speed.headline : ""),
    html: `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
  *{box-sizing:border-box}body{max-width:52rem;margin:auto;padding:clamp(1rem,4vw,3rem);color:#172b30;font:1rem/1.85 Tahoma,Arial,sans-serif;overflow-wrap:anywhere}h1{font-size:clamp(1.4rem,4vw,2rem);line-height:1.55}h2{font-size:1.15rem;margin:1.6rem 0 .4rem}p{margin:.4rem 0}header{border-bottom:2px solid #197168;padding-bottom:1rem}header p,footer{color:#425a60}.lead{background:#edf7f4;padding:.8rem 1rem;border-inline-start:4px solid #197168;font-weight:bold}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:.55rem;text-align:start;border-bottom:1px solid #cedbd9}thead{background:#f1f5f4}footer{margin-top:2rem;font-size:.85rem}@media print{body{max-width:none;padding:0}section,table{break-inside:avoid}}</style></head>
  <body><header><p>گزارش عملکرد سایت · <bdi>${esc(input.site)}</bdi> · ${countryLabel}</p><h1>${esc(title)}</h1><p>دورهٔ مقایسه از ${range(input.periods.previous)}</p></header>
  <main><p class="lead">${esc(verdict)}</p><h2>مقایسهٔ شاخص‌ها</h2><table><thead><tr><th>شاخص</th><th>بازهٔ انتخابی</th><th>دورهٔ قبل</th></tr></thead><tbody>${rows}</tbody></table>
  ${input.rankNotes?.length ? `<section><h2>ردیابی رتبه و رقبا</h2><p>آخرین بررسی ثبت‌شده در هر بازه برای همان عبارت و دستگاه، در کنار دادهٔ سرچ کنسول. ترتیب اعداد از دورهٔ قبل به دورهٔ جاری است. جایگاه میانگین با رتبهٔ یک بررسی تفاوت دارد.</p><ul>${input.rankNotes.map((note) => "<li>" + esc(note) + "</li>").join("")}</ul><p>برای عبارت‌هایی که رقیب جلو افتاده، ابتدا پاسخ ابتدای صفحه و تغییر عنوان را بررسی کنید. تغییر رتبه علت آن را ثابت نمی‌کند.</p></section>` : ""}
  ${input.speed ? summaryHtml(input.speed) : ""}
<section><h2>قدم بعدی پیشنهادی</h2>${action}</section></main>
  <footer>منبع کلیک‌ها و نمایش‌ها داده‌های نهایی جست‌وجوی وب در Google Search Console است. ارقام کل از ردیف‌های روزانه و پیشنهاد از حداکثر ۱۰۰۰ ردیف عبارت و صفحه در بازهٔ انتخابی به دست آمده است. سه روز اخیر کنار گذاشته شده‌اند. خط تیره یعنی دادهٔ کافی برای آن شاخص وجود ندارد.</footer></body></html>`,
  };
}
