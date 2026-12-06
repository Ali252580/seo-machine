import { PortalMenu } from "@/client/components/PortalMenu";
import { useState } from "react";
import {
  ChevronDown,
  Download,
  Gauge,
  MoreHorizontal,
  Sheet,
} from "lucide-react";
import type { CsvValue } from "@/client/lib/csv";
import { exportTableToSheets } from "@/client/lib/exportToSheets";
import type { BacklinksSearchState } from "./backlinksPageTypes";
import { exportBacklinksTabCsv } from "./export";

export function BacklinksExportMenu({
  activeTab,
  exportTarget,
  headers,
  rows,
}: {
  activeTab: BacklinksSearchState["tab"];
  exportTarget: string;
  headers: string[];
  rows: CsvValue[][];
}) {
  const [isExportingSheets, setIsExportingSheets] = useState(false);
  const canExport = rows.length > 0 && !isExportingSheets;

  const handleExportToSheets = async () => {
    if (!canExport) return;
    setIsExportingSheets(true);
    try {
      await exportTableToSheets({
        headers,
        rows,
        feature: `backlinks_${activeTab}`,
      });
    } finally {
      setIsExportingSheets(false);
    }
  };

  return (
    <PortalMenu
      ariaLabel="خروجی گرفتن از جدول بک‌لینک‌ها"
      disabled={!canExport}
      triggerClassName="btn btn-sm btn-ghost gap-1"
      menuClassName="w-56"
      triggerContent={
        <>
          <Download className="size-4" />
          خروجی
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
                void handleExportToSheets();
              }}
              disabled={!canExport}
            >
              {isExportingSheets ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <Sheet className="size-4" />
              )}
              خروجی به گوگل شیت
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                close();
                exportBacklinksTabCsv({
                  tab: activeTab,
                  target: exportTarget,
                  headers,
                  rows,
                });
              }}
              disabled={rows.length === 0}
            >
              <Download className="size-4" />
              خروجی CSV
            </button>
          </li>
        </>
      )}
    </PortalMenu>
  );
}

export function BacklinksActionsMenu({
  isLoadingRatings,
  loadRatings,
  ratableDomains,
}: {
  isLoadingRatings: boolean;
  loadRatings: (domains: string[]) => void | Promise<void>;
  ratableDomains: string[];
}) {
  return (
    <PortalMenu
      ariaLabel="اقدامات جدول بک‌لینک‌ها"
      disabled={isLoadingRatings || ratableDomains.length === 0}
      triggerClassName="btn btn-sm btn-ghost btn-square"
      menuClassName="w-52"
      triggerContent={<MoreHorizontal className="size-4" />}
    >
      {(close) => (
        <>
          <li>
            <button
              type="button"
              onClick={() => {
                close();
                void loadRatings(ratableDomains);
              }}
              disabled={isLoadingRatings}
              title="دریافت رتبه دامنه Ahrefs برای دامنه‌های جدول"
            >
              {isLoadingRatings ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <Gauge className="size-4" />
              )}
              Ahrefs DR
            </button>
          </li>
        </>
      )}
    </PortalMenu>
  );
}
