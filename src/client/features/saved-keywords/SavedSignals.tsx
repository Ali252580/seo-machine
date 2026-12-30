import { ClickCost } from "@/client/components/ClickCost";
import type { SavedKeywordRow } from "@/types/keywords";
import { IntentBadge } from "@/client/features/keywords/components";
import { AreaTrendChart } from "@/client/features/keywords/components/DisplayPrimitives";
import { savedIntent } from "./savedIntent";
import { TagChip } from "./TagChip";

export function SavedIntent({ row }: { row: SavedKeywordRow }) {
  const { intent, estimated } = savedIntent(row);
  return (
    <span className="inline-flex flex-wrap items-center gap-1 whitespace-nowrap">
      <IntentBadge intent={intent} />
      {estimated && (
        <span className="text-xs text-base-content/65">احتمالی</span>
      )}
    </span>
  );
}
const num = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
export function SavedSignals({
  row,
  compact = false,
}: {
  row: SavedKeywordRow;
  compact?: boolean;
}) {
  const s = row.siteStats;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-base-content/75 empty:hidden">
      {s && (
        <span title={s.start + " — " + s.end}>
          سرچ کنسول · {num(s.impressions)} نمایش · {num(s.clicks)} کلیک ·
          میانگین رتبهٔ {num(s.position)}
        </span>
      )}
      {compact && (
        <>
          {row.searchVolume != null && (
            <span>حجم ماهانه {num(row.searchVolume)}</span>
          )}
          {row.keywordDifficulty != null && (
            <span>سختی ارگانیک {num(row.keywordDifficulty)}</span>
          )}
          {row.cpc != null && (
            <span>
              هزینهٔ کلیک <ClickCost usd={row.cpc} />
            </span>
          )}
          {row.competition != null && (
            <span>رقابت تبلیغاتی {row.competition.toFixed(2)}</span>
          )}
          {row.tags.map((tag) => (
            <TagChip key={tag.id} tag={tag} size="xs" />
          ))}
        </>
      )}
      {row.monthlySearches.length > 1 && (
        <div className="w-24" title="روند ماهانهٔ حجم جست‌وجو">
          <AreaTrendChart trend={row.monthlySearches} />
        </div>
      )}
    </div>
  );
}
export function SignalNote({ rows }: { rows: SavedKeywordRow[] }) {
  if (!rows.length) return null;
  const missing = [
    ["searchVolume", "حجم جست‌وجو"],
    ["keywordDifficulty", "سختی ارگانیک"],
    ["cpc", "هزینهٔ کلیک"],
    ["competition", "رقابت تبلیغاتی"],
    ["monthlySearches", "روند ماهانه"],
  ] as const;
  const unavailable = missing
    .filter(
      ([field]) =>
        !rows.some((r) =>
          field === "monthlySearches"
            ? r.monthlySearches.length > 1
            : r[field] != null,
        ),
    )
    .map(([, label]) => label);
  const matches = rows.filter((r) => r.siteStats).length;
  return (
    <details className="space-y-1 text-xs leading-6 text-base-content/75">
      <summary className="cursor-pointer font-medium text-primary">
        منبع آمار و داده‌های موجود
      </summary>
      {rows.some((r) => savedIntent(r).estimated) && (
        <p>
          هدف احتمالی را از روی عبارت جست‌وجو تشخیص می‌دهیم. اگر عبارت مبهم
          باشد، هدف «نامشخص» می‌ماند.
        </p>
      )}
      {unavailable.length > 0 && (
        <p>
          برای این فهرست داده‌ای دربارهٔ {unavailable.join("، ")} ثبت نشده است.
        </p>
      )}
      {rows.some((r) => r.locationCode === 2364) && (
        <p>
          {matches
            ? "آمار ۲۸ روزهٔ سرچ کنسول ایران برای " +
              num(matches) +
              " عبارت در دسترس است."
            : "برای این عبارت‌ها در گزارش ۲۸ روزهٔ سرچ کنسول ایران آماری در دسترس نیست."}
        </p>
      )}
    </details>
  );
}
