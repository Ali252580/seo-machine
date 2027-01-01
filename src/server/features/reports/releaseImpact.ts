import { and, desc, eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { audits, auditPages as p } from "@/db/schema";
import { missing, section, num, type Section } from "./finalDocument";
import { snapshotPeriods } from "./searchSnapshot";
import { gscSiteMatchesProjectDomain } from "@/server/features/gsc/gscProjectSite";
const columns = {
  url: p.url,
  title: p.title,
  canonical: p.canonicalUrl,
  header: p.headerCanonicalUrl,
  robots: p.robotsMeta,
  tag: p.xRobotsTag,
  schema: p.hasStructuredData,
  status: p.statusCode,
};
type Page = {
  url: string;
  title: string | null;
  canonical: string | null;
  header: string | null;
  robots: string | null;
  tag: string | null;
  schema: boolean;
  status: number | null;
};
const labels = [
  "عنوان",
  "نشانی اصلی",
  "دستور خزنده",
  "دادهٔ ساختاریافته",
  "وضعیت HTTP",
];
const directives = (r: Page) =>
  [r.robots, r.tag].join(" ").toLowerCase().trim();
export function cohorts(old: Page[], latest: Page[]) {
  const first = new Map(old.map((r) => [r.url, r])),
    changed = new Set<string>(),
    control = new Set<string>(),
    counts = labels.map(() => 0);
  let risk = 0;
  for (const r of latest) {
    const a = first.get(r.url);
    if (!a || a.status == null || r.status == null) continue;
    const flags = [
      r.title !== a.title,
      r.canonical !== a.canonical || r.header !== a.header,
      directives(r) !== directives(a),
      a.schema !== r.schema,
      a.status !== r.status,
    ];
    if (flags.some(Boolean)) {
      changed.add(r.url);
      flags.forEach((flag, i) => {
        if (flag) counts[i]++;
      });
      if (
        (!/noindex|\bnone\b/.test(directives(a)) &&
          /noindex|\bnone\b/.test(directives(r))) ||
        (a.status < 400 && r.status >= 400)
      )
        risk++;
    } else if (r.status === 200) control.add(r.url);
  }
  return { control, changed, risk, counts };
}
type Sample = { keys?: string[]; clicks?: number };
export function estimate(
  groups: ReturnType<typeof cohorts>,
  before: Sample[],
  after: Sample[],
) {
  const series = [before, after].map(
    (rows) =>
      new Map(
        rows.flatMap((r) =>
          r.keys?.[0] && typeof r.clicks === "number"
            ? [[r.keys[0], r.clicks] as const]
            : [],
        ),
      ),
  );
  const group = (urls: Set<string>) => {
    const values = Array.from(urls).flatMap((url) => {
      const a = series[0].get(url),
        b = series[1].get(url);
      return a == null || b == null ? [] : [b - a];
    });
    const n = values.length;
    if (n < 5) return;
    const mean = values.reduce((x, y) => x + y, 0) / n;
    return {
      mean,
      n,
      variance:
        values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (n * (n - 1)),
    };
  };
  const a = group(groups.changed),
    b = group(groups.control);
  if (!a || !b) return;
  return {
    changed: a.n,
    control: b.n,
    difference: a.mean - b.mean,
    se: Math.sqrt(a.variance + b.variance),
  };
}
async function impact(
  projectId: string,
  groups: ReturnType<typeof cohorts>,
  period: string,
) {
  const title = "اثر تغییرات بر کلیک جست‌وجو";
  const gap = missing(
    title,
    "دادهٔ قبل و بعد برای حداقل پنج صفحهٔ تغییرکرده و پنج صفحهٔ مقایسه در هر دو دوره لازم است.",
  );
  const ranges = snapshotPeriods(28);
  if (
    groups.changed.size < 5 ||
    groups.control.size < 5 ||
    period < ranges.current.startDate ||
    period > ranges.current.endDate
  )
    return gap;
  const { GscService } = await import("../gsc/services/GscService");
  const read = (r: typeof ranges.current) =>
    GscService.getPerformance({
      projectId,
      ...r,
      dimensions: ["page"],
      type: "web",
      dataState: "final",
      rowLimit: 1000,
    });
  const [a, b] = await Promise.all([
    read(ranges.previous),
    read(ranges.current),
  ]);
  if (a.siteUrl !== b.siteUrl || a.rows.length >= 1000 || b.rows.length >= 1000)
    return gap;
  const data = estimate(groups, a.rows, b.rows);
  return !data
    ? gap
    : section(
        title,
        "سرچ کنسول · دو بازهٔ ۲۸ روزه تا " +
          ranges.current.endDate +
          " · " +
          num(data.changed) +
          " صفحهٔ تغییرکرده و " +
          num(data.control) +
          " صفحهٔ بدون تغییر مشاهده‌شده · اختلاف تغییر میانگین کلیک به‌ازای صفحه " +
          num(data.difference) +
          " · خطای استاندارد تقریبی " +
          num(data.se),
        "گروه‌ها تصادفی نیستند. زمان واقعی تغییر، فصل و تغییر تقاضا را بررسی کنید. این مقایسه علت را ثابت نمی‌کند.",
        ranges.current.endDate,
      );
}
export async function releaseGuard(
  projectId: string,
  domain: string | null,
  fresh: boolean,
) {
  const title = "کنترل تغییرات فنی بین دو خزش";
  const runs = await db
    .select({ id: audits.id, start: audits.startUrl, at: audits.completedAt })
    .from(audits)
    .where(and(eq(audits.projectId, projectId), eq(audits.status, "completed")))
    .orderBy(desc(audits.completedAt))
    .limit(2);
  if (
    !domain ||
    runs.length < 2 ||
    !runs.every((r) => r.at && gscSiteMatchesProjectDomain(r.start, domain)) ||
    runs[0].start !== runs[1].start
  )
    return [];
  const [latest, old] = await Promise.all(
    runs.map((r) =>
      db
        .select(columns)
        .from(p)
        .where(eq(p.auditId, r.id))
        .orderBy(asc(p.url))
        .limit(1001),
    ),
  );
  const g = cohorts(old.slice(0, 1000), latest.slice(0, 1000)),
    count = g.changed.size + g.control.size;
  if (!count)
    return [missing(title, "دو خزش با صفحات مشترک و پاسخ معتبر لازم است.")];
  const limited = old.length > 1000 || latest.length > 1000;
  const result = [
    section(
      title,
      [
        runs[1].at?.slice(0, 10) + " تا " + runs[0].at?.slice(0, 10),
        num(g.changed.size) + " تغییر از " + num(count) + " صفحهٔ قابل مقایسه",
        ...labels.map((l, i) => l + " " + num(g.counts[i])),
        num(g.risk) + " محدودیت جدید نمایه‌سازی یا خطای دسترسی",
        limited ? "نمونهٔ محدود" : "",
      ]
        .filter(Boolean)
        .join(" · "),
      "ابتدا خطاهای HTTP و دستورهای منع نمایه‌سازی جدید را در گزارش خزش بررسی کنید. تغییر عمدی را با نسخهٔ منتشرشده تطبیق دهید.",
      runs[0].at,
      g.risk ? "critical" : limited || g.changed.size ? "review" : "available",
    ),
  ];
  if (fresh && !limited && g.changed.size)
    result.push(
      await impact(projectId, g, runs[0].at!.slice(0, 10)).catch(() =>
        missing("اثر تغییرات بر کلیک جست‌وجو", "آمار صفحه‌ها دریافت نشد."),
      ),
    );
  return result;
}
export function searchGoal(parts: Section[], goal: "engaged" | "events") {
  const gsc = parts.find((part) => part.metrics?.source === "GSC")?.metrics,
    ga = parts.find((part) => part.metrics?.source === "GA4")?.metrics;
  const title = "از جست‌وجو تا هدف کسب‌وکار";
  const events = ga?.values[goal === "events" ? 3 : 2],
    sessions = ga?.values[0];
  if (
    !gsc ||
    !ga ||
    gsc.coverage !== 1 ||
    ga.coverage !== 1 ||
    gsc.start !== ga.start ||
    gsc.end !== ga.end ||
    events == null ||
    !sessions
  )
    return missing(
      title,
      "برای بررسی هدف انتخابی، داده‌های کامل و هم‌زمان سرچ کنسول و آنالیتیکس لازم است.",
    );
  return section(
    title,
    ga.start +
      " تا " +
      ga.end +
      " · " +
      num(gsc.values[0]) +
      " کلیک گوگل · " +
      num(sessions) +
      " نشست جست‌وجوی طبیعی · " +
      num(events) +
      (goal === "events" ? " رویداد کلیدی" : " نشست تعاملی") +
      " · " +
      num((100 * events) / sessions) +
      " به‌ازای ۱۰۰ نشست",
    "گوگل و آنالیتیکس پوشش یکسان ندارند. رویداد را فقط با تأیید ثبت تماس یا سفارش به‌عنوان سرنخ حساب کنید.",
    ga.end,
  );
}
