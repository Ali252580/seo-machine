import { useSources } from "./AutomationCalendar";
import { DecisionActions } from "./DecisionActions";
import { diagnose } from "@/shared/searchDecision";
import { getProjectAutomation } from "@/serverFunctions/automation";
import { ExternalUrlCell } from "@/client/components/table/url";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getSearchPerformanceChanges } from "@/serverFunctions/searchPerformance";
import { formatPersianDate } from "@/shared/format";
import {
  formatCount,
  formatCtr,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";

const comparison = { dateRange: "last_28_days", country: "irn" } as const;

export function SearchConsoleActions({ projectId }: { projectId: string }) {
  const sources = useSources(projectId);
  const query = useQuery({
    queryKey: ["searchPerformanceChanges", projectId, "page", comparison],
    queryFn: () =>
      getSearchPerformanceChanges({
        data: { projectId, dimension: "page", ...comparison },
      }),
    staleTime: 5 * 60 * 1000,
  });
  const settings = useQuery({
    queryKey: ["projectAutomation", projectId],
    queryFn: () => getProjectAutomation({ data: { projectId } }),
  });
  const policy = settings.data?.policy;
  const report = query.data?.connected ? query.data : undefined;
  const losses =
    report?.groups.losses
      .filter(
        (row) =>
          row.current &&
          row.previous &&
          (row.clickChange ?? 0) < 0 &&
          /^https?:\/\//i.test(row.key),
      )
      .slice(0, 5) ?? [];

  return (
    <section
      id="search-console-actions"
      aria-labelledby="search-console-actions-title"
      className="scroll-mt-6 space-y-3 rounded-box border border-base-300 bg-base-100 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="search-console-actions-title" className="text-lg font-semibold">
          اقدام‌های سرچ کنسول{" "}
          {report && losses.length > 0 && (
            <span className="badge badge-soft badge-primary">
              {losses.length.toLocaleString("fa")} پیشنهاد
            </span>
          )}
        </h2>
        <Link
          to="/p/$projectId/search-performance"
          params={{ projectId }}
          className="btn btn-ghost min-h-11 text-primary text-sm"
        >
          گزارش کامل سرچ کنسول
        </Link>
      </div>
      <p className="text-sm leading-7 text-base-content/70">
        ایران · وب · همهٔ دستگاه‌ها · حداقل افت{" "}
        {(policy?.drop ?? 5).toLocaleString("fa")} کلیک · زیر آستانه فقط برای
        پایش
        {report && (
          <span className="block">
            دادهٔ نهایی به تاریخ اقیانوس آرام ·{" "}
            {formatPersianDate(report.periods.previous.startDate)} تا{" "}
            {formatPersianDate(report.periods.previous.endDate)} در برابر{" "}
            {formatPersianDate(report.periods.current.startDate)} تا{" "}
            {formatPersianDate(report.periods.current.endDate)} ·{" "}
            {report.groups.sample.common.toLocaleString("fa")} مشترک از{" "}
            {report.groups.sample.union.toLocaleString("fa")} · فقط دورهٔ قبلی{" "}
            {report.groups.sample.previousOnly.toLocaleString("fa")} · فقط دورهٔ
            جدید {report.groups.sample.currentOnly.toLocaleString("fa")} ·
            ردیف‌های برتر، نبود سطر به معنی صفر نیست.{" "}
            {report.scope.truncated && "سقف نمونه پر است. نتیجه قطعی نیست."}
          </span>
        )}
      </p>
      {query.isPending ? (
        <p role="status" className="text-sm">
          در حال بررسی افت کلیک صفحات…
        </p>
      ) : query.isError ? (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">
          <span>دادهٔ سرچ کنسول دریافت نشد.</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void query.refetch()}
          >
            دریافت دوباره
          </button>
        </div>
      ) : !report ? (
        <p className="text-sm">سرچ کنسول را از صفحهٔ گزارش وصل کنید.</p>
      ) : losses.length === 0 ? (
        <p className="text-sm">
          صفحه‌ای با این میزان افت در داده‌های قابل مقایسه پیدا نشد.
        </p>
      ) : (
        <ul className="space-y-3">
          {losses.map(({ key, previous, current, clickChange }) => {
            if (!previous || !current || clickChange === null) return null;
            const { instruction, state, ctrEffect, impressionEffect } =
              diagnose(
                previous,
                current,
                policy,
                sources.data?.critical.includes(key),
              );
            return (
              <li
                key={key}
                className="space-y-2 rounded-lg border border-base-300 p-3"
              >
                <h3 className="text-sm font-semibold">
                  افت {formatCount(-clickChange)} کلیک در{" "}
                  <ExternalUrlCell value={key} />
                </h3>
                <p className="text-sm leading-7 text-base-content/75">
                  کلیک از {formatCount(previous.clicks)} به{" "}
                  {formatCount(current.clicks)} · نمایش از{" "}
                  {formatCount(previous.impressions)} به{" "}
                  {formatCount(current.impressions)} · نرخ کلیک از{" "}
                  {formatCtr(previous.ctr)} به {formatCtr(current.ctr)} ·
                  میانگین جایگاه از {formatPosition(previous.position)} به{" "}
                  {formatPosition(current.position)}
                </p>
                <p className="text-sm leading-7">{instruction}</p>
                <p className="text-xs">
                  سهم تغییر نمایش{" "}
                  {impressionEffect.toLocaleString("fa", {
                    maximumFractionDigits: 1,
                  })}{" "}
                  و سهم تغییر نرخ کلیک{" "}
                  {ctrEffect.toLocaleString("fa", { maximumFractionDigits: 1 })}{" "}
                  کلیک · این تفکیک علت افت را ثابت نمی‌کند.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/p/$projectId/search-performance"
                    params={{ projectId }}
                    search={{ focusPage: key }}
                    className="btn btn-primary btn-sm min-h-10"
                  >
                    دیدن عبارت‌های افت‌کرده
                  </Link>
                  {state !== "low_sample" && settings.data?.canManage && (
                    <DecisionActions
                      projectId={projectId}
                      source="gsc"
                      id={
                        report.refs[
                          report.groups.losses.findIndex((r) => r.key === key)
                        ]
                      }
                      snapshot={report.scope.snapshotId}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
