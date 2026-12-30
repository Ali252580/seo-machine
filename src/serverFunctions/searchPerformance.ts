import { scopeMeta } from "@/shared/searchViews";
import { observeDay } from "@/server/billing/product-days";
import type { z } from "zod";
import { queryPatterns } from "@/shared/queryInsights";
import { searchPageAction } from "@/shared/searchPageAction";
import { createServerFn } from "@tanstack/react-start";
import { readPages } from "@/server/lib/scrape";
import { AppError } from "@/server/lib/errors";
import { GscApiError } from "@/server/lib/gscErrors";
import { selectImportantPages } from "@/server/features/gsc/selectImportantPages";
import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import type { GscPerformanceFilter } from "@/server/features/gsc/searchAnalytics";
import { readSearchPerformanceChanges } from "@/server/features/gsc/readSearchPerformanceChanges";
import {
  buildStrikingDistanceRows,
  searchPerformancePeriods,
  sumSearchTotals,
  toDimensionRows,
} from "@/server/features/gsc/searchPerformanceReport";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  queryInsightInputSchema,
  searchPerformanceInputSchema,
  searchPerformanceComparisonInputSchema,
  searchPerformanceTableExportInputSchema,
  searchPerformanceTableInputSchema,
  type PageRegexFilter,
} from "@/types/schemas/search-performance";
import { getProjectContextSchema } from "@/types/schemas/projectContext";

// query x page fan-out needs more rows to find the 5..20 band.
const STRIKING_DISTANCE_FETCH_LIMIT = 1000;
// dimensions:["date"] returns one row per day; the longest range is ~92 days.
const DAILY_ROW_LIMIT = 200;
const COUNTRY_ROW_LIMIT = 25;
// Export pulls the whole dimension in one shot, capped at GSC's per-call max
// (GSC_MAX_ROW_LIMIT). Large stores get everything up to this ceiling.
const EXPORT_ROW_LIMIT = 1000;

/** A bounded, project-scoped shortlist for the Context page. GSC supplies
 * metrics; public page titles are read separately because GSC has no title. */
export const getImportantPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getProjectContextSchema)
  .handler(async ({ context }) => {
    const domain = context.project.domain;
    if (!domain) {
      throw new AppError("VALIDATION_ERROR", "دامنهٔ پروژه ثبت نشده است.");
    }
    try {
      const result = await GscService.getPerformance({
        projectId: context.projectId,
        dimensions: ["page"],
        dateRange: "last_3_months",
        rowLimit: 100,
      });
      const selected = selectImportantPages(
        toDimensionRows(result.rows),
        domain,
      );
      const pages = await Promise.all(
        selected.map(async (page) => {
          const site = await readPages([page.key], 1);
          return {
            ...page,
            title: site.pages[0]?.title?.slice(0, 160) ?? null,
          };
        }),
      );
      return { connected: true as const, pages };
    } catch (error) {
      if (isExpectedConnectionFailure(error)) {
        return { connected: false as const, pages: [] };
      }
      throw error;
    }
  });

/** Build GSC filter groups shared by every call. Device applies everywhere;
 *  country applies everywhere except the country breakdown itself (so the
 *  dropdown keeps every option visible while one country is selected). */
function buildGscFilters(data: {
  device?: string;
  country?: string;
  pageRegex?: PageRegexFilter;
}): {
  countryBreakdownFilters: GscPerformanceFilter[];
  filters: GscPerformanceFilter[];
} {
  const countryBreakdownFilters: GscPerformanceFilter[] = [];
  if (data.device)
    countryBreakdownFilters.push({
      dimension: "device",
      operator: "equals",
      expression: data.device,
    });
  if (data.pageRegex)
    countryBreakdownFilters.push({ dimension: "page", ...data.pageRegex });
  const filters: GscPerformanceFilter[] = data.country
    ? [
        ...countryBreakdownFilters,
        { dimension: "country", operator: "equals", expression: data.country },
      ]
    : countryBreakdownFilters;
  return { countryBreakdownFilters, filters };
}

/** Not connected, or a dead/denied grant (token failure or 401/403): the page
 *  renders the connect card. Other statuses (429, 5xx) are real faults. */
function isExpectedConnectionFailure(error: unknown): boolean {
  return error instanceof GscNotConnectedError || isExpectedGrantFailure(error);
}

