import { Download, Loader2, Sheet } from "lucide-react";

import { TableExportMenu } from "@/client/components/table/TableBulkActionBar";
import { TablePagination } from "@/client/components/table/TablePagination";

import { SearchPerformanceChanges } from "@/client/features/search-performance/SearchPerformanceChanges";
import {
  DimensionTable,
  StrikingDistanceTable,
  TabButton,
} from "@/client/features/search-performance/SearchPerformanceParts";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

import { SEARCH_PERFORMANCE_PAGE_SIZES } from "@/types/schemas/search-performance";
import { type PerformanceState } from "./usePerformanceReport";
export function PerformanceResults({ state }: { state: PerformanceState }) {
  const {
    projectId,
    pageRegex,
    focusedPage,
    tab,
    page,
    setPage,
    pageSize,
    setPageSize,
    reportQuery,
    report,
    changesQuery,
    changes,
    tableQuery,
    tableData,
    tableRows,
    hasNextPage,
    exportDisabled,
    selectTab,
    inspectPage,
    handleExport,
  } = state;
  if (!report?.connected) return null;
  return (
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
            label={`فرصت‌ها (${report.strikingDistance.length.toLocaleString("fa-IR")})`}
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
            تا ۱۰۰ عبارت با میانگین جایگاه ۵ تا ۲۰ برای بهترین صفحهٔ مشاهده‌شده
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
  );
}
