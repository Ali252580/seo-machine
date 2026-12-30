import { useEffect, useState } from "react";

import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "sonner";

import {
  exportDimensionRows,
  exportSearchChanges,
  exportStriking,
  type ExportTarget,
} from "./performanceExport";
import { type Tab } from "@/client/features/search-performance/SearchPerformanceParts";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { pagePathSuggestions } from "./pagePathSuggestions";
import {
  exportSearchPerformanceTable,
  getSearchPerformanceChanges,
  getSearchPerformanceReport,
  getSearchPerformanceTable,
} from "@/serverFunctions/searchPerformance";
import {
  GSC_DEVICES,
  PAGE_REGEX_MAX_LENGTH,
  SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE,
  SEARCH_PERFORMANCE_RANGES,
  type SearchPerformanceDateRange,
  type SearchPerformanceDevice,
  type SearchPerformanceTableDimension,
  type PageRegexFilter,
} from "@/types/schemas/search-performance";
const RANGE_LABELS: Record<SearchPerformanceDateRange, string> = {
  last_7_days: "۷ روز گذشته",
  last_28_days: "۲۸ روز گذشته",
  last_3_months: "۳ ماه گذشته",
};
const RANGE_OPTIONS = SEARCH_PERFORMANCE_RANGES.map((value) => ({
  value,
  label: RANGE_LABELS[value],
}));

const DEVICE_LABELS: Record<SearchPerformanceDevice, string> = {
  DESKTOP: "رایانه",
  MOBILE: "موبایل",
  TABLET: "تبلت",
};
const DEVICE_OPTIONS = GSC_DEVICES.map((value) => ({
  value,
  label: DEVICE_LABELS[value],
}));

// Sentinel for "no filter" in the selects; never sent to the server.
const ALL = "ALL";

function isDateRange(value: string): value is SearchPerformanceDateRange {
  return SEARCH_PERFORMANCE_RANGES.some((option) => option === value);
}

function isDevice(value: string): value is SearchPerformanceDevice {
  return GSC_DEVICES.some((option) => option === value);
}

function tabDimension(tab: Tab): SearchPerformanceTableDimension {
  return tab === "pages" ? "page" : "query";
}

type FilterInput = {
  dateRange: SearchPerformanceDateRange;
  device?: SearchPerformanceDevice;
  country?: string;
  pageRegex?: PageRegexFilter;
};

// The server filter payload: drop device/country when set to the "ALL" sentinel.
function buildFilterInput(
  range: SearchPerformanceDateRange,
  device: SearchPerformanceDevice | typeof ALL,
  country: string,
  pageRegex: PageRegexFilter | undefined,
): FilterInput {
  return {
    dateRange: range,
    ...(device === ALL ? {} : { device }),
    ...(country === ALL ? {} : { country }),
    ...(pageRegex ? { pageRegex } : {}),
  };
}

// Single source for the paginated table query, shared by the live query and the
// warm-on-connect prefetch so their key + fn can never drift apart.
function tableQueryOptions(
  projectId: string,
  dimension: SearchPerformanceTableDimension,
  page: number,
  pageSize: number,
  filterInput: FilterInput,
) {
  return queryOptions({
    queryKey: [
      "searchPerformanceTable",
      projectId,
      dimension,
      page,
      pageSize,
      filterInput,
    ],
    queryFn: () =>
      getSearchPerformanceTable({
        data: { projectId, dimension, page, pageSize, ...filterInput },
      }),
  });
}

function exactPageFocus(
  url: string,
): { url: string; filter: PageRegexFilter } | undefined {
  const encoded = new URL(url).href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Hex digits in a URL escape are case-insensitive; other path text stays exact.
  const expression = `^${encoded.replace(/%[\da-f]{2}/gi, (escape) =>
    escape
      .toLowerCase()
      .replace(/[a-f]/g, (digit) => `[${digit}${digit.toUpperCase()}]`),
  )}$`;
  if (expression.length > PAGE_REGEX_MAX_LENGTH) return undefined;
  return { url, filter: { operator: "includingRegex", expression } };
}

