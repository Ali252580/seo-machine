import { periods } from "./fixMonitor";
import { GscService } from "../gsc/services/GscService";
import { googleDay, dayOffset } from "../gsc/searchSignals";
export async function measureDecision(
  projectId: string,
  page: string,
  at: string,
  kpi: string,
) {
  const range = periods(at, 28);
  if (googleDay(new Date()) < dayOffset(range.end, 4)) return "verifying";
  const read = (startDate: string, endDate: string) =>
    GscService.getPerformance({
      projectId,
      startDate,
      endDate,
      type: "web",
      dataState: "final",
      dimensions: ["page"],
      filters: [
        { dimension: "page", operator: "equals", expression: page },
        { dimension: "country", operator: "equals", expression: "irn" },
      ],
      rowLimit: 1,
    });
  const [a, b] = await Promise.all([
    read(range.start, range.beforeEnd),
    read(range.afterStart, range.end),
  ]);
  const x = a.rows[0],
    y = b.rows[0];
  if (
    a.siteUrl !== b.siteUrl ||
    !x ||
    !y ||
    Math.min(x.impressions, y.impressions) < 100 ||
    x.clicks < 5
  )
    return "verifying";
  const metric = kpi === "ctr" ? "ctr" : "clicks";
  const change = y[metric] - x[metric];
  if (Math.abs(change) <= Math.abs(x[metric]) * 0.05) return "no_change";
  return change > 0 ? "verified" : "regression";
}
