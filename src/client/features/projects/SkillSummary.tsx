import { CheckCircle2, CircleAlert, Clock3 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { evaluateRun } from "@/shared/automationHealth";
import { automaticSkills, type AutomaticSkill } from "@/shared/automaticSkills";
import { formatPersianDate } from "@/shared/format";
import { tasks } from "./automationGuide";
export function SkillSummary({
  projectId,
  count,
  enabled,
  usable,
}: {
  projectId: string;
  count: number;
  enabled: boolean;
  usable: number;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 sm:px-5 pt-3">
        <h2 className="text-base font-bold">وضعیت بررسی‌ها</h2>
        <Link
          className="inline-flex gap-1.5 items-center text-primary text-sm min-h-11"
          to="/p/$projectId/recommendations"
          params={{ projectId }}
          hash="seo-schedule"
        >
          <Clock3 size={15} aria-hidden />
          اجرای روزانه {enabled ? "روشن" : "خاموش"}
        </Link>
      </div>
      <div className="px-3 sm:px-5 pb-4">
        <div className="flex flex-wrap justify-between items-center gap-x-3 gap-y-1 text-sm leading-7">
          <span>
            {count.toLocaleString("fa")} از{" "}
            {automaticSkills.length.toLocaleString("fa")} بررسی اجرا شده
          </span>
          <span className="font-semibold">
            {usable.toLocaleString("fa")} گزارش قابل استفاده
          </span>
        </div>
        <progress
          aria-label="گزارش‌های تازه و قابل استفاده"
          max={automaticSkills.length}
          value={usable}
          className="progress progress-primary w-full h-1.5 mt-2 block"
        />
      </div>
    </>
  );
}
export function SkillInfo({
  name,
  run,
}: {
  name: AutomaticSkill;
  run: Parameters<typeof evaluateRun>[0];
}) {
  const state = evaluateRun(run);
  const Icon = !run ? Clock3 : state.usable ? CheckCircle2 : CircleAlert;
  const tone = !run
    ? "bg-base-200"
    : state.usable
      ? "bg-success/10"
      : "bg-warning/15";
  return (
    <div className="min-w-0 space-y-2">
      <h4 className="font-bold text-[0.95rem] leading-6">{tasks[name][0]}</h4>
      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs leading-5">
        <span
          className={
            "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium " +
            tone
          }
        >
          <Icon size={14} className="shrink-0" aria-hidden />
          {run ? state.label : "اجرا نشده"}
        </span>
        {run && (
          <time dateTime={run.updatedAt} className="text-base-content/75">
            {formatPersianDate(run.updatedAt, { dateStyle: "medium" })}
          </time>
        )}
      </div>
      <p className="text-sm leading-7 text-base-content/80 max-w-prose">
        {tasks[name][1]}
      </p>
    </div>
  );
}
