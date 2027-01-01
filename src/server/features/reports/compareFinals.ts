import { readEvidence, compatible, type Evidence } from "./evidence";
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
function metrics(left?: Evidence, right?: Evidence) {
  if (!left || !right || !compatible(left, right)) return [];
  const labels =
    left.source === "GSC"
      ? ["کلیک", "نمایش", "نرخ کلیک", "میانگین رتبه (کمتر بهتر است)"]
      : ["نشست", "کاربر فعال", "نشست تعاملی", "رویداد کلیدی"];
  return labels.flatMap((name, i) => {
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
        unit: left.source === "GSC" && i === 2 ? "واحد درصد" : "",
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
  const oldData = readEvidence(older),
    newData = readEvidence(newer);
  const titles = new Set([...b.parts, ...a.parts].map((x) => x.title));
  const rows = Array.from(titles, (title) => {
    const before = a.parts.find((p) => p.title === title),
      after = b.parts.find((p) => p.title === title);
    const x = oldData?.sections.find((s) => s.title === title)?.metrics,
      y = newData?.sections.find((s) => s.title === title)?.metrics;
    const matched =
      before &&
      after &&
      quality[before.level] >= 0 &&
      quality[after.level] >= 0 &&
      compatible(x, y);
    const reason =
      !oldData || !newData
        ? "نسخهٔ قدیمی · محدودهٔ داده تأیید نشده است"
        : (x || y) && !matched
          ? "بازه‌ها هم‌پوشانی دارند یا منبع، فیلتر و پوشش یکسان نیست. فقط مقادیر دو گزارش را ببینید."
          : "";
    const change = state(before, after);
    return {
      title,
      reason,
      before,
      after,
      kind:
        reason && (change === "better" || change === "worse")
          ? "changed"
          : change,
      metrics: matched ? metrics(x, y) : [],
    } as const;
  });
  return { issue: null, site: a.site, rows };
}