// Load the combined report separately so GA4 outages never block Search Console.
export const getSearchPagePriorities = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(searchPerformanceInputSchema)
  .handler(async ({ data, context }) => {
    const domain = context.project.domain;
    if (!domain || (data.country && data.country !== "irn"))
      return { status: "unsupported" as const };
    const { SearchOpportunityService } =
      await import("@/server/features/ga4/services/SearchOpportunityService");
    const { Ga4ReportError } = await import("@/server/lib/ga4Errors");
    const { current } = searchPerformancePeriods(data.dateRange);
    try {
      const report = await SearchOpportunityService.getOpportunities({
        ...current,
        projectId: context.projectId,
        domain,
        limit: 100,
        filters: buildGscFilters(data).filters,
        googleSearch: {
          device: data.device,
          countryId: data.country === "irn" ? "IR" : undefined,
        },
      });
      const pages = report.rows
        .flatMap((row) => {
          if (!row.ga4 || row.ga4.sessions <= 0 || row.impressions < 30)
            return [];
          const { sessions, keyEvents, engagementRate } = row.ga4;
          const metrics = {
            sessions,
            keyEvents,
            engagementRate,
            position: row.position,
            clicks: row.clicks,
            impressions: row.impressions,
          };
          return [
            { url: row.page, ...metrics, action: searchPageAction(metrics) },
          ];
        })
        .slice(0, 3);
      return {
        status: "ready" as const,
        pages,
        limited:
          report.scoring.scoreDataLimited ||
          report.truncated.ga4 ||
          report.truncated.gsc,
      };
    } catch (error) {
      if (error instanceof Ga4ReportError && error.code === "ga4_not_connected")
        return { status: "disconnected" as const };
      throw error;
    }
  });

// Filter on Google's side, before the click-sorted response is paginated.
export const getQueryInsights = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(queryInsightInputSchema)
  .handler(async ({ data, context }) => {
    return readQueryPairs(context.projectId, data);
  });

export const getQuickWins = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(queryInsightInputSchema.omit({ segment: true, pageRegex: true }))
  .handler(async ({ data, context }) => {
    try {
      const result = await readQueryPairs(context.projectId, {
        ...data,
        segment: "all",
      });
      return { ...result, connected: true as const };
    } catch (error) {
      if (isExpectedConnectionFailure(error))
        return { connected: false as const };
      throw error;
    }
  });

function queryPageDataset(
  projectId: string,
  range: { startDate: string; endDate: string },
  filters: ReturnType<typeof buildGscFilters>["filters"],
  startRow = 0,
) {
  return GscService.getPerformance({
    projectId,
    ...range,
    filters,
    dimensions: ["query", "page"],
    dataState: "final",
    ...(startRow ? { startRow } : {}),
    rowLimit: STRIKING_DISTANCE_FETCH_LIMIT,
  });
}
async function readQueryPairs(
  projectId: string,
  data: z.output<typeof queryInsightInputSchema>,
) {
  const { current } = searchPerformancePeriods(data.dateRange);
  const { filters } = buildGscFilters(data);
  const expression = queryPatterns[data.segment];
  if (expression)
    filters.push({
      dimension: "query",
      operator: "includingRegex",
      expression,
    });
  const { rows, siteUrl } = await queryPageDataset(
    projectId,
    current,
    filters,
    data.startRow,
  );
  const entries = rows.flatMap((row) => {
    const [query, page] = row.keys ?? [];
    if (
      !query ||
      !page ||
      !/^https?:\/\//i.test(page) ||
      !URL.canParse(page) ||
      row.impressions <= 0
    )
      return [];
    return [
      {
        query,
        page,
        clicks: row.clicks,
        impressions: row.impressions,
        position: row.position,
      },
    ];
  });
  return {
    entries,
    scope: scopeMeta(siteUrl, data, current, rows.length, 1000),
    siteUrl,
    range: current,
    next: rows.length === 1000 ? data.startRow + rows.length : null,
  };
}

