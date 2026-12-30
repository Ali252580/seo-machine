import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { QueryInsights } from "./QueryInsights";
import { SearchAlerts } from "@/client/features/search-performance/SearchAlerts";
import { SearchPagePriorities } from "./SearchPagePriorities";
import { ExternalUrlCell } from "@/client/components/table/url";

import { Link } from "@tanstack/react-router";

import { Settings2, SlidersHorizontal } from "lucide-react";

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
        <WorkspaceTitle
          kind="performance"
          title="عملکرد جست‌وجو"
          detail={
            reportQuery.isError
              ? "گزارش دریافت نشد"
              : reportQuery.isPending
                ? "در حال دریافت گزارش…"
                : !report?.connected
                  ? "اتصال به سرچ کنسول لازم است"
                  : "invalidPageRegex" in report && report.invalidPageRegex
                    ? "الگوی نشانی را اصلاح کنید"
                    : !report.hasCurrentData
                      ? "داده‌ای برای این بازه و فیلترها نیست"
                      : !report.hasPreviousData
                        ? "دادهٔ دورهٔ قبل موجود نیست"
                        : report.totals.clicks === report.prevTotals.clicks
                          ? "تعداد کلیک‌ها نسبت به دورهٔ قبل ثابت ماند"
                          : Math.abs(
                              report.totals.clicks - report.prevTotals.clicks,
                            ).toLocaleString("fa") +
                            (report.totals.clicks > report.prevTotals.clicks
                              ? " کلیک بیشتر"
                              : " کلیک کمتر") +
                            " از دورهٔ قبل"
          }
        >
          <div className="flex flex-wrap items-center gap-2 *:grow @[43rem]:shrink-0">
            <button
              type="button"
              className={headerAction}
              aria-expanded={showFilters}
              aria-controls="search-performance-filters"
              onClick={() => setShowFilters((visible) => !visible)}
            >
              <SlidersHorizontal className="size-4" aria-hidden />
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
                className={headerAction}
              >
                <Settings2 className="size-4" aria-hidden="true" />
                <span>تغییر سایت متصل</span>
              </Link>
            )}
          </div>
        </WorkspaceTitle>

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
            <div className="rounded-xl border border-base-300 bg-base-100 px-3 py-2 text-xs leading-6 text-base-content/80 flex flex-wrap justify-between gap-x-4">
              <span>
                بازهٔ گزارش{" "}
                <time dateTime={report.range.startDate}>
                  {formatPersianDate(report.range.startDate)}
                </time>
                {" تا "}
                <time dateTime={report.range.endDate}>
                  {formatPersianDate(report.range.endDate)}
                </time>
              </span>
              <span>
                دورهٔ مقایسه{" "}
                <time dateTime={report.range.prevStartDate}>
                  {formatPersianDate(report.range.prevStartDate)}
                </time>
                {" تا "}
                <time dateTime={report.range.prevEndDate}>
                  {formatPersianDate(report.range.prevEndDate)}
                </time>
              </span>
            </div>
            <TotalsCards report={report} />
            <SearchAlerts projectId={projectId} />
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
                className="flex gap-1 rounded-xl p-1 bg-base-100 border border-base-300"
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
                        "min-w-0 min-h-11 flex-1 px-1 py-2 rounded-lg text-xs leading-5 sm:text-sm " +
                        (active === id
                          ? "bg-primary text-primary-content font-bold"
                          : "hover:bg-base-200")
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
