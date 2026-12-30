import { useMutation, useQueryClient } from "@tanstack/react-query";
import { acceptAdditions } from "@/serverFunctions/reviewAdditions";
import { ExternalUrlCell } from "@/client/components/table/url";
import type { SkillRun } from "@/shared/automaticSkills";
export function ReviewAdditions({
  run,
  projectId,
  canManage,
}: {
  run: SkillRun;
  projectId: string;
  canManage: boolean;
}) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      acceptAdditions({
        data: {
          projectId,
          runId: run.runId!,
          baseline: run.additions!.baseline,
          approved: true,
        },
      }),
    onSuccess: async () => {
      for (const key of [
        "projectContext",
        "contentClusters",
        "automationOverview",
      ])
        await client.invalidateQueries({ queryKey: [key, projectId] });
    },
  });
  const patch = run.additions;
  if (!patch || !run.runId) return null;
  const count = patch.groups?.length ?? patch.pages?.length ?? 0;
  return (
    <details className="rounded-lg border border-base-300 p-3">
      <summary className="cursor-pointer font-semibold">
        {patch.applied || save.isSuccess ? "ثبت شد" : "پیش‌نمایش تغییر"} ·
        افزودن {count.toLocaleString("fa")} {patch.pages ? "صفحه" : "گروه"} ·
        بدون حذف
      </summary>
      {patch.pages?.map((p) => (
        <div className="py-2" key={p.url}>
          {p.topic} ·{" "}
          {
            { hub: "مرجع", spoke: "پشتیبان", money: "تجاری", other: "سایر" }[
              p.role
            ]
          }
          <ExternalUrlCell value={p.url} />
        </div>
      ))}
      {patch.groups?.map((g) => (
        <section className="py-2" key={g.pillar.url}>
          <b>{g.pillar.pillarTopics?.[0] ?? g.pillar.title}</b>
          {[g.pillar, ...g.pages].map((p) => (
            <div key={p.url}>
              {p.title}
              <ExternalUrlCell value={p.url} />
            </div>
          ))}
        </section>
      ))}
      {!patch.applied && canManage && !save.isSuccess && (
        <button
          type="button"
          className="btn btn-primary min-h-11"
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          تأیید و ثبت در {patch.pages ? "شناخت‌نامه" : "نقشه"}
        </button>
      )}
      {save.isError && (
        <p role="alert">
          ثبت انجام نشد. نسخهٔ مبنا، ثبت قبلی یا دسترسی را بررسی کنید.
        </p>
      )}
    </details>
  );
}