export const getSearchPerformanceReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(searchPerformanceInputSchema)
  .handler(async ({ data, context }) => {
    const { current: range, previous: prev } = searchPerformancePeriods(
      data.dateRange,
    );
    const { countryBreakdownFilters, filters } = buildGscFilters(data);
    const input = {
      projectId: context.projectId,
      filters,
      dataState: "final" as const,
    };

    try {
      const [current, previous, queryPages, countries] = await Promise.all([
        GscService.getPerformance({
          ...input,
          ...range,
          dimensions: ["date"],
          rowLimit: DAILY_ROW_LIMIT,
        }),
        GscService.getPerformance({
          ...input,
          ...prev,
          dimensions: ["date"],
          rowLimit: DAILY_ROW_LIMIT,
        }),
        queryPageDataset(context.projectId, range, filters),
        GscService.getPerformance({
          ...input,
          ...range,
          dimensions: ["country"],
          filters: countryBreakdownFilters,
          rowLimit: COUNTRY_ROW_LIMIT,
        }),
      ]);

      if (current.rows.length)
        await observeDay(context.userId, "report_completed");
      return {
        connected: true as const,
        scope: scopeMeta(
          current.siteUrl,
          data,
          range,
          queryPages.rows.length,
          STRIKING_DISTANCE_FETCH_LIMIT,
        ),
        range: {
          ...range,
          prevStartDate: prev.startDate,
          prevEndDate: prev.endDate,
        },
        totals: sumSearchTotals(current.rows),
        prevTotals: sumSearchTotals(previous.rows),
        hasCurrentData: current.rows.length > 0,
        hasPreviousData: previous.rows.length > 0,
        pageRegex: data.pageRegex,
        strikingDistance: buildStrikingDistanceRows(queryPages.rows),
        countries: toDimensionRows(countries.rows),
      };
    } catch (error) {
      if (
        data.pageRegex &&
        error instanceof GscApiError &&
        error.status === 400
      ) {
        return { connected: false as const, invalidPageRegex: true as const };
      }
      if (isExpectedConnectionFailure(error)) {
        return { connected: false as const };
      }
      throw error;
    }
  });

export const getSearchPerformanceChanges = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(searchPerformanceComparisonInputSchema)
  .handler(async ({ data, context }) => {
    const { filters } = buildGscFilters(data);
    return readSearchPerformanceChanges({
      projectId: context.projectId,
      filters,
      dateRange: data.dateRange,
      dimension: data.dimension,
    });
  });

/**
 * One page of the queries or pages table, paginated server-side against GSC via
 * `startRow` so it scales to large properties. GSC returns no total count, so we
 * fetch one extra row to detect a next page. All first-party GSC data, free.
 */
export const getSearchPerformanceTable = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(searchPerformanceTableInputSchema)
  .handler(async ({ data, context }) => {
    const { current } = searchPerformancePeriods(data.dateRange);
    const { filters } = buildGscFilters(data);
    const offset = (data.page - 1) * data.pageSize;

    try {
      const result = await GscService.getPerformance({
        projectId: context.projectId,
        ...current,
        dataState: "final",
        dimensions: [data.dimension],
        filters,
        // One extra row tells us whether a further page exists.
        rowLimit: data.pageSize + 1,
        startRow: offset,
      });

      const fetched = toDimensionRows(result.rows);
      const hasNextPage = fetched.length > data.pageSize;
      const rows = hasNextPage ? fetched.slice(0, data.pageSize) : fetched;

      return {
        connected: true as const,
        dimension: data.dimension,
        page: data.page,
        pageSize: data.pageSize,
        hasNextPage,
        rows,
      };
    } catch (error) {
      if (isExpectedConnectionFailure(error)) {
        return { connected: false as const };
      }
      throw error;
    }
  });

/**
 * The full queries/pages dataset for CSV/Sheets export (capped at
 * EXPORT_ROW_LIMIT), rather than only the visible page.
 */
export const exportSearchPerformanceTable = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(searchPerformanceTableExportInputSchema)
  .handler(async ({ data, context }) => {
    const { current } = searchPerformancePeriods(data.dateRange);
    const { filters } = buildGscFilters(data);

    const result = await GscService.getPerformance({
      projectId: context.projectId,
      ...current,
      dataState: "final",
      dimensions: [data.dimension],
      filters,
      rowLimit: EXPORT_ROW_LIMIT,
    });

    return {
      dimension: data.dimension,
      rows: toDimensionRows(result.rows),
    };
  });
