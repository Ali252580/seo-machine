import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { PortalMenu } from "@/client/components/PortalMenu";
import {
  ChevronDown,
  Download,
  FileDown,
  Loader2,
  RefreshCw,
  Sheet,
} from "lucide-react";

export function SavedKeywordsHeader({
  totalCount,
  exporting,
  metricsRefreshing,
  onExportCsv,
  onExportSheets,
  onRefreshMetrics,
}: {
  totalCount: number;
  exporting: "csv" | "sheets" | null;
  metricsRefreshing: boolean;
  onExportCsv: () => void;
  onExportSheets: () => void;
  onRefreshMetrics: () => void;
}) {
  const disabled = totalCount === 0 || exporting != null;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <WorkspaceTitle
          kind="saved"
          detail={totalCount.toLocaleString("fa") + " کلمه"}
        >
          کلمات ذخیره‌شده
        </WorkspaceTitle>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-sm btn-outline gap-1.5"
          onClick={onRefreshMetrics}
          disabled={disabled || metricsRefreshing}
        >
          <RefreshCw
            className={metricsRefreshing ? "size-4 animate-spin" : "size-4"}
          />
          {metricsRefreshing ? "در حال به‌روزرسانی…" : "به‌روزرسانی آمار کلمات"}
        </button>
        <PortalMenu
          ariaLabel="خروجی کلمات ذخیره‌شده"
          disabled={disabled}
          triggerClassName="btn btn-ghost btn-sm gap-1.5"
          menuClassName="w-56"
          triggerContent={
            <>
              {exporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              خروجی <ChevronDown className="size-3 opacity-60" />
            </>
          }
        >
          {(close) => (
            <>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onExportSheets();
                  }}
                  disabled={disabled}
                >
                  <Sheet className="size-4" />
                  خروجی به گوگل شیت
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onExportCsv();
                  }}
                  disabled={disabled}
                >
                  <FileDown className="size-4" />
                  دریافت فایل CSV
                </button>
              </li>
            </>
          )}
        </PortalMenu>
      </div>
    </div>
  );
}
