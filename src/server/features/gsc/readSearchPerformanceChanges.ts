import { googleDay } from "./searchSignals";
import { digest } from "../sam/auditValidity";
import { AppError } from "@/server/lib/errors";
import {
  GSC_MAX_ROW_LIMIT,
  type GscPerformanceFilter,
} from "./searchAnalytics";
import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "./services/GscService";
import {
  buildSearchChanges,
  searchPerformancePeriods,
  SEARCH_CHANGE_GROUP_LIMIT,
} from "./searchPerformanceReport";
import type {
  SearchPerformanceDateRange,
  SearchPerformanceTableDimension,
} from "@/types/schemas/search-performance";

export async function readSearchPerformanceChanges({
  projectId,
  dimension,
  dateRange,
  filters,
}: {
  projectId: string;
  dimension: SearchPerformanceTableDimension;
  dateRange: SearchPerformanceDateRange;
  filters: GscPerformanceFilter[];
}) {
  const periods = searchPerformancePeriods(
    dateRange,
    new Date(googleDay(new Date()) + "T12:00:00Z"),
  );
  try {
    const read = (range: typeof periods.current) =>
      GscService.getPerformance({
        projectId,
        ...range,
        dimensions: [dimension],
        filters,
        dataState: "final",
        rowLimit: GSC_MAX_ROW_LIMIT,
      });
    const [current, previous] = await Promise.all([
      read(periods.current),
      read(periods.previous),
    ]);
    if (current.siteUrl !== previous.siteUrl) throw new AppError("CONFLICT");
    const descriptor = {
      projectId,
      property: current.siteUrl,
      periods,
      filters,
      dimension,
      sourceScope: "overall",
      type: "web",
      dataState: "final",
      aggregation: "auto",
      timeZone: "America/Los_Angeles",
      uiTimeZone: "Asia/Tehran",
    };
    const scopeHash = digest(descriptor);
    const groups = buildSearchChanges(current.rows, previous.rows);
    const scope = {
      ...descriptor,
      scopeHash,
      snapshotId: digest([scopeHash, current.rows, previous.rows]),
      fetchedAt: new Date().toISOString(),
      truncated:
        Math.max(current.rows.length, previous.rows.length) >=
        GSC_MAX_ROW_LIMIT,
      coverage: groups.sample.union
        ? groups.sample.common / groups.sample.union
        : null,
    };
    return {
      scope,
      refs: groups.losses.map((r) => digest([scope.snapshotId, r.key])),
      connected: true as const,
      dimension,
      periods,
      groups,
      rowLimit: GSC_MAX_ROW_LIMIT,
      groupLimit: SEARCH_CHANGE_GROUP_LIMIT,
    };
  } catch (error) {
    if (
      error instanceof GscNotConnectedError ||
      isExpectedGrantFailure(error)
    ) {
      return { connected: false as const };
    }
    throw error;
  }
}
