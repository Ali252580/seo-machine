import { SkillSummary, SkillInfo } from "./SkillSummary";
import { ArrowLeft, ListFilter } from "lucide-react";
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
  const [attention, setAttention] = useState(false);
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
          "btn min-h-11 h-auto py-2 px-3 whitespace-normal " +
          (primary ? "btn-primary" : "btn-sm btn-outline border-base-300")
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
      <div className="overflow-hidden rounded-2xl border border-base-300 bg-base-100">
        <SkillSummary
          projectId={projectId}
          count={runs.length}
          enabled={!!settings.data?.skillsEnabled}
          usable={usable}
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-primary/5 border-y border-primary/10 p-4 sm:px-5">
          <div className="min-w-0">
            <span className="text-primary font-semibold text-xs">قدم بعدی</span>
            <h3 className="font-bold text-base mt-1">
              {next ? tasks[next][0] : "همهٔ گزارش‌ها به‌روزند"}
            </h3>
            {next && (
              <p className="text-sm leading-7 mt-1">
                {previous
                  ? evaluateRun(previous).label +
                    " · جزئیات را در گزارش ببینید."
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
            className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-start w-full text-sm leading-6 hover:bg-base-200/60"
            onClick={() => show(latest.name)}
          >
            <span className="text-xs text-base-content/70">آخرین اجرا</span>
            <span className="font-medium">{tasks[latest.name][0]}</span>
            <span className="text-xs">{evaluateRun(latest).label}</span>
            <span className="text-xs text-base-content/75">
              {formatPersianDate(latest.updatedAt, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
            <ArrowLeft size={16} className="ms-auto text-primary" aria-hidden />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <p className="text-sm leading-7 max-w-prose">
          {manage
            ? "دیدن گزارش رایگان است. اجرای بررسی جدید ممکن است اعتبار مصرف کند."
            : "فقط مدیر یا مالک حساب می‌تواند بررسی‌ها را اجرا کند."}
        </p>
        {usable < automaticSkills.length && (
          <button
            type="button"
            className={
              "btn btn-sm min-h-11 " +
              (attention ? "btn-primary" : "btn-outline border-base-300")
            }
            aria-pressed={attention}
            onClick={() => setAttention((v) => !v)}
          >
            <ListFilter size={16} aria-hidden />{" "}
            {attention ? "نمایش همهٔ بررسی‌ها" : "فقط موارد نیازمند پیگیری"} ·{" "}
            {(attention
              ? automaticSkills.length
              : automaticSkills.length - usable
            ).toLocaleString("fa")}
          </button>
        )}
      </div>
      {groups.map((group) => {
        const visible = group.skills.filter(
          (name) =>
            !attention ||
            usable === automaticSkills.length ||
            !evaluateRun(find(name)).usable,
        );
        if (!visible.length) return null;
        return (
          <div key={group.title} className="min-w-0">
            <div className="mb-2 flex flex-wrap gap-x-2 items-center justify-between">
              <h3 className="font-bold text-base">{group.title}</h3>
              {group.title === "وضعیت سایت" && (
                <button
                  className="btn btn-ghost btn-sm text-primary min-h-11 px-2"
                  disabled={check.isPending}
                  onClick={() => check.mutate()}
                >
                  {check.isPending ? "در حال دریافت…" : "تست اتصال سرچ کنسول"}
                </button>
              )}
              {group.title === "رقبا" && (
                <Link
                  className="btn btn-sm min-h-11 btn-ghost text-primary"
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
                {check.error
                  ? getStandardErrorMessage(check.error)
                  : check.data}{" "}
                <Link
                  to="/p/$projectId/search-performance"
                  params={{ projectId }}
                  className="link text-primary"
                >
                  گزارش عملکرد
                </Link>
              </p>
            )}
            <div className="divide-y divide-base-300 rounded-2xl border border-base-300 bg-base-100">
              {visible.map((name) => {
                const run = find(name);
                return (
                  <article key={name} className="px-3 py-4 sm:px-5">
                    <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-6 justify-between">
                      <SkillInfo name={name} run={run} />
                      <div className="flex items-center flex-wrap gap-2 lg:max-w-[44%] lg:justify-end max-sm:[&>button]:grow">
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
                  </article>
                );
              })}
            </div>
          </div>
        );
      })}
      <dialog
        className="modal"
        aria-labelledby="report-title"
        ref={dialog}
        onClose={() => setSelected(undefined)}
      >
        <div className="modal-box max-w-3xl p-0 [overflow-wrap:anywhere]">
          <div className="flex items-center justify-between bg-base-100 sticky top-0 z-10 gap-2 p-3 sm:p-4 border-b border-base-300">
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
            ? "btn btn-primary min-h-11 shrink-0"
            : "btn btn-sm btn-soft btn-primary min-h-11"
        }
        aria-label={"مشاهدهٔ گزارش " + tasks[name][0]}
        onClick={() => show(name)}
      >
        مشاهدهٔ گزارش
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
