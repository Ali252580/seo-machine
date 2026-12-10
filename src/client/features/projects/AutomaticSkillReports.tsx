import { formatPersianDate } from "@/shared/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { automaticSkills, type AutomaticSkill } from "@/shared/automaticSkills";
import {
  getProjectAutomation,
  getProjectSkillRuns,
  runProjectSkill,
} from "@/serverFunctions/automation";
import { Markdown } from "@/client/components/Markdown";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

const labels = {
  reviewed: "بررسی ثبت شد",
  partial: "بررسی محدود",
  needs_input: "نیازمند اطلاعات",
  error: "تکمیل نشد",
};
export function AutomaticSkillReports({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: ["projectAutomation", projectId],
    queryFn: () => getProjectAutomation({ data: { projectId } }),
  });
  const query = useQuery({
    queryKey: ["automaticSkillRuns", projectId],
    queryFn: () => getProjectSkillRuns({ data: { projectId } }),
    refetchInterval: 60000,
  });
  const execution = useMutation({
    mutationFn: (skill: AutomaticSkill) =>
      runProjectSkill({ data: { projectId, skill } }),
    onSuccess: async () => {
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({
          queryKey: ["scheduledWritingTopic", projectId],
        }),
      ]);
    },
  });
  return (
    <section className="space-y-4 rounded-xl border border-base-300 p-4">
      <h2 className="text-xl font-bold">اجرا و گزارش مهارت‌های سئو</h2>
      <p className="text-sm leading-7">
        مهارت را باز کنید و «اجرا» را بزنید. نتیجه و اقدام بعدی برای همین پروژه
        ثبت می‌شود. اجرای ابزارها ممکن است از اعتبار سازمان کسر کند.
      </p>
      <Link
        className="link text-sm"
        to="/p/$projectId/context"
        params={{ projectId }}
      >
        تکمیل هدف‌ها، رقبا و صفحات مهم در زمینهٔ پروژه
      </Link>
      {query.isPending && <p role="status">در حال دریافت گزارش‌ها…</p>}
      {query.error && (
        <div role="alert">
          <p>{getStandardErrorMessage(query.error)}</p>
          <button className="btn btn-sm" onClick={() => void query.refetch()}>
            تلاش مجدد
          </button>
        </div>
      )}
      {automaticSkills.map((skill) => {
        const run = query.data?.find((item) => item.name === skill.name);
        return (
          <details
            key={skill.name}
            className="rounded-lg border border-base-300 p-3"
          >
            <summary className="cursor-pointer leading-7">
              {skill.title}{" "}
              <span className="badge badge-outline ms-2">
                {run ? labels[run.status] : "هنوز اجرا نشده"}
              </span>
            </summary>
            {settings.data?.canManage && (
              <button
                type="button"
                className="btn btn-sm btn-outline my-2"
                disabled={execution.isPending}
                onClick={() => execution.mutate(skill.name)}
              >
                {execution.isPending && execution.variables === skill.name
                  ? "در حال اجرا…"
                  : run ? "اجرای دوباره" : "اجرا"}
              </button>
            )}
            {execution.variables === skill.name && execution.error && (
              <p role="alert">{getStandardErrorMessage(execution.error)}</p>
            )}
            {execution.variables === skill.name && execution.data === false && (
              <p role="status">
                بین دو اجرا برای همین پروژه دو دقیقه فاصله بگذارید و دوباره
                تلاش کنید.
              </p>
            )}
            {run ? (
              <>
                <p className="mb-3 text-xs">
                  آخرین اجرا: {formatPersianDate(run.updatedAt, { dateStyle: "medium", timeStyle: "short" })}
                </p>
                <Markdown>{run.report}</Markdown>
                {run.writingTopic && (
                  <Link
                    className="btn btn-sm btn-outline mt-3"
                    to="/p/$projectId/content"
                    params={{ projectId }}
                    search={{ mode: "article" }}
                    hash="topic-research"
                  >
                    بررسی نتیجه در بخش مقالات
                  </Link>
                )}
                <p className="mt-3 text-xs text-base-content/60">
                  ابزارهای فراخوانی‌شده (شامل تلاش ناموفق):{" "}
                  {run.tools.join("، ") || "تحلیل زمینهٔ ذخیره‌شده"}
                </p>
              </>
            ) : (
              <p className="text-sm">
                گزارش این مهارت هنوز ثبت نشده است.
              </p>
            )}
          </details>
        );
      })}
    </section>
  );
}
