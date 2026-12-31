import { ReportTools } from "./ReportTools";
import { ReviewAdditions } from "./ReviewAdditions";
import { ReadDiagnostics } from "./ReadDiagnostics";
import { formatPersianDate } from "@/shared/format";
import { Link } from "@tanstack/react-router";
import type { SkillRun } from "@/shared/automaticSkills";
import { Markdown } from "@/client/components/Markdown";
import { evaluateRun } from "@/shared/automationHealth";
import { MarketCheckPanel } from "./MarketCheckPanel";
export function ReportBody({
  current,
  projectId,
  canManage = false,
}: {
  current: SkillRun;
  projectId: string;
  canManage?: boolean;
}) {
  return (
    <div className="space-y-4 p-4">
      <p className="text-xs">
        {evaluateRun(current).label} ·{" "}
        {formatPersianDate(current.updatedAt, {
          dateStyle: "medium",
          timeStyle: "short",
        })}
      </p>
      {current.chargedCredits !== undefined && (
        <p className="text-sm">
          مبلغ کسرشده از شارژ اکانت ·{" "}
          {current.chargedCredits.toLocaleString("fa")} اعتبار
        </p>
      )}
      {current.additions && (
        <ReviewAdditions
          key={current.runId}
          projectId={projectId}
          run={current}
          canManage={canManage}
        />
      )}
      {current.qualified !== undefined && (
        <p>
          گزینه‌های دارای مسیر تماس و شواهد تحریریه ·{" "}
          {current.qualified.toLocaleString("fa")}
          {!!current.qualified &&
            current.chargedCredits !== undefined &&
            " · اعتبار به ازای هر گزینه " +
              (current.chargedCredits / current.qualified).toLocaleString("fa")}
        </p>
      )}
      <ReportTools run={current} projectId={projectId} />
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
      {(current.name === "link-prospecting" || current.name === "local-seo") &&
        (current.marketCheck ||
          (canManage && current.report.includes("صفحهٔ مبنا · "))) && (
          <MarketCheckPanel
            key={projectId + current.name + current.updatedAt}
            projectId={projectId}
            skill={current.name}
            updatedAt={current.updatedAt}
            saved={current.marketCheck}
            canManage={canManage}
          />
        )}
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
