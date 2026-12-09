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
  const periods = searchPerformancePeriods(dateRange);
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
    return {
      connected: true as const,
      dimension,
      periods,
      groups: buildSearchChanges(current.rows, previous.rows),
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
