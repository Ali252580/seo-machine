import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { toast } from "sonner";
import { getErrorCode } from "@/client/lib/error-messages";
import {
  contentClustersSchema,
  type ContentCluster,
} from "@/shared/contentClusters";
import { mapProblem } from "@/shared/contentClusterChanges";
import {
  type getContentClusters,
  removeContentCluster,
  saveContentClusters,
} from "@/serverFunctions/contentClusters";

class MapIssue extends Error {}
export function mapMessage(error: unknown) {
  if (error instanceof MapIssue) return error.message;
  const code = getErrorCode(error);
  if (code === "VALIDATION_ERROR")
    return "اطلاعات گروه معتبر نیست. نشانی صفحه‌ها و تکراری نبودن پیلار را بررسی کنید.";
  if (code === "FORBIDDEN")
    return "برای تغییر نقشه به دسترسی مدیریت پروژه نیاز دارید.";
  return "ارتباط با نقشه برقرار نشد. نقشه را دوباره دریافت کنید و وضعیت ذخیره را ببینید.";
}

export function useClusterChanges(
  projectId: string,
  data: Awaited<ReturnType<typeof getContentClusters>> | undefined,
  done: () => void,
  deleted: (url: string) => void,
) {
  const client = useQueryClient();
  const key = ["contentClusters", projectId];
  const base = useRef<ContentCluster[] | null>(null);
  const begin = () => {
    base.current ??= data?.clusters ?? [];
  };
  const clear = () => {
    base.current = null;
  };
  const refresh = (clusters: ContentCluster[]) => {
    void client.cancelQueries?.({ queryKey: key });
    client.setQueryData(key, { ...data, clusters });
    for (const scope of [
      "contentClusters",
      "clusterGoogleIdeas",
      "pillarAdvice",
      "writingPages",
      "projectPageNames",
    ]) {
      void client.invalidateQueries({ queryKey: [scope, projectId] });
    }
  };
  const remove = useMutation({
    mutationFn: async (expected: ContentCluster) => {
      const result = await removeContentCluster({
        data: { projectId, expected },
      });
      if (result.status !== "saved") {
        refresh(result.clusters);
        throw new MapIssue(
          "این گروه تغییر کرده یا قبلاً حذف شده است. نقشهٔ تازه را بررسی کنید.",
        );
      }
      return result;
    },
    onSuccess: (result, expected) => {
      refresh(result.clusters);
      deleted(expected.pillar.url);
      toast.success("گروه «" + expected.pillar.title + "» از نقشه حذف شد.");
    },
    onError: (err) => toast.error(mapMessage(err)),
  });
  const save = useMutation({
    mutationFn: async (next: ContentCluster[]) => {
      const parsed = contentClustersSchema.safeParse(next);
      if (!parsed.success) {
        const path = parsed.error.issues[0]?.path ?? [];
        const group = next[Number(path[0])];
        const page =
          path[1] === "pages" ? group?.pages[Number(path[2])] : group?.pillar;
        throw new MapIssue(
          page
            ? "عنوان یا نشانی «" +
                page.title +
                "» معتبر نیست. حداکثر طول عنوان ۱۸۰ و نشانی ۱۰۰۰ نویسه است."
            : "حداکثر ۲۰ گروه و ۲۰ صفحهٔ پشتیبان برای هر گروه مجاز است.",
        );
      }
      const expected = base.current ?? data?.clusters ?? [];
      const problem = mapProblem(parsed.data, data?.domain ?? "", expected);
      if (problem) throw new MapIssue(problem);
      const result = await saveContentClusters({
        data: { projectId, clusters: parsed.data, expected },
      });
      if (result.status === "invalid") throw new MapIssue(result.error);
      if (result.status !== "saved") {
        refresh(result.clusters);
        throw new MapIssue(
          "نقشه در جای دیگری تغییر کرده است. «برگرداندن نقشهٔ ذخیره‌شده» را بزنید و تغییر را روی نسخهٔ تازه انجام دهید.",
        );
      }
      return result;
    },
    onSuccess: (result) => {
      refresh(result.clusters);
      clear();
      done();
    },
    onError: (err) => toast.error(mapMessage(err)),
  });
  return { save, remove, begin, clear };
}
