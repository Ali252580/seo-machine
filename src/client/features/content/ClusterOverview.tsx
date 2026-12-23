import { LoadingStatus } from "@/client/components/LoadingStatus";
import { FolderTree, ListTree, Upload } from "lucide-react";
import { ClusterBuilder } from "./ClusterBuilder";
import { KeywordPlans } from "./KeywordPlans";
import { ClusterGroupImport } from "./ClusterGroupImport";
import { mergeDiscoveredPages } from "@/shared/contentClusters";
import { mapMessage } from "./useClusterChanges";
import type { useClusterMap } from "./useClusterMap";
export function ClusterOverview(map: ReturnType<typeof useClusterMap>) {
  const {
    projectId,
    query,
    pages,
    clusters,
    draft,
    pillarUrl,
    selected,
    setPages,
    editCluster,
    cannotEdit,
    missingDomain,
    begin,
    setDraft,
    save,
    discovery,
    suggestionsRef,
    editor,
    error,
  } = map;
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-linear-to-l from-primary/10 via-base-100 to-base-100 p-4 sm:p-6">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-primary p-2.5 text-primary-content">
              <FolderTree size={24} aria-hidden="true" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold">
              نقشهٔ پیلار و کلاستر
            </h1>
          </div>
          {query.data?.domain && (
            <p className="mt-2 text-sm text-base-content/70">
              <bdi>{query.data.domain}</bdi> ·{" "}
              {pages.length.toLocaleString("fa-IR")} صفحه در فهرست
            </p>
          )}
        </div>
        {query.data && (
          <dl className="flex gap-5 border-s-2 border-primary/30 ps-4 text-sm">
            <div>
              <dt className="text-base-content/70">گروه موضوعی</dt>
              <dd className="mt-1 text-xl font-bold tabular-nums">
                {clusters.length.toLocaleString("fa-IR")}
              </dd>
            </div>
            <div>
              <dt className="text-base-content/70">صفحهٔ پشتیبان</dt>
              <dd className="mt-1 text-xl font-bold tabular-nums">
                {new Set(
                  clusters.flatMap((cluster) =>
                    cluster.pages.map((page) => page.url),
                  ),
                ).size.toLocaleString("fa-IR")}
              </dd>
            </div>
          </dl>
        )}
      </header>
      {query.data && (
        <>
          {query.data.canManage && !missingDomain && (
            <ClusterBuilder map={map} />
          )}
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">
              برنامه‌های ذخیره‌شده و ابزارهای دستی
            </summary>
            <KeywordPlans
              compact
              projectId={projectId}
              inventory={pages}
              domain={query.data.domain ?? ""}
              clusters={clusters}
              onMap={
                cannotEdit || draft || pillarUrl
                  ? undefined
                  : (cluster, inspected) => {
                      setPages((current) =>
                        mergeDiscoveredPages([...current, ...inspected]),
                      );
                      editCluster(cluster);
                    }
              }
            />
          </details>
        </>
      )}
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
      {query.data && !missingDomain && (
        <nav
          aria-label="دسترسی سریع نقشه"
          className="flex flex-wrap gap-2 border-b border-base-300 pb-4"
        >
          {query.data.canManage && (
            <details className="text-sm">
              <summary className="cursor-pointer btn btn-ghost btn-sm">
                ورود دستی
              </summary>
              <ClusterGroupImport
                domain={query.data.domain ?? ""}
                clusters={clusters}
                disabled={Boolean(
                  cannotEdit || draft || pillarUrl || selected.length,
                )}
                onSave={(group) => {
                  begin();
                  const next = [...clusters, group];
                  setDraft(next);
                  save.mutate(next);
                }}
              />
            </details>
          )}
          <a href="#cluster-workspace" className="btn btn-sm btn-ghost">
            <ListTree size={16} aria-hidden="true" />
            مرور نقشه
          </a>
          <a
            href="#cluster-discovery"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              if (discovery.current) discovery.current.open = true;
            }}
          >
            <Upload size={15} aria-hidden="true" />
            افزودن صفحات یا فایل
          </a>
          {pages.length > 0 && (
            <a
              className="btn btn-sm btn-ghost"
              href="#cluster-suggestions"
              onClick={() => {
                if (suggestionsRef.current) suggestionsRef.current.open = true;
              }}
            >
              صفحه‌های بدون گروه
            </a>
          )}
          {pages.length > 0 && query.data.canManage && (
            <a
              href="#cluster-editor"
              className="btn btn-sm btn-primary"
              onClick={() => {
                if (editor.current) editor.current.open = true;
              }}
            >
              ساخت یا اصلاح گروه
            </a>
          )}
        </nav>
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
