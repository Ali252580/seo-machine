import { LoadingStatus } from "@/client/components/LoadingStatus";
import { Network, Layers, Files, NotebookPen } from "lucide-react";
import { mapMessage } from "./useClusterChanges";
import type { useClusterMap } from "./useClusterMap";
export function ClusterOverview({
  projectId,
  query,
  pages,
  clusters,
  missingDomain,
  error,
}: ReturnType<typeof useClusterMap>) {
  return (
    <>
      <header className="flex items-center justify-between flex-wrap gap-4 py-1">
        <div className="flex gap-3 items-center min-w-0">
          <span className="rounded-2xl bg-primary/10 text-primary p-3">
            <Network aria-hidden size={24} />
          </span>
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">پیلار و کلاستر</h1>
            {query.data?.domain && (
              <p className="text-xs text-base-content/65 mt-1.5">
                <bdi>{query.data.domain}</bdi> ·{" "}
                {pages.length.toLocaleString("fa")} صفحه در فهرست
              </p>
            )}
          </div>
        </div>
        {query.data && (
          <dl className="grid grid-cols-3 gap-1 w-full sm:w-auto sm:gap-5">
            {(
              [
                ["پیلار", clusters.length, Layers, "text-primary"],
                [
                  "پشتیبان",
                  new Set(clusters.flatMap((g) => g.pages.map((p) => p.url)))
                    .size,
                  Files,
                  "text-info",
                ],
                [
                  "موضوع نگارش",
                  clusters.reduce(
                    (sum, g) => sum + (g.planned?.length ?? 0),
                    0,
                  ),
                  NotebookPen,
                  "text-secondary",
                ],
              ] as const
            ).map(([label, count, Icon, tone]) => (
              <div
                key={label}
                className="flex flex-col-reverse items-center gap-1 px-1 sm:px-3 border-e last:border-0 border-base-300"
              >
                <dt className="text-xs text-base-content/75">{label}</dt>
                <dd className="flex items-center gap-1.5 font-bold tabular-nums text-lg">
                  <Icon aria-hidden size={16} className={tone} />
                  {count.toLocaleString("fa")}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </header>
      {missingDomain && (
        <section
          role="status"
          className="rounded-xl border border-primary/25 p-5 space-y-3"
        >
          <h2 className="font-bold">ابتدا دامنهٔ این پروژه را ثبت کنید</h2>
          <p className="text-sm leading-7">
            برای یافتن صفحات و خواندن نقشه یا فایل، دامنهٔ پروژه را ثبت کنید.
          </p>
          {query.data?.canManage ? (
            <a
              href={`/p/${encodeURIComponent(projectId)}/settings`}
              className="btn btn-primary btn-sm"
            >
              ثبت دامنه در تنظیمات پروژه
            </a>
          ) : (
            <p>از مالک پروژه بخواهید دامنه را ثبت کند.</p>
          )}
        </section>
      )}
      {query.isPending && <LoadingStatus>در حال دریافت نقشه…</LoadingStatus>}
      {error && (
        <div role="alert" className="alert alert-error">
          {mapMessage(error)}
          {query.error && (
            <button className="btn btn-sm" onClick={() => void query.refetch()}>
              دریافت دوبارهٔ نقشه
            </button>
          )}
        </div>
      )}
    </>
  );
}
