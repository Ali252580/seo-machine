import { load } from "cheerio";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import { buildSearchChanges } from "@/server/features/gsc/searchPerformanceReport";
import type { GscSearchAnalyticsRow as Row } from "@/server/lib/gscClient";
import { formatPersianDate } from "@/shared/format";
import { limited } from "@/server/features/content/pillarSearchConsole";

const day = 86400000;
const stamp = (time: number) => new Date(time).toISOString().slice(0, 10);
const fmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
});
// The original reports only stored Persian dates. Match the complete pair
// of adjacent periods, within the Search Console retention window.
export function snapshotRange(
  title: string,
  comparison: string,
  today = new Date(),
) {
  const floor = resolveDateRange(
    { dateRange: "last_16_months" },
    today,
  ).startDate;
  const date = Date.parse(stamp(today.getTime()));
  for (let end = date; end >= Date.parse(floor); end -= day) {
    if (!title.endsWith(" تا " + fmt.format(end))) continue;
    for (const days of [7, 28]) {
      const start = end - (days - 1) * day;
      const prior = start - days * day;
      if (
        stamp(prior) < floor ||
        !title.endsWith(" · " + fmt.format(start) + " تا " + fmt.format(end)) ||
        comparison !==
          "دورهٔ مقایسه از " +
            fmt.format(prior) +
            " تا " +
            fmt.format(start - day)
      )
        continue;
      return {
        current: { startDate: stamp(start), endDate: stamp(end) },
        previous: { startDate: stamp(prior), endDate: stamp(start - day) },
        days,
      };
    }
  }
  return null;
}
type Range = NonNullable<ReturnType<typeof snapshotRange>>;
export function series(range: Range, rows: Row[]) {
  const byDate = new Map(rows.map((r) => [r.keys?.[0], r]));
  return Array.from({ length: range.days }, (_, i) => {
    const point = (start: string) => {
      const date = stamp(Date.parse(start) + day * i);
      return {
        label: formatPersianDate(date, { month: "numeric", day: "numeric" }),
        row: byDate.get(date),
      };
    };
    return {
      current: point(range.current.startDate),
      previous: point(range.previous.startDate),
    };
  });
}
export type Trends = {
  daily: ReturnType<typeof series>;
  queries: ReturnType<typeof buildSearchChanges> | null;
  pages: ReturnType<typeof buildSearchChanges> | null;
};
export async function readTrends(projectId: string, html: string) {
  const $ = load(html);
  const title = $("header h1").text();
  const range = snapshotRange(title, $("header p").last().text());
  const site = $("header bdi").first().text();
  if (!range || !site) return null;
  const { GscService } =
    await import("@/server/features/gsc/services/GscService");
  if ((await GscService.getConnection(projectId))?.siteUrl !== site)
    return null;
  const iran = title.startsWith("عملکرد جست‌وجوی گوگل در ایران ·");
  const request = async (
    dim: "date" | "query" | "page",
    period: Range["current"],
  ) => {
    const result = await GscService.getPerformance({
      projectId,
      ...period,
      dimensions: [dim],
      type: "web",
      dataState: "final",
      rowLimit: 1000,
      ...(iran
        ? {
            filters: [
              {
                dimension: "country" as const,
                operator: "equals" as const,
                expression: "irn",
              },
            ],
          }
        : {}),
    });
    return result.siteUrl === site ? result.rows : null;
  };
  const get = (dim: "date" | "query" | "page", period: Range["current"]) =>
    limited(request(dim, period), null, 12000);
  const compare = async (dim: "query" | "page") => {
    const [a, b] = await Promise.all([
      get(dim, range.current),
      get(dim, range.previous),
    ]);
    return a?.length && b?.length ? buildSearchChanges(a, b) : null;
  };
  const [rows, queries, pages] = await Promise.all([
    get("date", {
      startDate: range.previous.startDate,
      endDate: range.current.endDate,
    }),
    compare("query"),
    compare("page"),
  ]);
  return { daily: rows?.length ? series(range, rows) : [], queries, pages };
}
