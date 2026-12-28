import { reverse } from "remeda";
import { formatPersianDate } from "@/shared/format";
import { useMemo, useState } from "react";
import type { Run } from "@/shared/liveRank";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import {
  formatDateTick,
  TrendRangeToggle,
  useChartWidth,
} from "../rank-tracking/RankTrackingTrendChart";

const BUCKETS = [
  { key: "top3", label: "۳ رتبه برتر", color: "#16a34a" },
  { key: "top4to10", label: "۴ تا ۱۰", color: "#2563eb" },
  { key: "top11to20", label: "۱۱ تا ۲۰", color: "#f59e0b" },
  { key: "notRanking", label: "خارج از ۲۰ رتبه اول", color: "#6b7280" },
] as const;

/** Narrowed recharts tooltip payload entry (typed `any` upstream). */
interface PayloadEntry {
  dataKey?: string | number;
  value?: number | string | null;
}

export function distribution(runs: Run[], sinceDays: number) {
  const min = Date.now() - sinceDays * 86400000;
  const byQuery = new Map<string, (typeof BUCKETS)[number]["key"]>();
  const totals = { top3: 0, top4to10: 0, top11to20: 0, notRanking: 0 };
  return reverse(runs).flatMap(({ snapshot: s, target: t }) => {
    if (
      !s ||
      s.country !== t.country ||
      s.device !== t.device ||
      s.city !== t.city
    )
      return [];
    const old = byQuery.get(t.query);
    if (old) {
      totals[old]--;
      byQuery.delete(t.query);
    }
    const bucket = s.rank
      ? s.rank <= 3
        ? "top3"
        : s.rank <= 10
          ? "top4to10"
          : s.rank <= 20
            ? "top11to20"
            : "notRanking"
      : s.count >= 20
        ? "notRanking"
        : null;
    if (bucket) {
      totals[bucket]++;
      byQuery.set(t.query, bucket);
    }
    const checkedAt = Date.parse(s.observedAt);
    return checkedAt >= min && (old || bucket)
      ? [{ checkedAt, ...totals }]
      : [];
  });
}
export function Overview({ runs }: { runs: Run[] }) {
  const [sinceDays, setSinceDays] = useState(730);
  const chartData = useMemo(
    () => distribution(runs, sinceDays),
    [runs, sinceDays],
  );
  const { containerRef, width } = useChartWidth();

  return (
    <div className="px-4 pt-4 pb-4">
      <div className="rounded-lg border border-base-300 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">
            توزیع رتبه‌ها · آخرین مشاهدهٔ هر کلمه
          </span>
          <TrendRangeToggle value={sinceDays} onChange={setSinceDays} />
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {BUCKETS.map((b) => (
            <span
              key={b.key}
              className="inline-flex items-center gap-1 text-[11px] text-base-content/60"
            >
              <span
                className="size-2 rounded-sm"
                style={{ backgroundColor: b.color }}
              />
              {b.label}
            </span>
          ))}
        </div>

        {chartData.length <= 1 ? (
          <div className="rounded-lg border border-dashed border-base-300 p-8 text-center text-xs text-base-content/60">
            {chartData.length === 0
              ? "هنوز دادهٔ کافی برای توزیع رتبه‌ها وجود ندارد."
              : "روند پس از دومین بررسی نمایش داده می‌شود."}
          </div>
        ) : (
          <div
            ref={containerRef}
            className="w-full min-w-0"
            style={{ height: 220 }}
          >
            {width > 0 ? (
              <AreaChart
                width={width}
                height={220}
                data={chartData}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="currentColor"
                  opacity={0.1}
                  vertical={false}
                />
                <XAxis
                  dataKey="checkedAt"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={formatDateTick}
                  tick={{ fontSize: 10, fill: "#888" }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={32}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: "#888" }}
                  tickLine={false}
                  axisLine={false}
                  width={28}
                />
                <Tooltip
                  content={(props: TooltipContentProps<number, string>) => {
                    const { active, payload, label } = props;
                    if (
                      !active ||
                      !payload?.length ||
                      typeof label !== "number"
                    ) {
                      return null;
                    }
                    const byKey = new Map(
                      payload.map((p: PayloadEntry) => [
                        String(p.dataKey),
                        typeof p.value === "number" ? p.value : 0,
                      ]),
                    );
                    return <DistributionTooltip label={label} byKey={byKey} />;
                  }}
                  cursor={{ stroke: "rgba(150,150,150,0.3)" }}
                />
                {BUCKETS.map((b) => (
                  <Area
                    key={b.key}
                    type="monotone"
                    dataKey={b.key}
                    name={b.label}
                    stackId="positions"
                    stroke={b.color}
                    fill={b.color}
                    fillOpacity={0.7}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function DistributionTooltip({
  label,
  byKey,
}: {
  label: number;
  byKey: Map<string, number>;
}) {
  return (
    <div className="rounded-md border border-base-300 bg-base-100 px-3 py-2 shadow-sm space-y-0.5">
      <p className="text-xs text-base-content/60">
        {formatPersianDate(label, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}
      </p>
      {BUCKETS.map((b) => (
        <p key={b.key} className="text-xs flex items-center gap-1.5">
          <span
            className="size-2 rounded-sm"
            style={{ backgroundColor: b.color }}
          />
          <span className="text-base-content/60">{b.label}:</span>
          <span className="font-medium tabular-nums">
            {byKey.get(b.key) ?? 0}
          </span>
        </p>
      ))}
    </div>
  );
}
