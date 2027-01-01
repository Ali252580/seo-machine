import { eq } from "drizzle-orm";
import { db } from "@/db";
import { gscConnections, ga4Connections } from "@/db/schema";
import { decodeSearchMonitor } from "../gsc/searchMonitor";
import { section, missing, num } from "./finalDocument";
import { snapshotPeriods } from "./searchSnapshot";
import { sumSearchTotals } from "../gsc/searchPerformanceReport";
const dot = " · ";
export async function search(id: string, fresh: boolean) {
  const [row] = await db
    .select({ value: gscConnections.monitorState })
    .from(gscConnections)
    .where(eq(gscConnections.projectId, id));
  const monitor = decodeSearchMonitor(row?.value ?? null);
  const snap = monitor?.snapshot;
  const title = "عملکرد جست‌وجو در گوگل";
  if (fresh && row) {
    const { GscService } = await import("../gsc/services/GscService");
    const ranges = snapshotPeriods(28);
    const read = (range: typeof ranges.current) =>
      GscService.getPerformance({
        projectId: id,
        ...range,
        dimensions: ["date"],
        type: "web",
        dataState: "final",
        rowLimit: 28,
      });
    const result = await Promise.all([
      read(ranges.current),
      read(ranges.previous),
    ]).catch(() => null);
    if (
      result &&
      result[0].siteUrl === result[1].siteUrl &&
      result[0].rows.length
    ) {
      const current = sumSearchTotals(result[0].rows),
        previous = sumSearchTotals(result[1].rows);
      const display = (x: typeof current) =>
        num(x.clicks) +
        " کلیک و " +
        num(x.impressions) +
        " نمایش با نرخ کلیک " +
        num(x.ctr * 100) +
        "٪ و میانگین رتبهٔ " +
        num(x.position);
      const decline = result[1].rows.length && previous.clicks > current.clicks;
      return section(
        title,
        [
          ranges.current.startDate + " تا " + ranges.current.endDate,
          display(current),
          result[1].rows.length
            ? "۲۸ روز قبل · " + display(previous)
            : "بدون سابقهٔ مقایسه",
        ].join(dot),
        decline
          ? "صفحات با بیشترین افت کلیک را به تفکیک دستگاه بررسی کنید."
          : "صفحه‌های پرنمایش با نرخ کلیک پایین را بازبینی کنید.",
        ranges.current.endDate,
        {
          level: decline ? "review" : "available",
          metrics: {
            source: "GSC",
            scope: JSON.stringify([
              result[0].siteUrl,
              "web",
              "final",
              "all countries",
              "all devices",
            ]),
            start: ranges.current.startDate,
            end: ranges.current.endDate,
            coverage: result[0].siteUrl
              ? Math.min(1, result[0].rows.length / 28)
              : 0,
            values: [
              current.clicks,
              current.impressions,
              current.impressions ? 100 * current.ctr : null,
              current.impressions ? current.position : null,
            ],
            units: ["clicks", "views", "percentage points", "position"],
          },
        },
      );
    }
    if (!snap)
      return missing(
        title,
        "دادهٔ تازه دریافت نشد. وضعیت اتصال و پوشش داده را بررسی کنید.",
      );
  }
  if (!snap)
    return missing(
      title,
      row
        ? "برای مقایسه، دو هفته دادهٔ نهایی و کامل در سرچ کنسول لازم است."
        : "سرچ کنسول دامنه را متصل کنید.",
    );
  const totals = (x: { clicks: number; impressions: number }) =>
    num(x.clicks) +
    " کلیک و " +
    num(x.impressions) +
    " نمایش" +
    (x.impressions
      ? " با نرخ کلیک " + num((100 * x.clicks) / x.impressions) + "٪"
      : "");
  const changes = snap.signals
    .slice(0, 3)
    .map(
      (a) =>
        ({ clicks: "کلیک", impressions: "نمایش", position: "رتبه" })[a.kind] +
        (a.query ? " «" + a.query.slice(0, 76) + "»" : " کل سایت") +
        " از " +
        num(a.before) +
        " به " +
        num(a.after),
    );
  const body = [
    fresh ? "دادهٔ تازه دریافت نشد. آخرین پایش ذخیره‌شده" : "",
    snap.start + " تا " + snap.end,
    snap.totals && snap.previous
      ? "هفتهٔ قبل " +
        totals(snap.previous) +
        " و هفتهٔ مورد بررسی " +
        totals(snap.totals)
      : "",
    num(snap.compared) + " عبارت قابل مقایسه",
    ...changes,
    snap.limited ? "نمونهٔ محدود" : "",
    monitor.status !== "ok"
      ? "آخرین پایش کامل نشد. نتیجهٔ موفق قبلی نمایش داده می‌شود."
      : "",
  ]
    .filter(Boolean)
    .join(dot);
  return section(
    title,
    body,
    changes.length
      ? "صفحات مربوط به افت‌ها را به تفکیک دستگاه و نوع جست‌وجو بررسی کنید."
      : "روند کلیک و نمایش صفحات کلیدی را در گزارش عملکرد دنبال کنید.",
    snap.end,
    changes.length || monitor.status !== "ok" ? "review" : "available",
  );
}

