import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { parseResearchTarget } from "@/shared/researchScope";
import { getSearchPerformanceReport } from "@/serverFunctions/searchPerformance";
import { TotalsCards } from "@/client/features/search-performance/SearchPerformanceParts";
import { formatPersianDate } from "@/shared/format";

export function IranDomainOverview({
  projectId,
  projectDomain,
  projectLoading = false,
  domain,
}: {
  projectId: string;
  projectDomain?: string;
  projectLoading?: boolean;
  domain: string;
}) {
  const project = parseResearchTarget(projectDomain ?? "");
  const target = parseResearchTarget(domain || projectDomain || "");
  const isProjectDomain =
    project.ok &&
    target.ok &&
    project.target.hostname === target.target.hostname;
  const filters = { dateRange: "last_28_days", country: "irn" } as const;
  const query = useQuery({
    queryKey: ["searchPerformance", projectId, filters],
    queryFn: () =>
      getSearchPerformanceReport({
        data: { projectId, ...filters },
      }),
    enabled: isProjectDomain,
  });
  const report = query.data;
  return (
    <section className="rounded-xl border border-base-300 bg-base-100 p-5 space-y-4">
      <h2 className="font-semibold">عملکرد سایت در جست‌وجوهای ایران</h2>
      <p className="text-sm leading-7 text-base-content/70">
        کل سایت · ایران · ۲۸ روز گذشته. فیلتر صفحه در گزارش کامل است.
      </p>
      {projectLoading ? (
        <p role="status" className="text-sm">
          در حال دریافت دامنهٔ پروژه…
        </p>
      ) : !project.ok ? (
        <p role="status" className="text-sm">
          برای نمایش آمار، دامنهٔ پروژه را در تنظیمات ثبت کنید.
        </p>
      ) : !isProjectDomain ? (
        <p role="status" className="text-sm">
          برای دامنهٔ واردشده آمار ایران نداریم. فقط سایت متصل به پروژه پشتیبانی
          می‌شود.
        </p>
      ) : query.isPending ? (
        <p role="status" className="text-sm">
          در حال دریافت آمار ایران…
        </p>
      ) : query.isError ? (
        <div role="alert" className="space-y-2">
          <p className="text-sm">دریافت آمار سرچ کنسول انجام نشد.</p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            تلاش دوباره
          </button>
        </div>
      ) : report?.connected ? (
        <>
          <p className="text-xs text-base-content/60">
            {formatPersianDate(report.range.startDate)} تا{" "}
            {formatPersianDate(report.range.endDate)}
          </p>
          <TotalsCards report={report} />
          {report.totals.impressions === 0 ? (
            <p role="status" className="text-sm">
              نمایشی در ایران ثبت نشده است. بازه یا کشور را در گزارش کامل تغییر
              دهید.
            </p>
          ) : null}
        </>
      ) : (
        <p role="status" className="text-sm">
          ابتدا سرچ کنسول همین پروژه را متصل کنید.
        </p>
      )}
      <Link
        to="/p/$projectId/search-performance"
        params={{ projectId }}
        className="btn btn-primary btn-sm"
      >
        {isProjectDomain && report?.connected
          ? "مشاهدهٔ کلمات و صفحات در سرچ کنسول"
          : "اتصال و مشاهدهٔ سرچ کنسول پروژه"}
      </Link>
      <p className="text-xs leading-6 text-base-content/60">
        منبع فعلی ترافیک و کلمات رقبای ایران را پوشش نمی‌دهد.
      </p>
    </section>
  );
}
