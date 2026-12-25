import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { QueryInsights } from "./QueryInsights";
import { SearchAlerts } from "@/client/features/search-performance/SearchAlerts";
import { SearchPagePriorities } from "./SearchPagePriorities";
import { ExternalUrlCell } from "@/client/components/table/url";

import { Link } from "@tanstack/react-router";

import { Settings2 } from "lucide-react";

import { formatPersianDate } from "@/shared/format";

import { SearchConsoleConnectionCard } from "@/client/features/gsc/SearchConsoleConnectionCard";
import { SearchPerformanceLoadingState } from "@/client/features/search-performance/SearchPerformanceLoadingState";

import { TotalsCards } from "@/client/features/search-performance/SearchPerformanceParts";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

import {
  ALL,
  DEVICE_LABELS,
  usePerformanceReport,
} from "./usePerformanceReport";
import { SearchFilters } from "./SearchFilters";
import { PerformanceResults } from "./PerformanceResults";
export function SearchPerformancePage({
  projectId,
  initialPage,
}: {
  projectId: string;
  initialPage?: string;
}) {
  const state = usePerformanceReport({ projectId, initialPage });
  const {
    active,
    setView,
    allowPriorities,
    device,
    country,
    showFilters,
    setShowFilters,
    focusedPage,
    filterInput,
    reportQuery,
    report,
    hasActiveFilters,
    showPageChanges,
    inspectPage,
  } = state;
  return (
    <div className="px-4 py-4 pb-24 overflow-auto md:px-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <WorkspaceTitle kind="performance">عملکرد جست‌وجو</WorkspaceTitle>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-outline btn-sm min-h-11"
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

        <SearchFilters state={state} />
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
            {report.hasCurrentData && (
              <nav
                aria-label="تحلیل عملکرد"
                className="flex gap-1 rounded-xl p-1 bg-base-200"
              >
                {(
                  [
                    ["results", "گزارش عملکرد"],
                    ["queries", "تحلیل عبارت‌ها"],
                    ["priorities", "اولویت صفحات"],
                  ] as const
                ).map(([id, label]) =>
                  id === "priorities" && !allowPriorities ? null : (
                    <button
                      type="button"
                      className={
                        "min-w-0 flex-1 px-1 py-3 rounded-lg text-xs sm:text-sm " +
                        (active === id
                          ? "bg-base-100 shadow-sm text-primary font-bold"
                          : "hover:bg-base-100/70")
                      }
                      key={id}
                      onClick={() => setView(id)}
                      aria-pressed={active === id}
                    >
                      {label}
                    </button>
                  ),
                )}
              </nav>
            )}
            {active === "queries" && (
              <QueryInsights
                key={JSON.stringify([projectId, filterInput])}
                projectId={projectId}
                filters={filterInput}
                onInspect={inspectPage}
              />
            )}
            {active === "priorities" && (
              <SearchPagePriorities
                projectId={projectId}
                filters={filterInput}
                onInspect={inspectPage}
              />
            )}
            {active === "results" && <PerformanceResults state={state} />}
          </>
        )}
      </div>
    </div>
  );
}
