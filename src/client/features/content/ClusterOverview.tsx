import { LoadingStatus } from "@/client/components/LoadingStatus";
import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { Layers, Files, NotebookPen } from "lucide-react";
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
      <WorkspaceTitle
        kind="clusters"
        title="پیلار و کلاستر"
        detail={
          query.data?.domain && (
            <>
              <bdi dir="ltr" className="hidden truncate md:inline">
                {query.data.domain}
              </bdi>
              <span
                aria-hidden
                className="hidden md:inline size-1 shrink-0 rounded-full bg-sky-200/75"
              />
              <span className="shrink-0">
                {pages.length.toLocaleString("fa")} صفحه در فهرست
              </span>
            </>
          )
        }
      >
        {query.data && (
          <dl className="grid grid-cols-3 rounded-xl bg-slate-950/20 py-2 ring-1 ring-white/15 backdrop-blur-sm @[43rem]:w-80 @[43rem]:shrink-0">
            {(
              [
                ["پیلار", clusters.length, Layers, "text-blue-200"],
                [
                  "پشتیبان",
                  new Set(clusters.flatMap((g) => g.pages.map((p) => p.url)))
                    .size,
                  Files,
                  "text-cyan-200",
                ],
                [
                  "موضوع نگارش",
                  clusters.reduce(
                    (sum, g) => sum + (g.planned?.length ?? 0),
                    0,
                  ),
                  NotebookPen,
                  "text-emerald-200",
                ],
              ] as const
            ).map(([label, count, Icon, tone]) => (
              <div
                key={label}
                className="flex flex-col-reverse items-center gap-0.5 px-1 border-e last:border-0 border-white/20"
              >
                <dt className="text-xs text-blue-50">{label}</dt>
                <dd className="flex items-center gap-1.5 font-bold tabular-nums text-lg leading-6">
                  <Icon aria-hidden size={16} className={tone} />
                  {count.toLocaleString("fa")}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </WorkspaceTitle>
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
