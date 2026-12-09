import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import {
  AppDataTable,
  useAppTable,
  useSelectionAnchor,
} from "@/client/components/table/AppDataTable";
import {
  TableBulkActionBar,
  TableBulkActionButton,
} from "@/client/components/table/TableBulkActionBar";
import { TablePagination } from "@/client/components/table/TablePagination";
import {
  buildDimensionColumns,
  buildStrikingColumns,
  formatCount,
  formatCtr,
  formatPosition,
  type SearchChangesReport,
  type Report,
  type SearchPerformanceTableRow,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import {
  buildCsv,
  downloadCsv,
  normalizeExportValue,
  type CsvValue,
} from "@/client/lib/csv";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { exportTableToSheets } from "@/client/lib/exportToSheets";
import { captureClientEvent } from "@/client/lib/posthog";
import {
  SEARCH_PERFORMANCE_PAGE_SIZES,
  type SearchPerformanceTableDimension,
} from "@/types/schemas/search-performance";
import { saveKeywords } from "@/serverFunctions/keywords";

export type Tab = "striking" | "queries" | "pages" | "changes";
export type ExportTarget = "csv" | "sheets";

type ExportTable = { filename: string; headers: string[]; rows: CsvValue[][] };

function strikingExportTable(report: Report): ExportTable {
  const stamp = `${report.range.startDate}-to-${report.range.endDate}`;
  return {
    filename: `search-performance-striking-distance-${stamp}.csv`,
    headers: ["عبارت", "صفحه", "نمایش‌ها", "کلیک‌ها", "رتبه"],
    rows: report.strikingDistance.map((row) => [
      row.query,
      row.page,
      row.impressions,
      row.clicks,
      row.position,
    ]),
  };
}

function dimensionExportTable(
  dimension: SearchPerformanceTableDimension,
  rows: SearchPerformanceTableRow[],
  stamp: string,
): ExportTable {
  const isPage = dimension === "page";
  return {
    filename: `search-performance-${isPage ? "pages" : "queries"}-${stamp}.csv`,
    headers: [isPage ? "صفحه" : "عبارت", "کلیک‌ها", "نمایش‌ها", "CTR", "رتبه"],
    rows: rows.map((row) => [
      row.key,
      row.clicks,
      row.impressions,
      row.ctr,
      row.position,
    ]),
  };
}

function runExport(table: ExportTable, target: ExportTarget): void {
  if (target === "csv") {
    downloadCsv(table.filename, buildCsv(table.headers, table.rows));
    captureClientEvent("data:export", {
      source_feature: "search_performance",
      result_count: table.rows.length,
    });
    return;
  }
  void exportTableToSheets({
    headers: table.headers,
    rows: table.rows,
    feature: "search_performance",
  });
}

export function exportStriking(report: Report, target: ExportTarget): void {
  runExport(strikingExportTable(report), target);
}

export function exportSearchChanges(
  report: SearchChangesReport,
  target: ExportTarget,
): void {
  const { current, previous } = report.periods;
  const period = (range: typeof current) =>
    `${range.startDate} تا ${range.endDate}`;
  const changes = [
    ...report.groups.losses,
    ...report.groups.gains,
    ...report.groups.onePeriod,
  ];
  const toPercent = (rate: number) => Math.round(rate * 10_000) / 100;
  runExport(
    {
      filename: `search-performance-${report.dimension}-changes-${current.startDate}-to-${current.endDate}.csv`,
      headers: [
        report.dimension === "page" ? "صفحه" : "عبارت",
        "تغییر کلیک",
        "کلیک قبل",
        "کلیک فعلی",
        "نمایش قبل",
        "نمایش فعلی",
        "نرخ کلیک قبل (٪)",
        "نرخ کلیک فعلی (٪)",
        "جایگاه قبل",
        "جایگاه فعلی",
        "دورهٔ قبل",
        "دورهٔ فعلی",
      ],
      rows: changes.map((row) => [
        row.key,
        row.clickChange,
        row.previous?.clicks,
        row.current?.clicks,
        row.previous?.impressions,
        row.current?.impressions,
        row.previous?.impressions ? toPercent(row.previous.ctr) : null,
        row.current?.impressions ? toPercent(row.current.ctr) : null,
        row.previous?.position || null,
        row.current?.position || null,
        period(previous),
        period(current),
      ]),
    },
    target,
  );
}

/** Export the full queries/pages dataset (fetched separately, not the visible
 *  page) so pagination never truncates a download. */
export function exportDimensionRows(
  dimension: SearchPerformanceTableDimension,
  rows: SearchPerformanceTableRow[],
  range: Report["range"],
  target: ExportTarget,
): void {
  const stamp = `${range.startDate}-to-${range.endDate}`;
  runExport(dimensionExportTable(dimension, rows, stamp), target);
}

export function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={`tab min-h-10 px-2 text-sm sm:px-3 ${active ? "tab-active font-bold" : ""}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

type Delta = { text: string; improved: boolean } | null;

function percentDelta(current: number, previous: number): Delta {
  if (previous <= 0) return null;
  const change = (current - previous) / previous;
  const pct = (change * 100).toFixed(1);
  return { text: `${change >= 0 ? "+" : ""}${pct}%`, improved: change >= 0 };
}

/** Position falls as rankings improve, so the delta is inverted. */
function positionDelta(current: number, previous: number): Delta {
  if (previous <= 0 || current <= 0) return null;
  const change = previous - current;
  return {
    text: `${change >= 0 ? "+" : ""}${change.toFixed(1)}`,
    improved: change >= 0,
  };
}

export function TotalsCards({ report }: { report: Report }) {
  const { totals, prevTotals, range, hasCurrentData, hasPreviousData } = report;
  const deltaTitle = `تغییر نسبت به دورهٔ قبل (${range.prevStartDate} تا ${range.prevEndDate})`;
  const comparable = hasCurrentData && hasPreviousData;
  const comparableRates =
    comparable && totals.impressions > 0 && prevTotals.impressions > 0;
  const ctrChange = ((totals.ctr - prevTotals.ctr) * 100).toFixed(2);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <TotalCard
        label="کلیک‌ها"
        value={hasCurrentData ? formatCount(totals.clicks) : "—"}
        delta={
          comparable ? percentDelta(totals.clicks, prevTotals.clicks) : null
        }
        deltaTitle={deltaTitle}
      />
      <TotalCard
        label="نمایش‌ها"
        value={hasCurrentData ? formatCount(totals.impressions) : "—"}
        delta={
          comparable
            ? percentDelta(totals.impressions, prevTotals.impressions)
            : null
        }
        deltaTitle={deltaTitle}
      />
      <TotalCard
        label="نرخ کلیک"
        value={totals.impressions > 0 ? formatCtr(totals.ctr) : "—"}
        delta={
          comparableRates
            ? {
                text: `${Number(ctrChange) > 0 ? "+" : ""}${ctrChange} pp`,
                improved: Number(ctrChange) >= 0,
              }
            : null
        }
        deltaTitle={`${deltaTitle} بر حسب واحد درصد`}
      />
      <TotalCard
        label="میانگین رتبه"
        value={totals.position > 0 ? formatPosition(totals.position) : "—"}
        delta={
          comparableRates
            ? positionDelta(totals.position, prevTotals.position)
            : null
        }
        deltaTitle={deltaTitle}
      />
    </div>
  );
}

function TotalCard({
  label,
  value,
  delta,
  deltaTitle,
}: {
  label: string;
  value: string;
  delta: Delta;
  deltaTitle: string;
}) {
  return (
    <div className="min-w-0 rounded-box border border-base-300 bg-base-100 p-3 sm:p-4">
      <div className="text-xs leading-6 text-base-content/75">{label}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <bdi dir="ltr" className="text-xl font-bold tabular-nums sm:text-2xl">
          {value}
        </bdi>
        {delta ? (
          <span
            dir="ltr"
            className={`rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${delta.improved ? "bg-success/10 text-base-content" : "bg-error/10 text-base-content"}`}
            title={deltaTitle}
          >
            {delta.text}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function DimensionTable({
  rows,
  keyLabel,
}: {
  rows: SearchPerformanceTableRow[];
  keyLabel: string;
}) {
  const columns = useMemo(() => buildDimensionColumns(keyLabel), [keyLabel]);
  const table = useAppTable({
    data: rows,
    columns,
    withSorting: true,
    initialState: { sorting: [{ id: "clicks", desc: true }] },
  });
  return (
    <AppDataTable
      table={table}
      className="table table-zebra table-sm"
      wrapperClassName="overflow-x-auto"
      empty={
        <p className="p-6 text-sm text-base-content/60">
          هنوز داده‌ای برای این بازه ثبت نشده است. داده‌های سرچ کنسول با چند روز
          تأخیر می‌رسند.
        </p>
      }
    />
  );
}

export function StrikingDistanceTable({
  projectId,
  rows,
}: {
  projectId: string;
  rows: Report["strikingDistance"];
}) {
  const queryClient = useQueryClient();
  const anchorRef = useSelectionAnchor();
  const [rowSelection, setRowSelection] = useState({});
  const columns = useMemo(() => buildStrikingColumns(anchorRef), [anchorRef]);
  const table = useAppTable({
    data: rows,
    columns,
    withSorting: true,
    withPagination: true,
    enableRowSelection: true,
    state: { rowSelection },
    onRowSelectionChange: setRowSelection,
    getRowId: (row) => `${row.query}::${row.page}`,
    initialState: {
      sorting: [{ id: "impressions", desc: true }],
      // All rows are already loaded; paginate client-side to keep the table
      // short. 50/page by default.
      pagination: { pageIndex: 0, pageSize: 50 },
    },
  });
  const pagination = table.getState().pagination;

  // Rows are query x page; saving/copying dedupes to the query strings.
  const selectedQueries = Array.from(
    new Set(table.getSelectedRowModel().rows.map((row) => row.original.query)),
  );

  const copyKeywords = async () => {
    try {
      // Sanitize against spreadsheet formula injection: GSC query strings are
      // untrusted and may begin with =, +, -, @, etc. See @/client/lib/csv.
      const text = selectedQueries
        .map((query) => normalizeExportValue(query))
        .join("\n");
      await navigator.clipboard.writeText(text);
      toast.success(
        `Copied ${selectedQueries.length} ${selectedQueries.length === 1 ? "keyword" : "keywords"}`,
      );
    } catch {
      toast.error("کپی در حافظهٔ موقت ناموفق بود");
    }
  };

  const save = useMutation({
    mutationFn: (keywords: string[]) =>
      saveKeywords({ data: { projectId, keywords } }),
    onSuccess: (_result, keywords) => {
      captureClientEvent("keyword:save", {
        source_feature: "search_performance",
        keyword_count: keywords.length,
      });
      void queryClient.invalidateQueries({
        queryKey: ["savedKeywords", projectId],
      });
      toast.success(
        `Saved ${keywords.length} ${keywords.length === 1 ? "keyword" : "keywords"}`,
      );
      setRowSelection({});
    },
    onError: (error) => {
      toast.error(
        getStandardErrorMessage(error, "ذخیرهٔ کلمات کلیدی ناموفق بود"),
      );
    },
  });

  if (rows.length === 0) {
    return (
      <p className="p-6 text-sm text-base-content/60">
        در این بازه عبارتی با رتبهٔ ۵ تا ۲۰ ثبت نشده است.
      </p>
    );
  }

  return (
    <>
      <div className="p-4">
        <p className="mb-3 text-sm text-base-content/60">
          عبارت‌های رتبهٔ ۵ تا ۲۰ بر اساس تعداد نمایش مرتب شده‌اند. صفحهٔ مرتبط
          هر عبارت را برای بهبود رتبه بررسی کنید.
        </p>
        <AppDataTable
          table={table}
          className="table table-zebra table-sm"
          wrapperClassName="overflow-x-auto"
        />
      </div>
      <TablePagination
        page={pagination.pageIndex + 1}
        pageSize={pagination.pageSize}
        pageSizes={SEARCH_PERFORMANCE_PAGE_SIZES}
        totalCount={rows.length}
        hasNextPage={table.getCanNextPage()}
        isLoading={false}
        onPageChange={(nextPage) => table.setPageIndex(nextPage - 1)}
        onPageSizeChange={(nextSize) => table.setPageSize(nextSize)}
      />
      <TableBulkActionBar
        selectedCount={selectedQueries.length}
        selectedLabel={selectedQueries.length === 1 ? "query" : "queries"}
        onClear={() => setRowSelection({})}
        actions={
          <div className="flex items-center gap-1 px-1.5">
            <TableBulkActionButton
              icon={<Copy className="size-3.5" />}
              onClick={() => void copyKeywords()}
            >
              کپی کلمات کلیدی
            </TableBulkActionButton>
            <TableBulkActionButton
              icon={
                save.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )
              }
              onClick={() => save.mutate(selectedQueries)}
              disabled={save.isPending}
            >
              ذخیرهٔ کلمات کلیدی
            </TableBulkActionButton>
          </div>
        }
      />
    </>
  );
}
