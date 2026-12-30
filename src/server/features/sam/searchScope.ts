import { readSearchPerformanceChanges } from "../gsc/readSearchPerformanceChanges";
import { diagnose } from "@/shared/searchDecision";
import { policyFor } from "./automationJournal";
export const readProjectChanges = (projectId: string) =>
  readSearchPerformanceChanges({
    projectId,
    dimension: "page",
    dateRange: "last_28_days",
    filters: [{ dimension: "country", operator: "equals", expression: "irn" }],
  });
export async function searchReview(projectId: string) {
  const report = await readProjectChanges(projectId);
  if (!report.connected)
    return {
      status: "needs_input" as const,
      report: "اتصال سرچ کنسول در دسترس نیست.",
    };
  const policy = await policyFor(projectId);
  const { periods, groups, scope } = report;
  const { current, previous } = periods;
  const lines = groups.losses
    .slice(0, 5)
    .flatMap(({ key, current: a, previous: b }) => {
      if (!a || !b) return [];
      const decision = diagnose(b, a, policy);
      return [
        key +
          "\n\nکلیک از " +
          b.clicks.toLocaleString("fa") +
          " به " +
          a.clicks.toLocaleString("fa") +
          " · " +
          decision.instruction,
      ];
    });
  const note = groups.sample.common
    ? "در ردیف‌های مشترک افتی دیده نشد."
    : "دادهٔ مشترک برای مقایسه کافی نبود.";
  return {
    status:
      !groups.sample.common || scope.truncated
        ? ("partial" as const)
        : ("reviewed" as const),
    observedAt: current.endDate + "T00:00:00.000Z",
    scope,
    report: [
      "ایران · صفحات وب · همهٔ دستگاه‌ها · دادهٔ نهایی بر مبنای زمان اقیانوس آرام",
      previous.startDate +
        " تا " +
        previous.endDate +
        " / " +
        current.startDate +
        " تا " +
        current.endDate,
      groups.sample.common.toLocaleString("fa") +
        " صفحهٔ مشترک · دادهٔ ردیف‌های برتر است. نبود سطر به معنی صفر نیست.",
      ...(lines.length ? lines : [note]),
    ]
      .join("\n\n")
      .slice(0, 12000),
  };
}
