import { formatPersianDate } from "@/shared/format";
import { copyTextToClipboard } from "@/client/lib/clipboard";
import { useMemo, useState } from "react";
import { Copy, Download, Loader2 } from "lucide-react";
import { buildHistoryRows, deriveDevices } from "./keywordHistory";
import { sortBy } from "remeda";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { Modal } from "@/client/components/Modal";
import { buildCsv, downloadCsv } from "@/client/lib/csv";
import { captureClientEvent } from "@/client/lib/posthog";
import { getRankKeywordHistory } from "@/serverFunctions/rank-tracking";
import type { RankKeywordHistoryPoint } from "@/serverFunctions/rank-tracking";
import { rankTargetLabel } from "@/shared/keyword-locations";
import { csvChange, DeviceRankCell } from "./RankTrackingTableParts";
import {
  RankTrendChart,
  TrendRangeToggle,
  type TrendSeries,
} from "./RankTrackingTrendChart";

const DEVICE_STYLE: Record<
  "desktop" | "mobile",
  { label: string; color: string }
> = {
  desktop: { label: "دسکتاپ", color: "#2563eb" },
  mobile: { label: "موبایل", color: "#14b8a6" },
};

export interface KeywordTrendTarget {
  trackingKeywordId: string;
  keyword: string;
}

