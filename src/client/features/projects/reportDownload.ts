import type { SkillRun } from "@/shared/automaticSkills";
import { evaluateRun } from "@/shared/automationHealth";
export const filters = {
  all: "همه",
  review: "نیازمند بررسی",
  approved: "تأیید یا واگذار شده",
  archive: "منقضی",
  rejected: "رد یا لغو شده",
  done: "انجام‌شده",
};
export function groupFor(
  item: { decision?: string; validity?: string; plan?: { decision: string } },
  at?: string | null,
) {
  if (
    item.validity === "obsolete" ||
    item.validity === "needs_recheck" ||
    !at ||
    !(Date.parse(at) >= Date.now() - 30 * 86400000)
  )
    return "archive";
  if (["rejected", "cancelled"].includes(item.decision ?? ""))
    return "rejected";
  if (item.decision === "approved" || item.decision === "assigned")
    return "approved";
  if (item.decision || item.plan?.decision === "keep") return "done";
  return "review";
}
const cell = (value: string) =>
  '"' +
  value.replace(/^\s*[=+\-@]/u, (m) => "'" + m).replaceAll('"', '""') +
  '"';
import { summaryRows, type SlowSummary } from "@/shared/speed/summary";
export function downloadText(
  run: SkillRun,
  type: "csv" | "md",
  speed?: SlowSummary | null,
) {
  const rows = [
    ["گزارش", run.name],
    ["نسخه", run.runId ?? run.updatedAt],
    ["وضعیت", evaluateRun(run).label],
    ["زمان ثبت", run.updatedAt],
    ["تاریخ داده", run.observedAt ?? "نامشخص"],
    ["اعتبار", String(run.chargedCredits ?? "نامشخص")],
    ["منابع", run.tools.join("، ")],
    ["جزئیات", run.report],
    [
      "شواهد",
      JSON.stringify({
        scope: run.scope,
        audit: run.auditId,
        diagnostics: run.diagnostics,
        market: run.marketCheck,
      }),
    ],
  ];
  if (speed) rows.push(...summaryRows(speed));
  if (type === "csv")
    return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
  return rows
    .map(
      ([k, v]) =>
        "## " +
        k +
        "\n\n" +
        v
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replace(/]\(/g, "]\\("),
    )
    .join("\n\n");
}
