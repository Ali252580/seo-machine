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
      runProjectSkill({
        data: { projectId, skill, saveNewPages: skill === "seo-project-setup" },
      }),
    onSuccess: async () => {
      void queryClient.invalidateQueries({
        queryKey: ["projectContext", projectId],
      });
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({
          queryKey: ["scheduledWritingTopic", projectId],
        }),
      ]);
    },
  });
  return (
    <section className="space-y-2 rounded-xl border border-base-300 p-3">
      <h2 className="text-lg font-bold">اجرا و گزارش مهارت‌های سئو</h2>
      <p className="text-xs leading-6">
        مهارت را انتخاب کنید و «اجرا» را بزنید. نتیجه در پروژه ثبت می‌شود و ممکن
        است از اعتبار سازمان کسر شود.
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
            className="rounded-lg border border-base-300 px-3 py-2"
          >
            <summary className="cursor-pointer leading-7">
              {skill.title}{" "}
              <span className="badge badge-outline ms-2">
                {run ? labels[run.status] : "هنوز اجرا نشده"}
              </span>
            </summary>
            {skill.name === "seo-project-setup" && (
              <p className="text-xs leading-6 mt-2">
                اجرای دستی تا ۱۵ صفحهٔ کلیدی جدید را به شناخت‌نامه اضافه می‌کند.
                اطلاعات قبلی تغییر نمی‌کند.
              </p>
            )}
            {settings.data?.canManage && (
              <button
                type="button"
                className="btn btn-sm btn-outline my-2"
                disabled={execution.isPending}
                onClick={() => execution.mutate(skill.name)}
              >
                {execution.isPending && execution.variables === skill.name
                  ? "در حال اجرا…"
                  : skill.name === "seo-project-setup"
                    ? "اجرا و ثبت صفحات جدید"
                    : run
                      ? "اجرای دوباره"
                      : "اجرا"}
              </button>
            )}
            {execution.variables === skill.name && execution.error && (
              <p role="alert">{getStandardErrorMessage(execution.error)}</p>
            )}
            {execution.variables === skill.name && execution.data === false && (
              <p role="status">بین دو اجرای پروژه دو دقیقه صبر کنید.</p>
            )}
            {run ? (
              <>
                <p className="mb-3 text-xs">
                  آخرین اجرا:{" "}
                  {formatPersianDate(run.updatedAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
                <div className="max-w-full overflow-x-auto text-sm [overflow-wrap:anywhere]">
                  <Markdown>{run.report}</Markdown>
                </div>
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
                <details className="mt-3 text-xs text-base-content/60">
                  <summary className="cursor-pointer">جزئیات اجرا</summary>
                  ابزارهای فراخوانی‌شده (شامل تلاش ناموفق):{" "}
                  {run.tools.join("، ") || "تحلیل زمینهٔ ذخیره‌شده"}
                </details>
              </>
            ) : (
              <p className="text-sm">گزارش این مهارت هنوز ثبت نشده است.</p>
            )}
          </details>
        );
      })}
    </section>
  );
}
