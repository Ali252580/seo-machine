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
        <h1 className="text-2xl font-semibold">کلمات ذخیره‌شده</h1>
        <p className="text-sm text-base-content/70">
          ایده‌های تحقیق کلمات کلیدی را ذخیره کنید، با برچسب‌ها مرتب کنید و برای
          برنامه‌ریزی محتوا به آن‌ها برگردید.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <PortalMenu
          ariaLabel={
            metricsRefreshing ? "در حال به‌روزرسانی…" : "عملیات کلمات ذخیره‌شده"
          }
          disabled={disabled || metricsRefreshing}
          triggerClassName="btn btn-ghost btn-sm gap-1.5"
          menuClassName="w-64"
          triggerContent={
            <>
              <RefreshCw
                className={`size-4 ${metricsRefreshing ? "animate-spin" : ""}`}
              />
              {metricsRefreshing ? "در حال به‌روزرسانی…" : "عملیات"}
              <ChevronDown className="size-3 opacity-60" />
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
                    onRefreshMetrics();
                  }}
                  disabled={disabled || metricsRefreshing}
                >
                  <RefreshCw className="size-4" />
                  <span className="flex flex-col items-start">
                    <span>به‌روزرسانی آمار کلمات</span>
                    <span className="text-xs text-base-content/50">
                      حجم جست‌وجو، سختی و هزینهٔ هر کلیک
                    </span>
                  </span>
                </button>
              </li>
            </>
          )}
        </PortalMenu>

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