export function KeywordTrendModal({
  target,
  projectId,
  configId,
  domain,
  locationCode,
  locationName,
  serpDepth,
  onClose,
}: {
  target: KeywordTrendTarget;
  projectId: string;
  configId: string;
  domain: string;
  locationCode: number;
  locationName?: string;
  serpDepth: number;
  onClose: () => void;
}) {
  const [sinceDays, setSinceDays] = useState(730);

  const {
    data: history,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: [
      "rankKeywordHistory",
      projectId,
      configId,
      target.trackingKeywordId,
      sinceDays,
    ],
    queryFn: () =>
      getRankKeywordHistory({
        data: {
          projectId,
          configId,
          trackingKeywordId: target.trackingKeywordId,
          sinceDays,
        },
      }),
  });

  const points = useMemo(() => history ?? [], [history]);
  const devices = useMemo(() => deriveDevices(points), [points]);

  // A single run yields one point per device, so for a both-devices config
  // `points.length` is 2 after one check. The trend only fills in once any one
  // device has 2+ checks, so gate the empty state on the per-device count.
  const maxPerDevice = useMemo(
    () =>
      devices.length === 0
        ? 0
        : Math.max(
            ...devices.map((d) => points.filter((p) => p.device === d).length),
          ),
    [points, devices],
  );

  const series: TrendSeries[] = devices.map((device) => ({
    dataKey: device,
    name: DEVICE_STYLE[device].label,
    color: DEVICE_STYLE[device].color,
    strokeDasharray: "4 3",
  }));

  const chartData = useMemo(
    () => buildChartData(points, serpDepth),
    [points, serpDepth],
  );

  // Keys ("<ts>:<device>") whose plotted point sits in the bottom band because
  // the real position was null — so the tooltip can say "Not in top N"
  // unambiguously even when a genuine position equals serpDepth.
  const bottomBandKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const p of points) {
      if (p.position === null) {
        keys.add(`${new Date(p.checkedAt).getTime()}:${p.device}`);
      }
    }
    return keys;
  }, [points]);

  const historyRows = useMemo(() => buildHistoryRows(points), [points]);

  const exportRows = () =>
    historyRows.map((r) => [
      new Date(r.checkedAt).toISOString(),
      DEVICE_STYLE[r.device].label,
      r.position ?? "",
      r.position === null || r.previousPosition === null
        ? ""
        : csvChange(r.position, r.previousPosition),
      r.runId,
      "rank-tracking",
      r.position === null ? "NOT_FOUND_WITHIN_DEPTH" : "FOUND",
      serpDepth,
    ]);

  const handleCopy = async () => {
    const headers = [
      "Date",
      "Device",
      "Position",
      "Change vs previous",
      "Run ID",
      "Source",
      "Status",
      "Configured depth",
    ];
    if (!(await copyTextToClipboard(buildCsv(headers, exportRows())))) return;
    toast.success("در کلیپ‌بورد کپی شد");
    captureClientEvent("rank_tracking:keyword_trend_copy");
  };

  const handleExport = () => {
    const headers = [
      "Date",
      "Device",
      "Position",
      "Change vs previous",
      "Run ID",
      "Source",
      "Status",
      "Configured depth",
    ];
    downloadCsv(
      `rank-history-${slugify(target.keyword)}.csv`,
      buildCsv(headers, exportRows()),
    );
    captureClientEvent("rank_tracking:keyword_trend_export");
  };

  return (
    <Modal
      onClose={onClose}
      labelledBy="keyword-trend-title"
      maxWidth="max-w-3xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="keyword-trend-title" className="text-lg font-semibold">
            {target.keyword}
          </h3>
          <p className="text-xs text-base-content/60">
            {domain} &middot; {rankTargetLabel({ locationCode, locationName })}{" "}
            &middot; تغییرات رتبه در زمان
          </p>
        </div>
        <TrendRangeToggle value={sinceDays} onChange={setSinceDays} />
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="size-5 animate-spin text-base-content/50" />
        </div>
      ) : isError ? (
        <div role="alert" className="alert alert-error">
          <span>تاریخچه دریافت نشد؛ این خطا به معنی نبود رتبه نیست.</span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            تلاش دوباره
          </button>
        </div>
      ) : maxPerDevice <= 1 ? (
        <EmptyState count={maxPerDevice} />
      ) : (
        <>
          <RankTrendChart
            data={chartData}
            series={series}
            serpDepth={serpDepth}
            showBottomBand
            renderTooltip={(label, entries) => (
              <ChartTooltip
                label={label}
                entries={entries}
                serpDepth={serpDepth}
                bottomBandKeys={bottomBandKeys}
              />
            )}
          />

          <div className="flex items-center justify-end gap-2">
            <button className="btn btn-ghost btn-xs gap-1" onClick={handleCopy}>
              <Copy className="size-3.5" />
              کپی
            </button>
            <button
              className="btn btn-ghost btn-xs gap-1"
              onClick={handleExport}
            >
              <Download className="size-3.5" />
              دریافت CSV
            </button>
          </div>

          <div
            role="region"
            tabIndex={0}
            aria-label="تاریخچهٔ رتبه"
            className="max-h-80 overflow-auto rounded-lg border border-base-300"
          >
            <table className="table table-sm">
              <thead className="sticky top-0 bg-base-100">
                <tr>
                  <th>زمان به وقت تهران و شناسهٔ بررسی</th>
                  {<th>دستگاه</th>}
                  <th>رتبه</th>
                  <th>تغییر نسبت به بررسی قبل</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((r, idx) => {
                  // No prior ranking to compare against (first check, or the
                  // previous check was unranked): show the lone position as a
                  // centered neutral pill so it doesn't look like a stray number
                  // next to the "before → after" rows.
                  const noPrevious =
                    r.position !== null && r.previousPosition === null;
                  return (
                    <tr key={`${r.device}-${r.checkedAt}-${idx}`}>
                      <td className="whitespace-nowrap text-xs">
                        {formatPersianDate(r.checkedAt, {
                          timeZone: "Asia/Tehran",
                          dateStyle: "medium",
                          timeStyle: "medium",
                        })}
                        <details>
                          <summary className="min-h-11 cursor-pointer content-center text-primary">
                            جزئیات اجرا
                          </summary>
                          <div>
                            ردیابی رتبه · عمق تنظیم‌شده{" "}
                            {serpDepth.toLocaleString("fa-IR")}
                          </div>
                          <div>
                            نتایج مشاهده‌شده{" "}
                            {r.observation?.actualListings?.toLocaleString(
                              "fa",
                            ) ?? "نامشخص"}{" "}
                            · {r.observation?.source ?? "منبع نامشخص"}
                          </div>
                          <bdi dir="ltr">{r.runId}</bdi>
                        </details>
                      </td>
                      {
                        <td className="text-xs">
                          {DEVICE_STYLE[r.device].label}
                        </td>
                      }
                      <td>
                        {r.position === null ? (
                          <span className="text-base-content/40 text-xs">
                            {r.observation?.status === "NOT_IN_OBSERVED_DEPTH"
                              ? "در محدودهٔ بررسی دیده نشد"
                              : r.observation?.actualListings
                                ? "بررسی ناقص · " +
                                  r.observation.actualListings.toLocaleString(
                                    "fa",
                                  ) +
                                  " نتیجه"
                                : "دادهٔ کافی نیست · عمق نامشخص"}
                          </span>
                        ) : (
                          <span className="font-mono text-sm">
                            {r.position?.toLocaleString("fa-IR")}
                          </span>
                        )}
                      </td>
                      <td>
                        {noPrevious || r.position === null ? (
                          <span className="text-xs text-base-content/75">
                            {r.position === null
                              ? "برای این نمونه رتبه‌ای ثبت نشد"
                              : "رتبهٔ قبلی در دسترس نیست"}
                          </span>
                        ) : (
                          <DeviceRankCell
                            result={{
                              position: r.position,
                              previousPosition: r.previousPosition,
                              rankingUrl: null,
                              serpFeatures: [],
                            }}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex justify-end">
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          بستن
        </button>
      </div>
    </Modal>
  );
}

function EmptyState({ count }: { count: number }) {
  return (
    <div className="rounded-lg border border-dashed border-base-300 p-10 text-center text-sm text-base-content/60">
      {count === 0
        ? "هنوز تاریخچه‌ای وجود ندارد؛ یک بررسی اجرا کنید."
        : "نمودار پس از دومین بررسی نمایش داده می‌شود."}
    </div>
  );
}

function ChartTooltip({
  label,
  entries,
  serpDepth,
  bottomBandKeys,
}: {
  label: number;
  entries: Array<{ dataKey?: string | number; value: number | null }>;
  serpDepth: number;
  bottomBandKeys: Set<string>;
}) {
  return (
    <div className="rounded-md border border-base-300 bg-base-100 px-3 py-2 shadow-sm space-y-0.5">
      <p className="text-xs text-base-content/60">
        {formatPersianDate(label, {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </p>
      {entries.map((e) => {
        const device =
          e.dataKey === "desktop" || e.dataKey === "mobile"
            ? DEVICE_STYLE[e.dataKey].label
            : String(e.dataKey ?? "");
        const inBottomBand = bottomBandKeys.has(`${label}:${e.dataKey}`);
        return (
          <p key={String(e.dataKey)} className="text-sm font-medium">
            {device}:{" "}
            {inBottomBand ? (
              <span className="text-base-content/60">
                خارج از {serpDepth.toLocaleString("fa-IR")} نتیجه
              </span>
            ) : (
              e.value
            )}
          </p>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Data shaping
// ---------------------------------------------------------------------------

interface ChartRow extends Record<string, unknown> {
  checkedAt: number;
  desktop?: number;
  mobile?: number;
}

function buildChartData(
  points: RankKeywordHistoryPoint[],
  serpDepth: number,
): ChartRow[] {
  const byTime = new Map<number, ChartRow>();
  for (const p of points) {
    const ts = new Date(p.checkedAt).getTime();
    const row = byTime.get(ts) ?? { checkedAt: ts };
    if (p.position !== null) row[p.device] = p.position;
    else if (p.observation?.status === "NOT_IN_OBSERVED_DEPTH")
      row[p.device] = serpDepth;
    byTime.set(ts, row);
  }
  return sortBy([...byTime.values()], (row) => row.checkedAt);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
