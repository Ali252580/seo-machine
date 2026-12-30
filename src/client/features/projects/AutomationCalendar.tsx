import { disclosure } from "./AutomationUI";
import { useQuery } from "@tanstack/react-query";
import { readSources } from "@/serverFunctions/automationSources";
import { calendar, type Policy } from "@/shared/automationPolicy";
import { automaticSkills } from "@/shared/automaticSkills";
import { getProjectSkillRuns } from "@/serverFunctions/automation";
import { formatPersianDate } from "@/shared/format";
export function useSources(projectId: string) {
  return useQuery({
    queryKey: ["automationOverview", projectId],
    queryFn: () => readSources({ data: { projectId } }),
    staleTime: 60000,
  });
}
export function AutomationCalendar({
  projectId,
  policy,
  enabled,
}: {
  projectId: string;
  policy: Policy;
  enabled: boolean;
}) {
  const { data } = useSources(projectId);
  const { data: runs } = useQuery({
    queryKey: ["automaticSkillRuns", projectId],
    queryFn: () => getProjectSkillRuns({ data: { projectId } }),
  });
  if (!runs) return null;
  const rows = calendar(runs, policy);
  return (
    <details className={disclosure}>
      <summary className="cursor-pointer font-bold">
        تقویم مهارت‌ها ·{" "}
        {enabled
          ? rows
              .filter((r) => r.due <= Date.now())
              .length.toLocaleString("fa") + " مورد در نوبت"
          : "متوقف"}
      </summary>
      <p>
        پایش روزانهٔ سرچ کنسول مستقل از مهارت‌هاست.{" "}
        {data?.monitor?.snapshot?.end
          ? "آخرین روز نهایی پایش " + data.monitor.snapshot.end
          : data?.monitor
            ? "دورهٔ نهایی ثبت نشده است."
            : "وضعیت اتصال مشخص نیست."}
      </p>
      <p>
        زمان‌های تخمینی بر اساس یک مهارت در روز از ساعت ۴ به وقت جهانی است. فعال
        بودن برنامه، بودجه و صف سازمان روی زمان واقعی اثر دارند.
      </p>
      <ul className="mt-3">
        {rows.map((r) => (
          <li
            key={r.name}
            className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[1fr_1fr_1fr] border-t border-base-300 py-3"
          >
            <strong>
              {automaticSkills.find((t) => t.name === r.name)?.title}
            </strong>
            <span>هر {r.days.toLocaleString("fa")} روز</span>
            <span>
              {enabled && r.late && (
                <span className="badge badge-soft badge-warning me-2">
                  گذشته از مهلت
                </span>
              )}
              {enabled
                ? formatPersianDate(new Date(r.eta).toISOString(), {
                    dateStyle: "medium",
                  })
                : "متوقف"}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