export function usePerformanceReport({
  projectId,
  initialPage,
  initialCountry,
}: {
  projectId: string;
  initialPage?: string;
  initialCountry?: string;
}) {
  const queryClient = useQueryClient();
  const [range, setRange] =
    useState<SearchPerformanceDateRange>("last_28_days");
  const [device, setDevice] = useState<SearchPerformanceDevice | typeof ALL>(
    ALL,
  );
  const [country, setCountry] = useState<string>(initialCountry ?? "irn");
  const [showFilters, setShowFilters] = useState(false);
  const [pageRegex, setPageRegex] = useState<PageRegexFilter>();
  const [focusedPage, setFocusedPage] = useState(() =>
    initialPage ? exactPageFocus(initialPage) : undefined,
  );
  const [regexDraft, setRegexDraft] = useState<PageRegexFilter>({
    operator: "includingRegex",
    expression: "",
  });
  const [view, setView] = useState<"results" | "queries" | "priorities">(
    "results",
  );
  const [tab, setTab] = useState<Tab>(focusedPage ? "changes" : "striking");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(
    SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE,
  );

  const activePageRegex = focusedPage?.filter ?? pageRegex;
  const filterInput = buildFilterInput(range, device, country, activePageRegex);

  const reportQuery = useQuery({
    queryKey: ["searchPerformance", projectId, filterInput],
    queryFn: () =>
      getSearchPerformanceReport({ data: { projectId, ...filterInput } }),
  });
  const report = reportQuery.data;
  const allowPriorities =
    !focusedPage && (country === ALL || country === "irn");
  const active =
    !report?.connected ||
    !report.hasCurrentData ||
    (view === "priorities" && !allowPriorities)
      ? "results"
      : view;
  const countries = report?.connected ? report.countries : [];
  const hasActiveFilters =
    range !== "last_28_days" ||
    device !== ALL ||
    country !== "irn" ||
    Boolean(activePageRegex);
  const suggestionsQuery = useQuery({
    ...tableQueryOptions(
      projectId,
      "page",
      1,
      100,
      buildFilterInput(range, device, country, undefined),
    ),
    enabled:
      showFilters && (report?.connected === true || Boolean(activePageRegex)),
    staleTime: 5 * 60 * 1000,
  });
  const suggestions = suggestionsQuery.data?.connected
    ? pagePathSuggestions(suggestionsQuery.data.rows)
    : [];
  const comparisonDimension = focusedPage ? "query" : "page";
  const changesQuery = useQuery({
    queryKey: [
      "searchPerformanceChanges",
      projectId,
      comparisonDimension,
      filterInput,
    ],
    queryFn: () =>
      getSearchPerformanceChanges({
        data: { projectId, ...filterInput, dimension: comparisonDimension },
      }),
    enabled: report?.connected === true && tab === "changes",
  });
  const changes = changesQuery.data;
  const isTableTab = tab === "queries" || tab === "pages";
  const dimension = tabDimension(tab);
  const tableQuery = useQuery({
    ...tableQueryOptions(projectId, dimension, page, pageSize, filterInput),
    enabled: report?.connected === true && isTableTab,
  });
  const tableData = tableQuery.data;
  const tableRows = tableData?.connected ? tableData.rows : [];
  const hasNextPage = tableData?.connected ? tableData.hasNextPage : false;
  const exportDisabled =
    tab === "changes"
      ? !changes?.connected ||
        !Object.values(changes.groups).some(
          (rows) => Array.isArray(rows) && rows.length,
        )
      : isTableTab
        ? !tableRows.length
        : !report?.connected || !report.strikingDistance.length;

  // Warm the Queries tab (first page) as soon as the report connects so the tab
  // opens instantly instead of showing a spinner. Free first-party GSC data.
  useEffect(() => {
    if (report?.connected !== true || tab !== "striking") return;
    void queryClient.prefetchQuery(
      tableQueryOptions(
        projectId,
        "query",
        1,
        SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE,
        buildFilterInput(range, device, country, activePageRegex),
      ),
    );
  }, [
    report?.connected,
    projectId,
    range,
    device,
    country,
    activePageRegex,
    queryClient,
    tab,
  ]);

  const selectTab = (next: Tab) => {
    setView("results");
    setTab(next);
    setPage(1);
  };

  const applyPageRegex = (filter: PageRegexFilter) => {
    setRegexDraft(filter);
    setFocusedPage(undefined);
    setPageRegex(filter);
    selectTab("pages");
  };

  const clearPageFilter = () => {
    setPage(1);
    setPageRegex(undefined);
    setFocusedPage(undefined);
    setRegexDraft({ operator: "includingRegex", expression: "" });
  };

  const resetFilters = () => {
    setRange("last_28_days");
    setDevice(ALL);
    setCountry("irn");
    clearPageFilter();
  };

  const showPageChanges = () => {
    setFocusedPage(undefined);
    selectTab("changes");
  };

  const inspectPage = (url: string) => {
    const focus = exactPageFocus(url);
    if (!focus) {
      toast.error("نشانی این صفحه برای فیلتر سرچ کنسول طولانی است.");
      return;
    }
    setFocusedPage(focus);
    selectTab("changes");
  };

  const handleExport = async (target: ExportTarget) => {
    if (!report?.connected || exportDisabled) return;
    try {
      if (tab === "changes") {
        if (changes?.connected) exportSearchChanges(changes, target);
        return;
      }
      if (tab === "striking") {
        exportStriking(report, target);
        return;
      }
      const data = await exportSearchPerformanceTable({
        data: { projectId, dimension, ...filterInput },
      });
      exportDimensionRows(dimension, data.rows, report.range, target);
    } catch (error) {
      toast.error(getStandardErrorMessage(error, "دریافت خروجی انجام نشد."));
    }
  };

  return {
    projectId,
    active,
    setView,
    allowPriorities,
    range,
    setRange,
    device,
    setDevice,
    country,
    setCountry,
    showFilters,
    setShowFilters,
    pageRegex,
    focusedPage,
    regexDraft,
    setRegexDraft,
    tab,
    page,
    setPage,
    pageSize,
    setPageSize,
    filterInput,
    reportQuery,
    report,
    countries,
    hasActiveFilters,
    suggestionsQuery,
    suggestions,
    changesQuery,
    changes,
    dimension,
    tableQuery,
    tableData,
    tableRows,
    hasNextPage,
    exportDisabled,
    selectTab,
    applyPageRegex,
    clearPageFilter,
    resetFilters,
    showPageChanges,
    inspectPage,
    handleExport,
  };
}
export type PerformanceState = ReturnType<typeof usePerformanceReport>;
export {
  ALL,
  DEVICE_LABELS,
  DEVICE_OPTIONS,
  RANGE_OPTIONS,
  isDateRange,
  isDevice,
};
