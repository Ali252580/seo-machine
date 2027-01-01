import { useMutation } from "@tanstack/react-query";
import { saveWritingDefaults } from "@/serverFunctions/writingDefaults";
import { ArticleSettings } from "./ArticleSettings";
import type { ProjectEditorState } from "./useProjectEditor";
import { articleGoals } from "@/shared/articleStructure";
import { inferIntent } from "@/shared/editorial";

export function WritingControls({ e }: { e: ProjectEditorState }) {
  const save = useMutation({
    mutationFn: () =>
      saveWritingDefaults({
        data: { projectId: e.projectId, settings: e.settings },
      }),
    onSuccess: (data) =>
      e.queryClient.setQueryData(["writing-defaults", e.projectId], data),
  });
  return (
    <ArticleSettings
      settings={e.settings}
      onChange={(o) => {
        save.reset();
        e.setPreferences(o);
      }}
      disabled={e.controlsBusy || save.isPending}
      canSave={e.canWrite}
      onSave={() => save.mutate()}
      status={
        save.isSuccess
          ? save.data
            ? "برای مقاله‌های بعدی این پروژه ذخیره شد."
            : "ذخیره روی سرور در دسترس نیست."
          : save.isError
            ? "ذخیرهٔ پیش‌فرض پروژه انجام نشد."
            : ""
      }
    />
  );
}
export function goalsFor(
  e: Pick<
    ProjectEditorState,
    "settings" | "kind" | "keyword" | "title" | "targetPage"
  >,
) {
  const s = e.settings;
  const type =
    s.type !== "auto"
      ? s.type
      : e.targetPage
        ? "refresh"
        : e.kind === "page"
          ? "service"
          : inferIntent(e.keyword + " " + e.title);
  return { ...articleGoals(e.kind, type, s), type };
}
