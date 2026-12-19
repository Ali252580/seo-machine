import { useState } from "react";
import { ConfirmDeleteModal } from "@/client/components/ConfirmDeleteModal";
import type { ContentCluster } from "@/shared/contentClusters";
import type { useClusterMap } from "./useClusterMap";

export function useClusterDeletion(map: ReturnType<typeof useClusterMap>) {
  const { projectId, remove, save } = map;
  const [deletion, setDeletion] = useState<{
    projectId: string;
    group: ContentCluster;
  } | null>(null);
  const close = () => setDeletion(null);
  const target = deletion?.projectId === projectId ? deletion.group : null;
  const pending = remove.isPending && remove.variables === target;
  const valid =
    target &&
    !map.cannotEdit &&
    !map.draft &&
    map.query.data?.clusters.includes(target);
  const dialog = target && (pending || valid) && (
    <ConfirmDeleteModal
      title={
        pending
          ? `در حال حذف گروه «${target.pillar.title}»…`
          : `گروه پیلار «${target.pillar.title}» حذف شود؟`
      }
      detail={`این گروه و ارتباط آن با ${target.pages.length.toLocaleString("fa-IR")} صفحهٔ پشتیبان از نقشه حذف می‌شود. صفحه‌های سایت و کلمات ذخیره‌شده باقی می‌مانند.`}
      confirmLabel="حذف گروه از نقشه"
      isPending={pending}
      onClose={close}
      onConfirm={() => {
        if (!valid) return;
        save.reset?.();
        remove.mutate(target, { onSettled: close });
      }}
    />
  );
  return {
    dialog,
    requestDeletion: (group: ContentCluster) =>
      setDeletion({ projectId, group }),
  };
}