export async function analytics(id: string, fresh: boolean) {
  const title = "رفتار کاربران ورودی جست‌وجوی طبیعی";
  const [ga] = await db
    .select({ at: ga4Connections.updatedAt })
    .from(ga4Connections)
    .where(eq(ga4Connections.projectId, id));
  if (!ga)
    return missing(title, "اتصال Google Analytics را در تنظیمات بررسی کنید.");
  if (!fresh)
    return section(
      title,
      "اتصال Google Analytics ثبت شده است. آمار نشست و تبدیل درخواست نشده است.",
      "هنگام تهیهٔ گزارش، دریافت آمار تازهٔ گوگل را انتخاب کنید.",
      null,
      "missing",
    );
  const { Ga4OrganicOverviewService } =
    await import("../ga4/services/Ga4OrganicOverviewService");
  const range = snapshotPeriods(28).current;
  const r = await Ga4OrganicOverviewService.getOrganicOverview({
    projectId: id,
    ...range,
  });
  if (!r.current)
    return missing(
      title,
      "پوشش داده‌های ۲۸ روز اخیر را در Google Analytics بررسی کنید.",
    );
  const measure = (v: unknown) => (typeof v === "number" ? num(v) : "نامشخص");
  return section(
    title,
    [
      range.startDate + " تا " + range.endDate,
      measure(r.current.sessions) + " نشست",
      measure(r.current.activeUsers) + " کاربر فعال",
      measure(r.current.engagedSessions) + " نشست تعاملی",
      measure(r.current.keyEvents) + " رویداد کلیدی",
      r.previous ? "نشست در ۲۸ روز قبل " + measure(r.previous.sessions) : "",
      r.reportMetadata.hasLimitedData ? "پوشش داده محدود است" : "",
    ]
      .filter(Boolean)
      .join(dot),
    "کیفیت ورودی صفحات فرود را با رویدادهای کلیدی بسنجید. نشست با کلیک گوگل تفاوت دارد.",
    range.endDate,
    {
      level: r.reportMetadata.hasLimitedData ? "review" : "available",
      metrics: {
        source: "GA4",
        scope: JSON.stringify([
          r.source?.propertyId,
          r.request?.propertyTimeZone,
          "organic_search",
          "all devices",
        ]),
        start: range.startDate,
        end: range.endDate,
        coverage:
          !r.source?.propertyId ||
          !r.request?.propertyTimeZone ||
          r.reportMetadata.hasLimitedData
            ? 0
            : 1,
        values: [
          r.current.sessions,
          r.current.activeUsers,
          r.current.engagedSessions,
          r.current.keyEvents,
        ].map((v) => (typeof v === "number" ? v : null)),
        units: ["sessions", "users", "engaged sessions", "key events"],
      },
    },
  );
}
