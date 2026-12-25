import { QueryInsights } from "./QueryInsights";
import { SearchAlerts } from "@/client/features/search-performance/SearchAlerts";
import { SearchPagePriorities } from "./SearchPagePriorities";
import { ExternalUrlCell } from "@/client/components/table/url";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, Settings2, Sheet } from "lucide-react";
import { toast } from "sonner";
import { formatPersianDate } from "@/shared/format";
import { TableExportMenu } from "@/client/components/table/TableBulkActionBar";
import { TablePagination } from "@/client/components/table/TablePagination";
import { SearchConsoleConnectionCard } from "@/client/features/gsc/SearchConsoleConnectionCard";
import { SearchPerformanceLoadingState } from "@/client/features/search-performance/SearchPerformanceLoadingState";
import { SearchPerformanceChanges } from "@/client/features/search-performance/SearchPerformanceChanges";
import {
  DimensionTable,
  exportDimensionRows,
  exportSearchChanges,
  exportStriking,
  StrikingDistanceTable,
  TabButton,
  TotalsCards,
  type ExportTarget,
  type Tab,
} from "@/client/features/search-performance/SearchPerformanceParts";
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
  SEARCH_PERFORMANCE_PAGE_SIZES,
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

export function SearchPerformancePage({
  projectId,
  initialPage,
}: {
  projectId: string;
  initialPage?: string;
}) {
  const queryClient = useQueryClient();
  const [range, setRange] =
    useState<SearchPerformanceDateRange>("last_28_days");
  const [device, setDevice] = useState<SearchPerformanceDevice | typeof ALL>(
    ALL,
  );
  const [country, setCountry] = useState<string>("irn");
  const [showFilters, setShowFilters] = useState(false);
  const [pageRegex, setPageRegex] = useState<PageRegexFilter>();
  const [focusedPage, setFocusedPage] = useState(() =>
    initialPage ? exactPageFocus(initialPage) : undefined,
  );
  const [regexDraft, setRegexDraft] = useState<PageRegexFilter>({
    operator: "includingRegex",
    expression: "",
  });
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
    enabled: report?.connected === true || Boolean(activePageRegex),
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
        !Object.values(changes.groups).some((rows) => rows.length)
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

  return (
    <div className="px-4 py-4 pb-24 overflow-auto md:px-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold sm:text-2xl">عملکرد جست‌وجو</h1>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-outline btn-sm min-h-11 md:hidden"
              aria-expanded={showFilters}
              aria-controls="search-performance-filters"
              onClick={() => setShowFilters((visible) => !visible)}
            >
              {showFilters
                ? "بستن فیلترها"
                : hasActiveFilters
                  ? "فیلترها · فعال"
                  : "فیلترها"}
            </button>
            {report?.connected && (
              <Link
                to="/p/$projectId/settings/integrations"
                params={{ projectId }}
                aria-label="تغییر سایت متصل"
                className="btn btn-ghost btn-sm min-h-11"
              >
                <Settings2 className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">تغییر سایت متصل</span>
              </Link>
            )}
          </div>
        </header>
        {report?.connected && <SearchAlerts projectId={projectId} />}

        <div
          id="search-performance-filters"
          className={showFilters ? "space-y-4" : "hidden space-y-4 md:block"}
        >
          <section
            aria-label="فیلترهای گزارش"
            className="flex flex-col gap-3 rounded-box border border-base-300 bg-base-100 p-4 sm:flex-row sm:flex-wrap sm:items-end"
          >
            <label className="grid gap-1 text-sm">
              دستگاه
              <select
                className="select select-bordered select-sm min-h-10 w-full sm:w-40"
                value={device}
                onChange={(event) => {
                  setPage(1);
                  setDevice(
                    isDevice(event.target.value) ? event.target.value : ALL,
                  );
                }}
                aria-label="فیلتر دستگاه"
              >
                <option value={ALL}>همه دستگاه‌ها</option>
                {DEVICE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              کشور
              <select
                className="select select-bordered select-sm min-h-10 w-full sm:w-40"
                value={country}
                onChange={(event) => {
                  setPage(1);
                  setCountry(event.target.value);
                }}
                aria-label="فیلتر کشور"
              >
                <option value={ALL}>همه کشورها</option>
                <option value="irn">ایران</option>
                {country !== ALL &&
                  country !== "irn" &&
                  !countries.some((row) => row.key === country) && (
                    <option value={country}>{country.toUpperCase()}</option>
                  )}
                {countries
                  .filter((row) => row.key !== "irn")
                  .map((row) => (
                    <option key={row.key} value={row.key}>
                      {row.key.toUpperCase()}
                    </option>
                  ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              بازه زمانی
              <select
                className="select select-bordered select-sm min-h-10 w-full sm:w-40"
                value={range}
                onChange={(event) => {
                  if (isDateRange(event.target.value)) {
                    setPage(1);
                    setRange(event.target.value);
                  }
                }}
                aria-label="بازه زمانی"
              >
                {RANGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-ghost btn-sm min-h-10"
                onClick={resetFilters}
              >
                بازنشانی همهٔ فیلترها
              </button>
            )}
            {reportQuery.isFetching && (
              <span role="status" className="text-sm text-base-content/70">
                در حال به‌روزرسانی گزارش…
              </span>
            )}
          </section>

          <form
            aria-label="تحلیل گروه صفحات با Regex"
            className="space-y-3 rounded-box border border-base-300 bg-base-100 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const expression = regexDraft.expression.trim();
              if (!expression) return;
              applyPageRegex({ ...regexDraft, expression });
            }}
          >
            {suggestions.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  مسیرهای پیشنهادی از سرچ کنسول این سایت
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map(({ label, expression }) => (
                    <button
                      key={expression}
                      type="button"
                      className="btn btn-outline btn-sm h-auto min-h-8 max-w-full"
                      aria-pressed={
                        pageRegex?.expression === expression &&
                        pageRegex.operator === "includingRegex" &&
                        !focusedPage
                      }
                      onClick={() =>
                        applyPageRegex({
                          operator: "includingRegex",
                          expression,
                        })
                      }
                    >
                      <bdi dir="ltr" className="wrap-anywhere">
                        {label}
                      </bdi>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {suggestionsQuery.data?.connected && suggestions.length === 0 && (
              <p className="text-sm text-base-content/70">
                در این گزارش مسیر مشترکی پیدا نشد.
              </p>
            )}
            <div className="grid items-end gap-3 md:grid-cols-[auto_minmax(0,1fr)_auto]">
              <label className="grid gap-1 text-sm">
                نوع تطبیق
                <select
                  className="select select-bordered w-full"
                  value={regexDraft.operator}
                  onChange={(event) =>
                    setRegexDraft({
                      ...regexDraft,
                      operator:
                        event.target.value === "excludingRegex"
                          ? "excludingRegex"
                          : "includingRegex",
                    })
                  }
                >
                  <option value="includingRegex">فقط URLهای مطابق الگو</option>
                  <option value="excludingRegex">حذف URLهای مطابق الگو</option>
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-sm">
                الگوی Regex نشانی صفحات
                <input
                  dir="ltr"
                  className="input input-bordered w-full font-mono"
                  maxLength={PAGE_REGEX_MAX_LENGTH}
                  value={regexDraft.expression}
                  onChange={(event) =>
                    setRegexDraft({
                      ...regexDraft,
                      expression: event.target.value,
                    })
                  }
                  aria-describedby="page-regex-help"
                  spellCheck={false}
                  autoComplete="off"
                />
              </label>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!regexDraft.expression.trim()}
              >
                اعمال فیلتر
              </button>
            </div>
            <p
              id="page-regex-help"
              className="text-xs leading-6 text-base-content/70"
            >
              الگوی RE2 روی نشانی کامل صفحه اعمال می‌شود.
            </p>
            {pageRegex && !focusedPage && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-base-200 p-2 text-sm">
                <span>
                  {pageRegex.operator === "includingRegex"
                    ? "فقط نشانی‌های مطابق"
                    : "با حذف نشانی‌های مطابق"}
                </span>
                <code dir="ltr" className="min-w-0 wrap-anywhere">
                  {pageRegex.expression}
                </code>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={clearPageFilter}
                >
                  پاک کردن فیلتر
                </button>
                {tab === "pages" && (
                  <span role="status">
                    {reportQuery.isPending ||
                    (report?.connected && tableQuery.isPending) ? (
                      "در حال دریافت صفحه‌ها…"
                    ) : tableData?.connected && tableRows.length > 0 ? (
                      <a
                        className="link link-primary"
                        href="#search-performance-results"
                      >
                        دیدن صفحه‌های فیلترشده
                      </a>
                    ) : tableData?.connected ? (
                      "هیچ صفحه‌ای با این الگو و فیلترهای فعلی پیدا نشد."
                    ) : null}
                  </span>
                )}
              </div>
            )}
          </form>
        </div>

        {focusedPage && (
          <div
            className="flex flex-wrap items-center gap-2 rounded-lg bg-base-200 p-3 text-sm"
            role="status"
          >
            <span className="font-medium">عبارت‌های یک صفحه</span>
            <ExternalUrlCell value={focusedPage.url} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={showPageChanges}
            >
              بازگشت به تغییرات صفحات
            </button>
          </div>
        )}

        {reportQuery.isPending ? (
          <SearchPerformanceLoadingState />
        ) : reportQuery.isError ? (
          <div className="alert alert-error">
            <span className="text-sm">
              {getStandardErrorMessage(reportQuery.error)}
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => void reportQuery.refetch()}
            >
              دریافت دوبارهٔ گزارش
            </button>
          </div>
        ) : report &&
          "invalidPageRegex" in report &&
          report.invalidPageRegex ? (
          <p role="alert" className="alert alert-error text-sm">
            گوگل الگو را نپذیرفت. ساختار RE2 را بررسی کنید.
          </p>
        ) : !report?.connected ? (
          <div className="max-w-2xl">
            <SearchConsoleConnectionCard projectId={projectId} />
          </div>
        ) : (
          <>
            <p className="text-sm text-base-content/65">
              بازهٔ گزارش{" "}
              <time dateTime={report.range.startDate}>
                {formatPersianDate(report.range.startDate)}
              </time>
              {" تا "}
              <time dateTime={report.range.endDate}>
                {formatPersianDate(report.range.endDate)}
              </time>
              {" · دورهٔ مقایسه "}
              <time dateTime={report.range.prevStartDate}>
                {formatPersianDate(report.range.prevStartDate)}
              </time>
              {" تا "}
              <time dateTime={report.range.prevEndDate}>
                {formatPersianDate(report.range.prevEndDate)}
              </time>
            </p>
            <TotalsCards report={report} />
            {report.hasCurrentData && (
              <QueryInsights
                key={JSON.stringify([projectId, filterInput])}
                projectId={projectId}
                filters={filterInput}
                onInspect={inspectPage}
              />
            )}
            {report.hasCurrentData && !focusedPage && (
              <SearchPagePriorities
                projectId={projectId}
                filters={filterInput}
                onInspect={inspectPage}
              />
            )}
            <p className="text-sm leading-7 text-base-content/70">
              دادهٔ نهایی جست‌وجوی وب ·{" "}
              {country === ALL
                ? "همه کشورها"
                : country === "irn"
                  ? "ایران"
                  : country.toUpperCase()}{" "}
              · {device === ALL ? "همه دستگاه‌ها" : DEVICE_LABELS[device]}
              {" · "}تغییر نرخ کلیک به واحد درصد نمایش داده می‌شود.
            </p>
            {report.pageRegex && (
              <p className="text-sm leading-7 text-base-content/70">
                {focusedPage
                  ? "آمار هر دو دوره برای همین URL است."
                  : "آمار هر دو دوره برای نشانی‌های همین گروه است."}
              </p>
            )}
            {(!report.hasCurrentData || !report.hasPreviousData) && (
              <p className="text-sm leading-7 text-base-content/70">
                دادهٔ نهایی برای مقایسه کافی نیست. بازه یا فیلترها را بررسی
                کنید.
              </p>
            )}
            <div
              id="search-performance-results"
              className="scroll-mt-4 rounded-box border border-base-300 bg-base-100"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-box border-b border-base-300 bg-base-200/50 px-3 py-3 sm:px-4">
                <div
                  role="tablist"
                  aria-label="نوع گزارش"
                  className="tabs tabs-border grid w-full min-w-0 grid-cols-2 sm:flex sm:w-auto"
                >
                  <TabButton
                    active={tab === "changes"}
                    onClick={() => selectTab("changes")}
                    label={focusedPage ? "تغییرات عبارت‌ها" : "تغییرات صفحات"}
                  />
                  <TabButton
                    active={tab === "striking"}
                    onClick={() => selectTab("striking")}
                    label={`فرصت‌های رتبه (${report.strikingDistance.length.toLocaleString("fa-IR")})`}
                  />
                  <TabButton
                    active={tab === "queries"}
                    onClick={() => selectTab("queries")}
                    label="عبارت‌ها"
                  />
                  <TabButton
                    active={tab === "pages"}
                    onClick={() => selectTab("pages")}
                    label="صفحه‌ها"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {reportQuery.isFetching && !reportQuery.isPending ? (
                    <Loader2 className="size-4 animate-spin text-base-content/40" />
                  ) : null}
                  <TableExportMenu
                    buttonClassName="btn btn-sm min-h-10 gap-1"
                    actions={[
                      {
                        label: "خروجی به گوگل شیت",
                        icon: <Sheet className="size-4" />,
                        onClick: () => void handleExport("sheets"),
                        disabled: exportDisabled,
                      },
                      {
                        label: "دریافت CSV",
                        icon: <Download className="size-4" />,
                        onClick: () => void handleExport("csv"),
                        disabled: exportDisabled,
                      },
                    ]}
                  />
                </div>
              </div>

              {tab === "changes" ? (
                changes?.connected ? (
                  <SearchPerformanceChanges
                    report={changes}
                    onInspectPage={inspectPage}
                  />
                ) : changesQuery.isPending ? (
                  <p role="status" className="p-4 text-sm">
                    در حال مقایسهٔ دو دوره…
                  </p>
                ) : (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center gap-2 p-4 text-sm"
                  >
                    <p>مقایسه دریافت نشد. اتصال سرچ کنسول را بررسی کنید.</p>
                    <button
                      className="btn btn-outline btn-sm"
                      type="button"
                      disabled={changesQuery.isFetching}
                      onClick={() => void changesQuery.refetch()}
                    >
                      دریافت دوباره
                    </button>
                  </div>
                )
              ) : tab === "striking" ? (
                <>
                  <p className="px-4 pt-3 text-sm text-base-content/70">
                    تا ۱۰۰ عبارت با میانگین جایگاه ۵ تا ۲۰ برای بهترین صفحهٔ
                    مشاهده‌شده
                  </p>
                  <StrikingDistanceTable
                    projectId={projectId}
                    rows={report.strikingDistance}
                  />
                </>
              ) : tableQuery.isPending ? (
                <div className="flex items-center gap-2 p-8 text-sm text-base-content/60">
                  <Loader2 className="size-4 animate-spin" /> در حال بارگذاری…
                </div>
              ) : tableQuery.isError ? (
                <div className="p-4">
                  <div className="alert alert-error">
                    <span className="text-sm">
                      {getStandardErrorMessage(tableQuery.error)}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="p-4">
                    {tab === "pages" &&
                    pageRegex &&
                    tableData?.connected &&
                    tableRows.length === 0 ? (
                      <p className="text-sm leading-7 text-base-content/70">
                        نشانی پیدا نشد. الگو، کشور یا بازه را تغییر دهید.
                      </p>
                    ) : (
                      <DimensionTable
                        rows={tableRows}
                        keyLabel={tab === "queries" ? "عبارت" : "صفحه"}
                      />
                    )}
                  </div>
                  {tableRows.length > 1 && (hasNextPage || page > 1) && (
                    <p className="px-4 pb-2 text-xs text-base-content/70">
                      مرتب‌سازی فقط برای ردیف‌های همین صفحه است.
                    </p>
                  )}
                  <TablePagination
                    page={page}
                    pageSize={pageSize}
                    pageSizes={SEARCH_PERFORMANCE_PAGE_SIZES}
                    totalCount={null}
                    hasNextPage={hasNextPage}
                    isLoading={tableQuery.isFetching}
                    onPageChange={setPage}
                    onPageSizeChange={(size) => {
                      setPage(1);
                      setPageSize(size);
                    }}
                  />
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
