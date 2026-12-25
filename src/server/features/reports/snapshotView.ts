import { reportPageLink } from "./reportPageLink";
import { load } from "cheerio";
import css from "./snapshotView.css?raw";
import trendsCss from "./trends.css?raw";
import font from "./vazirmatn/font.base64?raw";
import license from "./vazirmatn/LICENSE?raw";
import { trendView } from "./trendView";
import type { Trends } from "./snapshotTrends";

const escapeText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const fa = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
function numberOf(text: string) {
  const raw = text
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[٬,٪%]/g, "")
    .replace("٫", ".")
    .trim();
  return /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : null;
}
const glyphs = [
  "M5 4l15 7-7 2-2 7z M14 14l6 6",
  "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  "M5 19L19 5M9 7a2 2 0 1 1-4 0a2 2 0 1 1 4 0M19 17a2 2 0 1 1-4 0a2 2 0 1 1 4 0",
  "M4 19V13M10 19V9M16 19V5M2 21H21",
  "M3 12h17m-6-6 6 6-6 6",
];
function icon(i: number) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[i]}"/></svg>`;
}
function metric([label, current, previous]: string[], i: number) {
  const a = numberOf(current),
    b = numberOf(previous);
  const delta = a === null || b === null ? null : Math.round((a - b) * 10) / 10;
  const max = Math.max(a ?? 0, b ?? 0, 1);
  const better = i === 3 ? (delta ?? 0) < 0 : (delta ?? 0) > 0;
  const change =
    delta === null
      ? "بدون مقایسه"
      : delta === 0
        ? "بدون تغییر"
        : i === 3
          ? fa(Math.abs(delta)) + " رتبه " + (better ? "بهتر" : "بدتر")
          : fa(Math.abs(delta)) +
            (i === 2 ? " واحد درصد" : "") +
            (delta > 0 ? " بیشتر" : " کمتر");
  const bar = (n: number | null) =>
    n === null ? "" : `<i style="width:${(n / max) * 100}%"></i>`;
  return `<article><h3>${icon(i)}${escapeText(label)}</h3>
<strong>${escapeText(current)}</strong>
<span class="badge ${!delta ? "" : better ? "up" : "down"}">${change}</span>
<div class="bars" aria-hidden="true">${bar(a)}${bar(b)}</div>
<small>دورهٔ قبل <b>${escapeText(previous)}</b></small></article>`;
}

// Upgrade only the built-in Persian snapshot at read time. Other documents
// stay intact. All display strings from the saved document are plain text.
export function snapshotView(html: string, trends?: Trends | null) {
  if (
    html.length > 250000 ||
    !html.includes("گزارش عملکرد سایت") ||
    !html.includes("مقایسهٔ شاخص‌ها") ||
    !html.includes("قدم بعدی پیشنهادی")
  )
    return html;
  const $ = load(html);
  const title = $("header h1").text();
  const rows = $("main>table tbody tr")
    .toArray()
    .map((tr) =>
      $(tr)
        .children()
        .toArray()
        .map((td) => $(td).text().trim()),
    );
  const labels = ["کلیک", "نمایش", "نرخ کلیک", "میانگین جایگاه"];
  if (
    !title.startsWith("عملکرد جست‌وجوی گوگل") ||
    rows.length !== 4 ||
    rows.some((r, i) => r.length !== 3 || r[0] !== labels[i]) ||
    $("main>.lead").length !== 1 ||
    $("main>section").last().find("h2").text() !== "قدم بعدی پیشنهادی"
  )
    return html;
  const site = $("header p")
    .first()
    .text()
    .replace(/^گزارش عملکرد سایت\s*·\s*/, "");
  const sections = $("main>section")
    .toArray()
    .map((section) => {
      const h = $(section).find("h2").text();
      const parts = $(section)
        .children("p,ul")
        .toArray()
        .map((node) => {
          if (node.tagName === "ul")
            return (
              "<ul>" +
              $(node)
                .find("li")
                .toArray()
                .map((li) => "<li>" + escapeText($(li).text()) + "</li>")
                .join("") +
              "</ul>"
            );
          return (
            "<p>" +
            $(node)
              .contents()
              .toArray()
              .map((child) => {
                const text = escapeText($(child).text());
                return child.type === "tag" && child.name === "bdi"
                  ? "<bdi>" + reportPageLink($(child).text()) + "</bdi>"
                  : text;
              })
              .join("") +
            "</p>"
          );
        })
        .join("");
      return `<section><h2>${icon(4)}${escapeText(h)}</h2>${parts}</section>`;
    })
    .join("");
  return `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeText(title)}</title><style>/* ${license} */@font-face{font-family:Vazirmatn;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 900;font-display:swap}${css}
${trendsCss}</style></head>
<body><main><header><div class="top"><bdi>${escapeText(site)}</bdi><span dir="ltr">Google Search Console</span></div>
<h1>${title.split(" · ").map(escapeText).join("<span class=separator> · </span>")}</h1><p>${escapeText($("header p").last().text())}</p>
<div class="verdict">${escapeText($("main>.lead").text())}</div></header>
<div class="caption"><h2>مقایسهٔ شاخص‌ها</h2><div class="legend"><span>بازهٔ انتخابی</span><span>دورهٔ قبل</span></div></div>
<div class="metrics">${rows.map(metric).join("")}</div>${trends === undefined ? "" : trendView(trends)}${sections}
<footer>${escapeText($("footer").text())}</footer></main></body></html>`;
}
