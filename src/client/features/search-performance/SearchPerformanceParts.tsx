import { positionTrend } from "@/shared/searchViews";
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
  type Report,
  type SearchPerformanceTableRow,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import { normalizeExportValue } from "@/client/lib/csv";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import { SEARCH_PERFORMANCE_PAGE_SIZES } from "@/types/schemas/search-performance";
import { saveKeywords } from "@/serverFunctions/keywords";

export type Tab = "striking" | "queries" | "pages" | "changes";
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
  const pct = (change * 100).toLocaleString("fa", { maximumFractionDigits: 1 });
  return { text: `${change >= 0 ? "+" : ""}${pct}٪`, improved: change >= 0 };
}

function positionDelta(current: number, previous: number): Delta {
  const trend = positionTrend(previous, current);
  if (!trend) return null;
  return {
    text:
      trend.direction === "flat"
        ? "بدون تغییر"
        : trend.delta.toLocaleString("fa") +
          (trend.direction === "down" ? " افت" : " بهبود"),
    improved: trend.direction !== "down",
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
    <div className="grid grid-cols-2 gap-px rounded-2xl overflow-hidden border border-base-300 bg-base-300 lg:grid-cols-4">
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
                text: `${Number(ctrChange) > 0 ? "+" : ""}${Number(ctrChange).toLocaleString("fa", { maximumFractionDigits: 2 })} واحد درصد`,
                improved: Number(ctrChange) >= 0,
              }
            : null
        }
        deltaTitle={`${deltaTitle} بر حسب واحد درصد`}
      />
      <TotalCard
        label="میانگین جایگاه"
        previous={comparableRates ? prevTotals.position : undefined}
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
  previous,
}: {
  previous?: number;
  label: string;
  value: string;
  delta: Delta;
  deltaTitle: string;
}) {
  return (
    <div className="min-w-0 bg-base-100 p-3 sm:p-4">
      <div className="text-xs leading-6 text-base-content/75">{label}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <bdi
          dir="ltr"
          className="text-lg font-bold tabular-nums wrap-anywhere sm:text-2xl"
        >
          {value}
        </bdi>
        {delta ? (
          <span
            dir="auto"
            className={`rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${delta.improved ? "bg-success/10 text-base-content" : "bg-error/10 text-base-content"}`}
            title={deltaTitle}
          >
            {delta.text}
          </span>
        ) : null}
      </div>
      {!!previous && (
        <p className="text-xs text-base-content/75 mt-1">
          دورهٔ قبل{" "}
          {previous.toLocaleString("fa", { maximumFractionDigits: 1 })}
        </p>
      )}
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
          داده‌ای ثبت نشده است. سرچ کنسول چند روز تأخیر دارد.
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
          عبارت‌های رتبهٔ ۵ تا ۲۰ به ترتیب تعداد نمایش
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
        selectedLabel={selectedQueries.length === 1 ? "عبارت" : "عبارت‌ها"}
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
