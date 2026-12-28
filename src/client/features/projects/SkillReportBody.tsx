import { ReadDiagnostics } from "./ReadDiagnostics";
import { formatPersianDate } from "@/shared/format";
import { Link } from "@tanstack/react-router";
import type { SkillRun } from "@/shared/automaticSkills";
import { Markdown } from "@/client/components/Markdown";
import { statuses } from "./automationGuide";
export function ReportBody({
  current,
  projectId,
}: {
  current: SkillRun;
  projectId: string;
}) {
  return (
    <div className="space-y-4 p-4">
      <p className="text-xs">
        {statuses[current.status]} ·{" "}
        {formatPersianDate(current.updatedAt, {
          dateStyle: "medium",
          timeStyle: "short",
        })}
      </p>
      {current.chargedCredits !== undefined && (
        <p className="text-sm">
          کسر از اعتبار سازمان در این اجرا ·{" "}
          {current.chargedCredits.toLocaleString("fa")} اعتبار
        </p>
      )}
      <ReadDiagnostics current={current} />
      <div className="flex flex-wrap gap-2">
        {current.name === "seo-audit" && (
          <Link
            className="btn btn-sm"
            to="/p/$projectId/audit"
            params={{ projectId }}
            search={{ tab: "issues", auditId: current.auditId }}
          >
            {current.auditId ? "مشاهدهٔ ممیزی مبنا" : "رفتن به ممیزی سایت"}
          </Link>
        )}
        {current.name === "keyword-clustering" && (
          <Link
            className="btn btn-sm"
            to="/p/$projectId/clusters"
            params={{ projectId }}
          >
            مشاهدهٔ نقشهٔ پیلار و کلاستر
          </Link>
        )}
        {current.writingTopic && (
          <Link
            className="btn btn-sm"
            to="/p/$projectId/content"
            params={{ projectId }}
            search={{ mode: "article" }}
            hash="topic-research"
          >
            بررسی موضوع مقاله
          </Link>
        )}
        {[
          "competitor-analysis",
          "competitive-landscape",
          "seo-project-setup",
          "local-seo",
        ].includes(current.name) && (
          <Link
            className="btn btn-sm"
            to="/p/$projectId/context"
            params={{ projectId }}
          >
            ویرایش اطلاعات سایت و رقبا
          </Link>
        )}
      </div>
      <div className="overflow-x-auto text-sm [overflow-wrap:anywhere]">
        <Markdown>{current.report}</Markdown>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer">ابزارهای استفاده‌شده</summary>
        {current.tools.join("، ") || "ابزاری ثبت نشده است"}
      </details>
    </div>
  );
}
