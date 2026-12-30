import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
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
  const disabled = totalCount === 0 || exporting != null || metricsRefreshing;

  return (
    <WorkspaceTitle
      kind="saved"
      title="کلمات ذخیره‌شده"
      detail={
        metricsRefreshing
          ? "در حال دریافت آمار…"
          : exporting
            ? "در حال آماده‌سازی خروجی…"
            : totalCount.toLocaleString("fa") + " کلمه"
      }
    >
      <div className="flex flex-wrap gap-2 *:grow @[43rem]:shrink-0">
        <button
          type="button"
          className={headerAction}
          onClick={onRefreshMetrics}
          disabled={disabled || metricsRefreshing}
        >
          <RefreshCw
            className={metricsRefreshing ? "size-4 animate-spin" : "size-4"}
          />
          {metricsRefreshing ? (
            "در حال به‌روزرسانی…"
          ) : (
            <span>
              به‌روزرسانی آمار
              <span className="sr-only @[21rem]:not-sr-only"> کلمات</span>
            </span>
          )}
        </button>
        <PortalMenu
          ariaLabel="خروجی کلمات ذخیره‌شده"
          disabled={disabled}
          triggerClassName={headerAction}
          menuClassName="w-56"
          triggerContent={
            <>
              {exporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              خروجی{" "}
              <ChevronDown className="hidden size-3 opacity-60 @[20rem]:block" />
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
    </WorkspaceTitle>
  );
}
