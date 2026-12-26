import type { KeywordPlan } from "@/shared/keywordPlan";
import { useState } from "react";
import { useClusterDeletion } from "./useClusterDeletion";
import { ClusterOverview } from "./ClusterOverview";
import { ClusterBuilder } from "./ClusterBuilder";
import { useClusterMap } from "./useClusterMap";
import { ClusterWorkspace } from "./ClusterWorkspace";

export function ContentClusterMap({
  projectId,
  initialPlan,
}: {
  projectId: string;
  initialPlan?: KeywordPlan;
}) {
  const map = useClusterMap(projectId, initialPlan);
  const { dialog, requestDeletion } = useClusterDeletion(map);
  const [researching, setResearching] = useState(false);
  const {
    query,
    clusters,
    pillarUrl,
    selected,
    info,
    save,
    remove,
    missingDomain,
    editCluster,
    withEvidence,
  } = map;
  const isEditing = Boolean(
    pillarUrl ||
    selected.length ||
    info.result ||
    info.ideas.length ||
    info.topic ||
    map.editingUrl,
  );
  const locked = map.cannotEdit || researching;
  const reset = () => {
    map.closeEditor();
    if (map.draft) map.setDraft(null);
    save.reset?.();
  };
  return (
    <main
      dir="rtl"
      className="mx-auto w-full max-w-7xl min-w-0 space-y-3 p-3 pb-24 md:space-y-4 md:px-6 md:pt-4"
    >
      <ClusterOverview {...map} />
      {query.data && !missingDomain && (
        <ClusterBuilder map={map} setResearching={setResearching}>
          <div className="flex flex-wrap gap-2 items-center">
            <button
              className="btn btn-primary grow sm:grow-0"
              type="button"
              disabled={locked}
              onClick={map.saveGroup}
            >
              {save.isPending
                ? "در حال ذخیره…"
                : map.sources.length
                  ? "تأیید انتقال صفحه و ذخیرهٔ گروه"
                  : "ذخیرهٔ گروه در نقشه"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={locked}
              onClick={reset}
            >
              انصراف از ویرایش
            </button>
          </div>
          {map.draft && !save.isPending && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={reset}
            >
              برگرداندن نقشهٔ ذخیره‌شده
            </button>
          )}
        </ClusterBuilder>
      )}
      {query.data && !query.data.canManage && (
        <p role="status">
          برای تغییر نقشه به دسترسی مدیر یا مالک پروژه نیاز دارید.
        </p>
      )}
      {save.isSuccess && !isEditing && (
        <p role="status" className="text-success">
          گروه ذخیره شد و در نگارش صفحات سایت استفاده می‌شود.
        </p>
      )}
      {clusters.length > 0 && (
        <div id="cluster-workspace" className="scroll-mt-4 space-y-3">
          {isEditing && (
            <p className="text-sm text-base-content/70">
              برای ویرایش گروه دیگر، پیش‌نویس بالا را ذخیره یا لغو کنید.
            </p>
          )}
          <ClusterWorkspace
            domain={query.data?.domain}
            inventory={map.pages}
            clusters={clusters.map((group) => ({
              ...group,
              pillar: withEvidence(group.pillar),
              pages: group.pages.map(withEvidence),
            }))}
            projectId={projectId}
            disabled={locked || isEditing}
            saved
            onEdit={(group) => {
              if (!locked && !isEditing) editCluster(group);
            }}
            onRemove={(url) => {
              if (locked || isEditing || remove.isPending) return;
              const group = query.data?.clusters.find(
                (c) => c.pillar.url === url,
              );
              if (group) requestDeletion(group);
            }}
          />
        </div>
      )}
      {dialog}
    </main>
  );
}
