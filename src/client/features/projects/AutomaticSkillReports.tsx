import { evaluateRun } from "@/shared/automationHealth";
import { ReportBody } from "./SkillReportBody";
import { ClusteringPreview } from "./ClusteringPreview";
import { formatPersianDate } from "@/shared/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { automaticSkills, type AutomaticSkill } from "@/shared/automaticSkills";
import {
  checkSetupSearchConsole,
  getProjectAutomation,
  getProjectSkillRuns,
  runProjectSkill,
} from "@/serverFunctions/automation";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

import { useState, useRef } from "react";
import { runMessage, guide, groups, tasks } from "./automationGuide";
export function AutomaticSkillReports({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const settings = useSettings(projectId);
  const query = useRuns(projectId);
  const check = useMutation({
    mutationFn: () => checkSetupSearchConsole({ data: { projectId } }),
  });
  const execution = useMutation({
    mutationFn: ({
      skill,
      analyst,
    }: {
      skill: AutomaticSkill;
      analyst: boolean;
    }) =>
      runProjectSkill({
        data: {
          projectId,
          skill,
          analyst,
          revision: settings.data?.policy.revision,
          saveClusters: false,
          saveNewPages: false,
        },
      }),
    onSuccess: async () => {
      void queryClient.invalidateQueries({
        queryKey: ["projectContext", projectId],
      });
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({
          queryKey: ["automationHistory", projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["contentClusters", projectId],
        }),
        settings.refetch(),
        queryClient.invalidateQueries({
          queryKey: ["scheduledWritingTopic", projectId],
        }),
      ]);
    },
  });
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<AutomaticSkill>();
  function show(name: AutomaticSkill) {
    if (!dialog.current || dialog.current.closest("[hidden]")) return;
    setSelected(name);
    dialog.current.showModal();
  }
  if (query.isPending || settings.isPending)
    return <p role="status">در حال دریافت گزارش‌ها…</p>;
  if (query.error || settings.error)
    return (
      <div role="alert">
        {getStandardErrorMessage(query.error || settings.error)}{" "}
        <button
          className="btn btn-sm"
          onClick={() => {
            void query.refetch();
            void settings.refetch();
          }}
        >
          تلاش مجدد
        </button>
      </div>
    );
  const runs = query.data ?? [];
  const { next: incomplete, latest } = guide(runs);
  const usable = runs.filter((r) => evaluateRun(r).usable).length;
  const next = incomplete ?? runs.find((r) => !evaluateRun(r).usable)?.name;
  const find = (name?: AutomaticSkill) => runs.find((r) => r.name === name);
  const current = find(selected);
  const previous = find(next);
  const manage = settings.data?.canManage;
  const issue = execution.error
    ? getStandardErrorMessage(execution.error)
    : execution.data === false
      ? "گزارش جدید ثبت نشد. اگر بررسی دیگری در حال اجراست تا پایان آن صبر کنید. تکرار همین بررسی دو دقیقه فاصله می‌خواهد."
      : null;
  function start(name: AutomaticSkill, primary = false, analyst = false) {
    if (!manage) return null;
    const label = executionLabel(name, analyst, !!find(name));
    return (
      <button
        className={
          "btn min-h-10 " + (primary ? "btn-primary" : "btn-sm btn-outline")
        }
        aria-label={label + " برای " + tasks[name][0]}
        disabled={execution.isPending}
        onClick={() => {
          const last = find(name)?.chargedCredits;
          const balance = settings.data?.creditBalance;
          const message = runMessage(
            name,
            balance,
            last,
            settings.data?.policy,
            analyst,
          );
          if (!window.confirm(message)) return;
          dialog.current?.close();
          execution.mutate(
            { skill: name, analyst },
            {
              onSuccess: (ok) => {
                if (ok) show(name);
              },
            },
          );
        }}
      >
        {execution.isPending && execution.variables?.skill === name
          ? "در حال اجرا…"
          : label}
      </button>
    );
  }
  const report = reportButton(show);
  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4 space-y-3">
        <progress
          aria-label="گزارش‌های تازه و قابل استفاده"
          max={automaticSkills.length}
          value={usable}
          className="progress progress-primary w-full"
        />
        <div className="flex flex-wrap items-center gap-2 justify-between text-sm">
          <span>
            {runs.length.toLocaleString("fa")} از{" "}
            {automaticSkills.length.toLocaleString("fa")} بررسی سابقه دارند ·{" "}
            {usable.toLocaleString("fa")} گزارش تازه و قابل استفاده
          </span>
          <Link
            className="btn btn-ghost min-h-11 text-xs"
            to="/p/$projectId/recommendations"
            params={{ projectId }}
            hash="seo-schedule"
          >
            اجرای روزانه {settings.data?.skillsEnabled ? "روشن" : "خاموش"} است
          </Link>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg">
              {next
                ? "قدم بعدی · " + tasks[next][0]
                : "گزارش‌ها در بازهٔ اعتبارند"}
            </h2>
            {next && (
              <p className="text-sm leading-6 mt-1">
                {previous
                  ? evaluateRun(previous).label +
                    ". برای دیدن علت، گزارش را باز کنید."
                  : tasks[next][1]}
              </p>
            )}
          </div>
          {next
            ? previous
              ? report(next, true)
              : start(next, true)
            : latest && report(latest.name, true)}
        </div>
        {issue && execution.variables?.skill === next && (
          <p role="alert" className="text-sm">
            {issue}
          </p>
        )}
        {latest && (
          <button
            className="text-start text-xs leading-6 underline underline-offset-4"
            onClick={() => show(latest.name)}
          >
            آخرین اجرا · {tasks[latest.name][0]} · {evaluateRun(latest).label} ·{" "}
            {formatPersianDate(latest.updatedAt, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </button>
        )}
      </div>
      <p className="text-xs leading-6">
        {manage
          ? "اجرای بررسی‌ها ممکن است از اعتبار سازمان کم کند. مشاهدهٔ گزارش رایگان است."
          : "فقط مدیر یا مالک حساب می‌تواند بررسی‌ها را اجرا کند."}
      </p>
      {groups.map((group) => (
        <div key={group.title}>
          <div className="mb-1 flex justify-between items-center">
            <h3 className="font-bold">{group.title}</h3>
            {group.title === "وضعیت سایت" && (
              <button
                className="btn btn-ghost btn-sm text-primary text-xs"
                disabled={check.isPending}
                onClick={() => check.mutate()}
              >
                {check.isPending ? "در حال دریافت…" : "تست اتصال سرچ کنسول"}
              </button>
            )}
            {group.title === "رقبا" && (
              <Link
                className="link text-xs"
                to="/p/$projectId/context"
                params={{ projectId }}
              >
                ویرایش رقبا
              </Link>
            )}
          </div>
          {manage &&
            group.skills.some((skill) => skill === "keyword-clustering") && (
              <ClusteringPreview key={projectId} projectId={projectId} />
            )}
          {group.title === "وضعیت سایت" && (check.data || check.error) && (
            <p
              role="status"
              className="text-sm mb-2 p-3 rounded-xl bg-base-200"
            >
              {check.error ? getStandardErrorMessage(check.error) : check.data}{" "}
              <Link
                to="/p/$projectId/search-performance"
                params={{ projectId }}
                className="link text-primary"
              >
                گزارش عملکرد
              </Link>
            </p>
          )}
          <div className="divide-y divide-base-300 rounded-xl border border-base-300 bg-base-100">
            {group.skills.map((name) => {
              const run = find(name);
              return (
                <div key={name} className="px-3 py-2">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold">
                          {tasks[name][0]}
                        </h4>
                        <span
                          className={
                            "text-xs " +
                            (!run
                              ? "text-base-content/60"
                              : run.status === "reviewed"
                                ? "text-success"
                                : "font-semibold text-base-content")
                          }
                        >
                          {run ? evaluateRun(run).label : "اجرا نشده"}
                        </span>
                        {run && (
                          <span className="text-xs text-base-content/65">
                            {formatPersianDate(run.updatedAt, {
                              dateStyle: "short",
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-6 text-base-content/75">
                        {tasks[name][1]}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2 justify-end">
                      {run && report(name)}
                      {start(name)}
                      {name === "seo-coach" && start(name, false, true)}
                    </div>
                  </div>
                  {issue && execution.variables?.skill === name && (
                    <p role="alert" className="text-sm mt-2">
                      {issue}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <dialog
        className="modal"
        aria-labelledby="report-title"
        ref={dialog}
        onClose={() => setSelected(undefined)}
      >
        <div className="modal-box max-w-3xl p-0">
          <div className="flex items-center justify-between bg-base-100 sticky top-0 p-4 border-b border-base-300">
            <h2 className="font-bold" id="report-title">
              {selected && tasks[selected][0]}
            </h2>
            <button
              className="btn btn-sm"
              onClick={() => dialog.current?.close()}
            >
              بستن
            </button>
          </div>
          {current && (
            <ReportBody
              current={current}
              projectId={projectId}
              canManage={!!manage}
            />
          )}
        </div>
      </dialog>
    </section>
  );
}

function useSettings(projectId: string) {
  return useQuery({
    queryKey: ["projectAutomation", projectId],
    queryFn: () => getProjectAutomation({ data: { projectId } }),
    refetchInterval: 60000,
  });
}

function useRuns(projectId: string) {
  return useQuery({
    queryKey: ["automaticSkillRuns", projectId],
    queryFn: () => getProjectSkillRuns({ data: { projectId } }),
    refetchInterval: 60000,
  });
}

function reportButton(show: (name: AutomaticSkill) => void) {
  return function report(name: AutomaticSkill, primary = false) {
    return (
      <button
        className={
          primary
            ? "btn btn-primary"
            : "btn btn-sm btn-ghost text-primary min-h-10"
        }
        aria-label={"مشاهدهٔ گزارش " + tasks[name][0]}
        onClick={() => show(name)}
      >
        {primary ? "مشاهدهٔ گزارش" : "گزارش"}
      </button>
    );
  };
}

function executionLabel(
  name: AutomaticSkill,
  analyst: boolean,
  hasRun: boolean,
) {
  const label = analyst
    ? "تحلیل تکمیلی با اعتبار"
    : name === "keyword-clustering"
      ? "اجرا و پیش‌نمایش نقشه"
      : name === "seo-project-setup"
        ? "اجرا و پیش‌نمایش صفحات"
        : hasRun
          ? "اجرای دوباره"
          : "اجرا";
  return label;
}
