import { brandPaths } from "@/shared/brandMark";
import { reportPageLink } from "./reportPageLink";
import { load } from "cheerio";
import finalCss from "./finalView.css?raw";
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
    html.includes("<title>گزارش نهایی سئو</title><style>") &&
    html.includes('<div class="numbers">') &&
    html.includes("<h2>وضعیت بخش‌های سئو</h2>")
  ) {
    const $ = load(html);
    const chapters = $("main > article").toArray();
    if (!chapters.length || !$("header > small > bdi").length) return html;
    $("head style")
      .first()
      .text(
        `/* ${license} */@font-face{font-family:Vazirmatn;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 900;font-display:swap}${finalCss}`,
      );
    $("header").prepend(
      `<div class="brand" dir="ltr"><svg viewBox="0 0 32 32" width="32" height="32" fill="currentColor" aria-hidden="true">${brandPaths.map((d) => `<path d="${d}"/>`).join("")}</svg> SEO Machine</div>`,
    );
    $("header > small").appendTo("header");
    $("main>h2").last().attr("id", "sections");
    const byTitle = new Map<string, string>();
    chapters.forEach((el, i) => {
      const item = $(el);
      const title = item.find("h3").first().text();
      const id = "section-" + (i + 1);
      byTitle.set(title, id);
      item.attr("id", id);
      const badge = item.find(".badge");
      for (const status of [
        "critical",
        "review",
        "available",
        "missing",
        "error",
        "old",
      ])
        if (badge.hasClass(status)) item.addClass("level-" + status);
      const body = item.children("p").first();
      const facts = body
        .text()
        .split(/\s+·\s+/)
        .filter(Boolean);
      const response = facts[2]?.match(/^زمان پاسخ ([۰-۹٬]+) میلی‌ثانیه$/);
      const download = facts[3]?.match(/^دریافت HTML ([۰-۹٬]+) میلی‌ثانیه$/);
      if (
        title === "سرعت سایت و تجربهٔ کاربر" &&
        facts.length === 5 &&
        facts[0] === "سنجش مستقیم پاسخ سرور" &&
        facts[1].startsWith("سنجش مستقیم ") &&
        response &&
        download &&
        /^[۰-۹]{4}\/[۰-۹]{1,2}\/[۰-۹]{1,2}$/.test(facts[4])
      ) {
        const caption = $("<small>").text(facts[1] + " · " + facts[4]);
        item.children("small").remove();
        const timings = $('<dl class="timings"></dl>');
        for (const [label, value] of [
          ["زمان پاسخ سرور", response[1]],
          ["زمان تا دریافت کامل HTML", download[1]],
        ]) {
          timings.append(
            $("<div>").append(
              $("<dt>").text(label),
              $("<dd>").append($("<strong>").text(value), " میلی‌ثانیه"),
            ),
          );
        }
        body
          .before(caption)
          .before(timings)
          .replaceWith(
            $('<small class="scope"></small>').text(
              "زمان‌ها از شروع درخواست در سرور SEO Machine محاسبه شده‌اند. بارگذاری تصاویر و اجرای کدهای صفحه در مرورگر جداست.",
            ),
          );
      } else if (facts.length >= 3) {
        const factsList = $('<ul class="facts"></ul>');
        for (const fact of facts) {
          const entry = $("<li>");
          const period = fact.match(
            /^(\d{4}-\d{2}-\d{2}) تا (\d{4}-\d{2}-\d{2})$/,
          );
          const count = fact.match(/^([۰-۹٬]+) (.{1,45})$/);
          if (period) {
            entry.append(
              $('<bdi dir="ltr">').text(period[1]),
              " تا ",
              $('<bdi dir="ltr">').text(period[2]),
            );
          } else if (count) {
            entry.text(" " + count[2]).prepend($("<strong>").text(count[1]));
          } else {
            entry.text(fact);
            if (fact.length > 65) entry.addClass("wide");
          }
          factsList.append(entry);
        }
        body.replaceWith(factsList);
      }
      const next = item.children("p").last();
      next.addClass("next");
      next.children("strong").remove();
      const text = next.text().replace(/^\s*·\s*/, "");
      next
        .empty()
        .append("<strong>گام بعدی</strong>")
        .append($("<span>").text(text));
    });
    const speedId = byTitle.get("سرعت سایت و تجربهٔ کاربر");
    if (speedId) {
      const chapter = $("#" + speedId);
      const psi = $(
        '<section class="field-data"><h4>عملکرد صفحه · PageSpeed</h4></section>',
      );
      const crux = $(
        '<section class="field-data"><h4>تجربهٔ کاربران Chrome · CrUX</h4></section>',
      );
      $("main>div[dir=rtl]>p").each((_, el) => {
        const parts = $(el).text().split(" · ");
        if (parts[0] === "پوشش CrUX" && parts.length === 4) {
          crux.append(
            $("<section>").append(
              $("<strong>").text(parts[1] + " · " + parts[2]),
              $("<p>").text(parts[3]),
            ),
          );
          $(el).remove();
          return;
        }
        const isPsi = parts.length === 10 && parts[0] === "PageSpeed";
        if (!isPsi && (parts.length !== 9 || parts[0] !== "CrUX")) return;
        const data = $("<section>");
        data.append(
          $("<strong>").text(isPsi ? parts[1] : parts[1] + " · " + parts[2]),
          $('<bdi dir="ltr">').text(parts[isPsi ? 2 : 3]),
          $("<small>").text(isPsi ? parts[3] : parts[4] + " · " + parts[5]),
        );
        const metrics = $('<ul class="facts">');
        for (const reading of parts.slice(isPsi ? 4 : 6)) {
          metrics.append($("<li>").text(reading));
        }
        (isPsi ? psi : crux).append(data.append(metrics));
        $(el).remove();
      });
      if (psi.children("section").length) chapter.children(".next").before(psi);
      chapter.children(".next").before($("main>.repair-plans"));
      if (crux.children("section").length)
        chapter.children(".next").before(crux);
    }
    $("main>ol>li").each((_, el) => {
      const title = $(el).children("b").text();
      const action = $(el)
        .text()
        .slice(title.length)
        .replace(/^\s*·\s*/, "");
      const dest = byTitle.get(title);
      if (!dest) return;
      $(el)
        .empty()
        .append(
          $("<a>")
            .attr("href", "#" + dest)
            .append($("<b>").text(title), $("<span>").text(action)),
        );
    });
    const nav = $('<nav aria-label="دسترسی سریع به بخش‌های گزارش"></nav>');
    const shortcuts = new Map([
      ["سرعت سایت", "سرعت"],
      ["سرعت سایت و تجربهٔ کاربر", "سرعت"],
      ["عملکرد جست‌وجو در گوگل", "جست‌وجو"],
      ["سئوی فنی و خزش", "سئوی فنی"],
      ["رتبهٔ کلمات کلیدی", "رتبه‌ها"],
      ["مقالات و صفحات خدمات", "محتوا"],
      ["معرفی سایت به هوش مصنوعی", "هوش مصنوعی"],
    ]);
    for (const [name, id] of byTitle) {
      const caption = shortcuts.get(name);
      if (caption)
        nav.append(
          $("<a>")
            .attr("href", "#" + id)
            .text(caption),
        );
    }
    nav.append('<a href="#sections">همهٔ بخش‌ها</a>');
    $(".numbers").after(nav);
    $("main>div[dir=rtl]").addClass("evidence");
    return $.html();
  }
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
                return "name" in child && child.name === "bdi"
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
