import { sort } from "remeda";
import { DomUtils, parseDocument } from "htmlparser2";
import type { Section } from "./finalDocument";
type Level = Section["level"];
type Part = {
  title: string;
  level: Level;
  date: string;
  body: string;
  next: string;
  readings: string[];
};
const levels = [
  "critical",
  "review",
  "available",
  "old",
  "missing",
  "error",
] as const;
const quality = {
  critical: 0,
  review: 1,
  available: 2,
  old: -1,
  missing: -1,
  error: -1,
};
const numeric = (s: string) =>
  Number(
    s
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replaceAll("٬", "")
      .replaceAll("٫", "."),
  );
const compact = (s: string) => s.replace(/\s+/g, " ").trim();
const dateText = (s: string) => s.replace(/^تاریخ داده\s*·\s*/, "");
// Empty and failed sources in earlier finals used short labels.
const sectionNames = new Map([
  ["سرعت سایت", "سرعت سایت و تجربهٔ کاربر"],
  ["سرچ کنسول", "عملکرد جست‌وجو در گوگل"],
  ["تحلیل رفتار بازدیدکننده", "رفتار کاربران ورودی جست‌وجوی طبیعی"],
  ["فرصت‌های رشد", "فرصت‌های رشد و بهبود صفحه"],
  ["اصلاحات", "اقدام‌های اصلاحی و نتیجه‌ها"],
]);
function readFinal(html: string) {
  // Only the fixed headings and plain text of the saved document are read.
  // Never render its markup or resolve resources in the app.
  const root = parseDocument(html);
  const header = DomUtils.getElementsByTagName(
    "header",
    root.children,
    true,
    1,
  )[0];
  const main = DomUtils.getElementsByTagName("main", root.children, true, 1)[0];
  if (!main || !header) return null;
  const direct = (node: typeof main, tag: string) =>
    DomUtils.getChildren(node)
      .filter(DomUtils.isTag)
      .filter((e) => e.name === tag);
  const text = (el: typeof main | undefined) =>
    el ? compact(DomUtils.textContent(el)) : "";
  const site = text(
    DomUtils.getElementsByTagName("bdi", header.children, true, 1)[0],
  );
  const parts: Part[] = [];
  for (const article of direct(main, "article")) {
    const row = direct(article, "div")[0];
    if (!row) continue;
    const rawTitle = text(direct(row, "h3")[0]);
    const title = sectionNames.get(rawTitle) ?? rawTitle;
    const badge = direct(row, "span")[0];
    const level = levels.find((l) =>
      badge?.attribs.class?.split(/\s+/).includes(l),
    );
    const [body, next] = direct(article, "p");
    if (
      !title ||
      !level ||
      !body ||
      !next ||
      parts.some((p) => p.title === title)
    )
      return null;
    parts.push({
      title,
      level,
      date: dateText(text(direct(article, "small")[0])),
      body: text(body),
      next: text(next).replace(/^گام بعدی\s*·\s*/, ""),
      readings: [],
    });
  }
  if (!site || !parts.length || parts.length > 80) return null;
  const speed = parts.find((p) => p.title.startsWith("سرعت سایت"));
  for (const block of direct(main, "div")) {
    if (!speed || !text(direct(block, "h2")[0]).startsWith("گزارش هشدار کندی"))
      continue;
    speed.readings = direct(block, "p").map(text).slice(2, -1);
    for (const a of direct(block, "article")) {
      speed.readings.push(
        ["strong", "bdi", "p"]
          .map((tag) => text(direct(a, tag)[0]))
          .join(" · "),
      );
    }
    speed.readings = sort(speed.readings, (a, b) => a.localeCompare(b));
  }
  return { site, parts };
}
function searchMetrics(p: Part) {
  if (p.title !== "عملکرد جست‌وجو در گوگل" || quality[p.level] < 0) return;
  const weekly = p.body.includes("هفتهٔ مورد بررسی ");
  const text = weekly ? p.body.split("هفتهٔ مورد بررسی ")[1] : p.body;
  const match =
    /([۰-۹٬\d]+) کلیک و ([۰-۹٬\d]+) نمایش(?: با نرخ کلیک ([۰-۹٫\d.]+)٪)?(?: و میانگین رتبهٔ ([۰-۹٫\d.]+))?/.exec(
      text,
    );
  if (
    !match ||
    (!weekly &&
      !text.includes("۲۸ روز قبل") &&
      !text.includes("بدون سابقهٔ مقایسه"))
  )
    return;
  return { weekly, values: match.slice(1).map((s) => (s ? numeric(s) : null)) };
}
function metrics(a: Part, b: Part) {
  const left = searchMetrics(a),
    right = searchMetrics(b);
  if (!left || !right || left.weekly !== right.weekly) return [];
  return ["کلیک", "نمایش", "نرخ کلیک", "میانگین رتبه"].flatMap((name, i) => {
    const from = left.values[i],
      to = right.values[i];
    if (
      from == null ||
      to == null ||
      !Number.isFinite(from) ||
      !Number.isFinite(to)
    )
      return [];
    return [
      {
        name,
        from,
        to,
        delta: Math.round((to - from) * 100) / 100,
        unit: i === 2 ? "واحد درصد" : "",
      },
    ];
  });
}
function state(a?: Part, b?: Part) {
  if (!a) return "added";
  if (!b) return "absent";
  const x = quality[a.level],
    y = quality[b.level];
  if (x < 0 || y < 0) {
    if (a.level !== b.level) return x < 0 && y >= 0 ? "restored" : "gap";
  } else if (x !== y) return x > y ? "worse" : "better";
  if (
    a.body !== b.body ||
    a.next !== b.next ||
    JSON.stringify(a.readings) !== JSON.stringify(b.readings)
  )
    return "changed";
  return a.date === b.date ? "same" : "dated";
}
export function compareFinals(older: string, newer: string) {
  const a = readFinal(older),
    b = readFinal(newer);
  if (!a || !b) return { issue: "format" as const };
  if (a.site !== b.site) return { issue: "site" as const };
  const titles = new Set([...b.parts, ...a.parts].map((x) => x.title));
  const rows = Array.from(titles, (title) => {
    const before = a.parts.find((p) => p.title === title),
      after = b.parts.find((p) => p.title === title);
    return {
      title,
      before,
      after,
      kind: state(before, after),
      metrics: before && after ? metrics(before, after) : [],
    } as const;
  });
  return { issue: null, site: a.site, rows };
}
