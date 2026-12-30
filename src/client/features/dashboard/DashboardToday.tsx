import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getDashboardRecommendations } from "@/serverFunctions/dashboard";
import { groupFor } from "../projects/reportDownload";
import { ExternalUrlCell } from "@/client/components/table/url";
export function DashboardToday({ projectId }: { projectId: string }) {
  const { data, isError, isPending } = useQuery({
    queryKey: ["dashboardRecommendations", projectId],
    queryFn: () => getDashboardRecommendations({ data: { projectId } }),
    staleTime: 60000,
  });
  const actions =
    data?.status === "ready"
      ? data.items
          .filter(
            (i) =>
              i.page && i.snapshot && groupFor(i, data.updatedAt) === "review",
          )
          .slice(0, 3)
      : [];
  if (isPending) return null;
  return (
    <section
      aria-label="اولویت‌های امروز"
      className="min-w-0 rounded-xl border border-base-300 bg-base-100 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">اولویت‌های امروز</h2>
        <Link
          className="btn btn-sm btn-outline min-h-11"
          to="/p/$projectId/recommendations"
          params={{ projectId }}
          hash="seo-proposals"
        >
          بررسی پیشنهادها
        </Link>
      </div>
      {actions.length ? (
        actions.map((i) => (
          <details
            key={i.id}
            className="mt-2 min-w-0 border-t border-base-200 pt-2 text-sm leading-7 [overflow-wrap:anywhere]"
          >
            <summary className="cursor-pointer font-medium">
              {i.title}
              {i.pageTitle && " · " + i.pageTitle}
            </summary>
            <p>{i.evidence}</p>
            <p>{i.action}</p>
            {i.page && <ExternalUrlCell value={i.page} />}
          </details>
        ))
      ) : (
        <p className="text-sm text-base-content/70">
          {isError
            ? "دریافت پیشنهادها ممکن نشد."
            : data?.status === "running"
              ? "بررسی در حال انجام است."
              : data?.status === "ready"
                ? "مورد تازه‌ای برای تصمیم‌گیری نیست."
                : "هنوز پیشنهاد معتبر ثبت نشده است."}
        </p>
      )}
    </section>
  );
}
