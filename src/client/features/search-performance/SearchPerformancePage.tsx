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
import {
  DimensionTable,
  exportDimensionRows,
  exportStriking,
  StrikingDistanceTable,
  TabButton,
  TotalsCards,
  type ExportTarget,
  type Tab,
} from "@/client/features/search-performance/SearchPerformanceParts";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  exportSearchPerformanceTable,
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

export function SearchPerformancePage({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [range, setRange] =
    useState<SearchPerformanceDateRange>("last_28_days");
  const [device, setDevice] = useState<SearchPerformanceDevice | typeof ALL>(
    ALL,
  );
  const [country, setCountry] = useState<string>("irn");
  const [pageRegex, setPageRegex] = useState<PageRegexFilter>();
  const [regexDraft, setRegexDraft] = useState<PageRegexFilter>({
    operator: "includingRegex",
    expression: "",
  });
  const [tab, setTab] = useState<Tab>("striking");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(
    SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE,
  );

  // Any change to the query set (tab, filters, page size) restarts at page 1.
  useEffect(() => {
    setPage(1);
  }, [tab, range, device, country, pageSize]);

  const filterInput = buildFilterInput(range, device, country, pageRegex);

  const reportQuery = useQuery({
    queryKey: ["searchPerformance", projectId, filterInput],
    queryFn: () =>
      getSearchPerformanceReport({ data: { projectId, ...filterInput } }),
  });
  const report = reportQuery.data;

  const isTableTab = tab === "queries" || tab === "pages";
  const dimension = tabDimension(tab);
  const tableQuery = useQuery({
    ...tableQueryOptions(projectId, dimension, page, pageSize, filterInput),
    enabled: report?.connected === true && isTableTab,
  });
  const tableData = tableQuery.data;
  const tableRows = tableData?.connected ? tableData.rows : [];
  const hasNextPage = tableData?.connected ? tableData.hasNextPage : false;

  // Warm the Queries tab (first page) as soon as the report connects so the tab
  // opens instantly instead of showing a spinner. Free first-party GSC data.
  useEffect(() => {
    if (report?.connected !== true) return;
    void queryClient.prefetchQuery(
      tableQueryOptions(
        projectId,
        "query",
        1,
        SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE,
        buildFilterInput(range, device, country, pageRegex),
      ),
    );
  }, [
    report?.connected,
    projectId,
    range,
    device,
    country,
    pageRegex,
    queryClient,
  ]);

  const handleExport = async (target: ExportTarget) => {
    if (!report?.connected) return;
    try {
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
    <div className="px-4 py-4 pb-24 overflow-auto md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="flex flex-col gap-3 rounded-box border border-base-300 bg-base-200/50 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
          <div>
            <h1 className="text-2xl leading-relaxed font-bold">
              عملکرد جست‌وجو
            </h1>
            <p className="mt-1 text-sm leading-7 text-base-content/75">
              کلیک‌ها، نمایش‌ها، نرخ کلیک و میانگین جایگاه سایت را از سرچ کنسول
              گوگل ببینید.
            </p>
          </div>
          {report?.connected ? (
            <Link
              to="/p/$projectId/settings/integrations"
              params={{ projectId }}
              className="btn btn-outline btn-primary min-h-11 shrink-0 self-start gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 sm:mt-1"
            >
              <Settings2 className="size-4" aria-hidden="true" />
              تغییر سایت متصل
            </Link>
          ) : null}
        </header>

        <form
          aria-label="تحلیل گروه صفحات با Regex"
          className="space-y-3 rounded-box border border-base-300 bg-base-100 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const expression = regexDraft.expression.trim();
            if (!expression) return;
            setPage(1);
            setTab("pages");
            setPageRegex({ ...regexDraft, expression });
          }}
        >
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
                placeholder="/services(/|$)"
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
            الگو روی نشانی کامل صفحه با قواعد RE2 گوگل اعمال می‌شود. برای
            گروه‌بندی مسیرها می‌توانید از این نمونه‌ها استفاده کنید.
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              ["صفحات خدمات", "/services(/|$|[?#])"],
              ["مقالات وبلاگ", "/blog(/|$|[?#])"],
              ["خدمات یا وبلاگ", "/(services|blog)(/|$|[?#])"],
            ].map(([label, expression]) => (
              <button
                key={expression}
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  setRegexDraft({ operator: "includingRegex", expression })
                }
              >
                {label}
              </button>
            ))}
          </div>
          {pageRegex && (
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
                onClick={() => {
                  setPage(1);
                  setPageRegex(undefined);
                  setRegexDraft({ operator: "includingRegex", expression: "" });
                }}
              >
                پاک کردن فیلتر
              </button>
            </div>
          )}
        </form>

        {reportQuery.isPending ? (
          <SearchPerformanceLoadingState />
        ) : reportQuery.isError ? (
          <div className="alert alert-error">
            <span className="text-sm">
              {getStandardErrorMessage(reportQuery.error)}
            </span>
          </div>
        ) : report &&
          "invalidPageRegex" in report &&
          report.invalidPageRegex ? (
          <p role="alert" className="alert alert-error text-sm">
            گوگل این الگوی Regex را نپذیرفت. ساختار RE2 را بررسی کنید یا یکی از
            نمونه‌های بالا را امتحان کنید.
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
            {report.pageRegex && (
              <p className="text-sm leading-7 text-base-content/70">
                اعداد هر دو دوره بر اساس URLهای این گروه محاسبه شده‌اند.
                {report.totals.impressions === 0 &&
                  " گوگل برای این گروه و فیلترهای کشور و دستگاه در بازهٔ فعلی نمایشی گزارش نکرده است."}
              </p>
            )}
            <div className="rounded-box border border-base-300 bg-base-100">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-box border-b border-base-300 bg-base-200/50 px-3 py-3 sm:px-4">
                <div
                  role="tablist"
                  aria-label="نوع گزارش"
                  className="tabs tabs-border min-w-0 max-w-full"
                >
                  <TabButton
                    active={tab === "striking"}
                    onClick={() => setTab("striking")}
                    label={`فرصت‌های رتبه (${report.strikingDistance.length.toLocaleString("fa-IR")})`}
                  />
                  <TabButton
                    active={tab === "queries"}
                    onClick={() => setTab("queries")}
                    label="عبارت‌ها"
                  />
                  <TabButton
                    active={tab === "pages"}
                    onClick={() => setTab("pages")}
                    label="صفحه‌ها"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {reportQuery.isFetching && !reportQuery.isPending ? (
                    <Loader2 className="size-4 animate-spin text-base-content/40" />
                  ) : null}
                  <select
                    className="select select-bordered select-sm min-h-10 w-32"
                    value={device}
                    onChange={(event) => {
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
                  <select
                    className="select select-bordered select-sm min-h-10 w-32"
                    value={country}
                    onChange={(event) => setCountry(event.target.value)}
                    aria-label="فیلتر کشور"
                  >
                    <option value={ALL}>همه کشورها</option>
                    <option value="irn">ایران</option>
                    {country !== ALL &&
                      country !== "irn" &&
                      !report.countries.some((row) => row.key === country) && (
                        <option value={country}>{country.toUpperCase()}</option>
                      )}
                    {report.countries
                      .filter((row) => row.key !== "irn")
                      .map((row) => (
                        <option key={row.key} value={row.key}>
                          {row.key.toUpperCase()}
                        </option>
                      ))}
                  </select>
                  <select
                    className="select select-bordered select-sm min-h-10 w-32"
                    value={range}
                    onChange={(event) => {
                      if (isDateRange(event.target.value)) {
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
                  <TableExportMenu
                    buttonClassName="btn btn-sm min-h-10 gap-1"
                    actions={[
                      {
                        label: "خروجی به گوگل شیت",
                        icon: <Sheet className="size-4" />,
                        onClick: () => void handleExport("sheets"),
                      },
                      {
                        label: "دریافت CSV",
                        icon: <Download className="size-4" />,
                        onClick: () => void handleExport("csv"),
                      },
                    ]}
                  />
                </div>
              </div>

              {tab === "striking" ? (
                <StrikingDistanceTable
                  projectId={projectId}
                  rows={report.strikingDistance}
                />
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
                    <DimensionTable
                      rows={tableRows}
                      keyLabel={tab === "queries" ? "عبارت" : "صفحه"}
                    />
                  </div>
                  <TablePagination
                    page={page}
                    pageSize={pageSize}
                    pageSizes={SEARCH_PERFORMANCE_PAGE_SIZES}
                    totalCount={null}
                    hasNextPage={hasNextPage}
                    isLoading={tableQuery.isFetching}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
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
