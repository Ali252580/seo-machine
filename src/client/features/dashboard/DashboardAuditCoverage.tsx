import { Link } from "@tanstack/react-router";
import type { DashboardAuditSummary } from "@/server/features/dashboard/services/DashboardService";
import { formatDay } from "./cardParts";
import { formatCount } from "../search-performance/SearchPerformanceColumns";
export function DashboardAuditCoverage({
  audit,
  projectId,
}: {
  audit: DashboardAuditSummary;
  projectId: string;
}) {
  return (
    <>
      {" "}
      {audit.status === "completed" && audit.coverage && (
        <p className="mb-3 text-sm leading-7">
          {audit.coverage.discovered === null
            ? "پوشش خزش نامشخص است."
            : formatCount(audit.coverage.discovered) +
              " نشانی کشف‌شده · " +
              formatCount(audit.coverage.pending ?? 0) +
              " بررسی‌نشده · " +
              formatCount(audit.coverage.skipped ?? 0) +
              " مستثنا"}
        </p>
      )}
      {audit.comparison && (
        <Link
          to="/p/$projectId/audit"
          params={{ projectId }}
          search={{ auditId: audit.id, tab: "issues" }}
          className="block mb-3 text-sm text-primary leading-7"
        >
          مقایسه با {formatDay(audit.comparison.before)} ·{" "}
          {formatCount(audit.comparison.counts.persistent)} ایراد تکراری ·{" "}
          {formatCount(audit.comparison.counts.unknown)} نیازمند بازآزمایی ·{" "}
          {formatCount(audit.comparison.counts.absent)} دیگر دیده نشد
        </Link>
      )}
    </>
  );
}
