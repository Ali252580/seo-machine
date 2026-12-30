import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
import { formatPersianDate } from "@/shared/format";
import { FileWarning, Info, TriangleAlert } from "lucide-react";
import type { LighthouseMetrics, LighthouseScores } from "./types";
import { LighthouseIssuesSummary } from "./LighthouseIssuesSummary";

export function LighthouseIssuesHeader({
  backLabel,
  onBack,
  scannedAt,
  finalUrl,
  scores,
  metrics,
  severityCounts,
}: {
  backLabel: string;
  onBack: () => void;
  scannedAt?: string;
  finalUrl?: string;
  scores?: LighthouseScores | null;
  metrics?: LighthouseMetrics | null;
  severityCounts: { critical: number; warning: number; info: number };
}) {
  return (
    <>
      <WorkspaceTitle
        kind="audit"
        title="ایرادهای Lighthouse"
        detail={
          <div className="min-w-0">
            <bdi className="block truncate" title={finalUrl} dir="ltr">
              {finalUrl ?? "در حال دریافت آدرس…"}
            </bdi>
            {scannedAt && (
              <span>
                زمان بررسی:{" "}
                {formatPersianDate(scannedAt, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            )}
          </div>
        }
      >
        <button className={headerAction} onClick={onBack}>
          بازگشت به {backLabel}
        </button>
      </WorkspaceTitle>
      <div className="card bg-base-100 border border-base-300">
        <div className="card-body p-3 sm:p-5 gap-4">
          <LighthouseIssuesSummary scores={scores} metrics={metrics} />
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="badge border border-error/30 bg-error/10 text-base-content gap-1">
              <FileWarning className="size-3" />
              بحرانی {severityCounts.critical.toLocaleString("fa")}
            </span>
            <span className="badge border border-warning/30 bg-warning/10 text-base-content gap-1">
              <TriangleAlert className="size-3" />
              هشدار {severityCounts.warning.toLocaleString("fa")}
            </span>
            <span className="badge border border-info/30 bg-info/10 text-base-content gap-1">
              <Info className="size-3" />
              اطلاع {severityCounts.info.toLocaleString("fa")}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
