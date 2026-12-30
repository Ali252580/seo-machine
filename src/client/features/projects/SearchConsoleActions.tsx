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
  const query = useQuery({
    queryKey: ["searchPerformanceChanges", projectId, "page", comparison],
    queryFn: () =>
      getSearchPerformanceChanges({
        data: { projectId, dimension: "page", ...comparison },
      }),
    staleTime: 5 * 60 * 1000,
  });
  const report = query.data?.connected ? query.data : undefined;
  const losses =
    report?.groups.losses
      .filter(
        (row) =>
          row.current &&
          row.previous &&
          (row.clickChange ?? 0) <= -5 &&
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
        ایران · ۲۸ روز اخیر در مقایسه با ۲۸ روز قبل · حداقل ۵ کلیک افت و داده در
        هر دو دوره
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
          {losses.map(({ key, previous, current, clickChange, lossSignal }) => {
            if (!previous || !current || clickChange === null) return null;
            const instruction =
              lossSignal === "impressions"
                ? "بررسی کنید آیا نمایش عبارت‌های افت‌کرده به صفحهٔ دیگری منتقل شده است."
                : lossSignal === "ctr"
                  ? "برای عبارت‌هایی با جایگاه مشابه و افت نرخ کلیک، عنوان و توضیحات متا را بررسی کنید."
                  : "تغییر جایگاه و نرخ کلیک عبارت‌های افت‌کرده را بررسی کنید.";
            const brief = `سرچ کنسول ایران، ${formatPersianDate(report.periods.current.startDate)} تا ${formatPersianDate(report.periods.current.endDate)}: کلیک از ${previous.clicks} به ${current.clicks} و نمایش از ${previous.impressions} به ${current.impressions} رسیده است. ${instruction}`;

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
                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/p/$projectId/search-performance"
                    params={{ projectId }}
                    search={{ focusPage: key }}
                    className="btn btn-primary btn-sm min-h-10"
                  >
                    دیدن عبارت‌های افت‌کرده
                  </Link>
                  <Link
                    to="/p/$projectId/content"
                    params={{ projectId }}
                    search={{ page: key, brief }}
                    className="btn btn-outline btn-sm min-h-10"
                  >
                    ساخت پیش‌نویس بهبود
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
