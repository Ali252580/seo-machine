import { cpcHeading, displayCpc } from "@/client/lib/cpc";
import { ClickCost } from "@/client/components/ClickCost";
import { PageName } from "@/client/components/table/PageName";
import { ExternalLink, Sparkles } from "lucide-react";
import { resolveUrlHref } from "@/client/components/table/url";
import { recommendationPage } from "@/client/features/dashboard/recommendationPage";
import { toast } from "sonner";
import { buildCsv, downloadCsv } from "@/client/lib/csv";
import { exportTableToSheets } from "@/client/lib/exportToSheets";
import { captureClientEvent } from "@/client/lib/posthog";
import { formatLocationLabel } from "@/shared/keyword-locations";
import type {
  RankTrackingDeviceResult,
  RankTrackingRow,
} from "@/types/schemas/rank-tracking";

const FEATURE_SHORT_LABELS: Record<string, string> = {
  featured_snippet: "FS",
  people_also_ask: "PAA",
  ai_overview: "AI",
  local_pack: "محلی",
  knowledge_panel: "KP",
  video: "ویدئو",
  images: "تصویر",
  shopping: "خرید",
  top_stories: "خبر",
};

const FEATURE_TOOLTIPS: Record<string, string> = {
  featured_snippet: "پاسخ ویژه در بالای نتایج",
  people_also_ask: "پرسش‌های مرتبط کاربران",
  ai_overview: "خلاصه تولیدشده با هوش مصنوعی",
  local_pack: "نقشه و کسب‌وکارهای محلی",
  knowledge_panel: "پنل اطلاعات درباره یک موضوع",
  video: "نتایج ویدئویی",
  images: "نتایج تصویری",
  shopping: "فهرست محصولات و قیمت‌ها",
  top_stories: "خبرهای برتر",
};

export function SerpFeatureTags({ features }: { features: string[] }) {
  const notable = features.filter((f) => f in FEATURE_SHORT_LABELS);
  if (notable.length === 0) return null;
  return (
    <div className="flex gap-1 flex-wrap">
      {notable.map((f) => (
        <span
          key={f}
          className="badge badge-xs gap-0.5 cursor-help bg-base-300 border-0 text-base-content/70"
          title={FEATURE_TOOLTIPS[f] ?? f}
        >
          {f === "ai_overview" && <Sparkles className="size-2.5" />}
          {FEATURE_SHORT_LABELS[f]}
        </span>
      ))}
    </div>
  );
}

export function DeviceRankCell({
  result,
}: {
  result: RankTrackingDeviceResult;
}) {
  const obs = result.observation;
  if (!obs) return <RankValue result={result} />;
  return (
    <div className="flex flex-col items-start gap-1">
      <RankValue result={result} />
      {result.checkedAt &&
        Date.now() - Date.parse(result.checkedAt) > 30 * 86400000 && (
          <span className="text-xs text-base-content/75">نمونهٔ قدیمی</span>
        )}
      <details className="text-xs font-normal">
        <summary className="cursor-pointer text-base-content/70 py-1">
          {obs.actualListings == null
            ? "عمق نامشخص"
            : obs.actualListings.toLocaleString("fa") +
              " از " +
              obs.depth.toLocaleString("fa") +
              " نتیجه"}
        </summary>
        <div className="whitespace-normal leading-6">
          {obs.source ?? "منبع ثبت نشده"} ·{" "}
          {result.checkedAt &&
            new Date(result.checkedAt).toLocaleString("fa-IR", {
              timeZone: "Asia/Tehran",
            })}
          <bdi className="block break-all" title={obs.runId}>
            {obs.runId.slice(0, 8)}
          </bdi>
        </div>
      </details>
    </div>
  );
}
function RankValue({ result }: { result: RankTrackingDeviceResult }) {
  const { position, previousPosition } = result;
  // No snapshot is different from a completed search with no matching URL.
  if (position === null && !result.checkedAt) {
    return <span className="text-xs text-base-content/50">بررسی نشده</span>;
  }

  if (position === null) {
    if (result.observation?.status !== "NOT_IN_OBSERVED_DEPTH")
      return (
        <span className="text-xs text-base-content/75">
          دادهٔ کافی یافت نشد
        </span>
      );
    return (
      <span className="text-xs">
        در {result.observation.depth.toLocaleString("fa")} نتیجه دیده نشد
      </span>
    );
  }
  // First check — no previous data
  if (previousPosition === null) {
    return <span className="font-mono">{position}</span>;
  }

  // Both exist — show old → new with colored badge
  const change = previousPosition - position;
  let badgeClass = "bg-base-200 text-base-content";
  if (change > 0) badgeClass = "bg-success/20 text-success";
  if (change < 0) badgeClass = "bg-warning/20 text-warning";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-xs text-base-content/40 w-6 text-right">
        {previousPosition}
      </span>
      <span className="text-base-content/30">→</span>
      <span
        className={`font-mono rounded px-1.5 py-0.5 text-xs font-semibold ${badgeClass}`}
      >
        {position}
      </span>
    </span>
  );
}

export function DeviceUrlCell({
  result,
  domain,
}: {
  result: RankTrackingDeviceResult;
  domain: string;
}) {
  const href = resolveUrlHref(result.rankingUrl, domain);
  const page = recommendationPage(href);
  if (!page) {
    return <span className="text-base-content/40 text-xs">نشانی ثبت نشده</span>;
  }
  return (
    <div className="w-56 max-w-full text-start" dir="rtl">
      <a
        href={page.href}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-w-0 items-center gap-1.5 rounded text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
        title={page.href}
      >
        <span className="min-w-0 truncate" dir="auto">
          <PageName
            url={page.href}
            title={new URL(page.href).pathname === "/" ? page.title : undefined}
          />
        </span>
        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
      </a>
    </div>
  );
}

const compactFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function VolumeCell({ value }: { value: number | null }) {
  if (value == null) return <span className="text-base-content/40">-</span>;
  return (
    <span className="font-mono text-sm">{compactFormatter.format(value)}</span>
  );
}

export function DifficultyCell({ value }: { value: number | null }) {
  if (value == null) return <span className="text-base-content/40">-</span>;
  let badgeClass = "bg-success/20 text-success";
  if (value > 60) badgeClass = "bg-error/20 text-error";
  else if (value > 30) badgeClass = "bg-warning/20 text-warning";
  return (
    <span
      className={`font-mono rounded px-1.5 py-0.5 text-xs font-semibold ${badgeClass}`}
    >
      {value}
    </span>
  );
}

export function CpcCell({ value }: { value: number | null }) {
  if (value == null) return <span className="text-base-content/40">-</span>;
  return <ClickCost usd={value} />;
}

/** Numeric change for CSV export — numbers bypass the CSV formula-injection sanitizer */
export function csvChange(
  current: number | null,
  previous: number | null,
): number | string {
  if (previous === null) return current !== null ? "new" : "";
  if (current === null) return "lost";
  return previous - current;
}

export function buildRankTrackingExport(
  sorted: RankTrackingRow[],
  showDesktop: boolean,
  showMobile: boolean,
  locationName?: string | null,
  rate: number | null = null,
): { headers: string[]; rows: (string | number)[][] } {
  const headers = [
    "Keyword",
    // Exports lack the table's tooltip, so name the city inline.
    locationName
      ? `Estimated local volume (${formatLocationLabel(locationName, 2)})`
      : "Estimated volume",
    "Estimated KD",
    cpcHeading(rate) + " (estimate, source unverified)",
    ...(showDesktop
      ? [
          "Desktop checked at",
          "Desktop Position",
          "Desktop Change",
          "Desktop URL",
          "Desktop SERP Features",
        ]
      : []),
    ...(showMobile
      ? [
          "Mobile checked at",
          "Mobile Position",
          "Mobile Change",
          "Mobile URL",
          "Mobile SERP Features",
        ]
      : []),
  ];
  // Emit empty cells (not "Not ranking" strings) so Sheets infers a numeric
  // column type and the user can sort by position.
  const rows = sorted.map((row) => [
    row.keyword,
    row.searchVolume ?? "",
    row.keywordDifficulty ?? "",
    row.cpc == null ? "" : displayCpc(row.cpc, rate),
    ...(showDesktop
      ? [
          row.desktop.checkedAt ?? "",
          row.desktop.position ?? "",
          csvChange(row.desktop.position, row.desktop.previousPosition),
          row.desktop.rankingUrl ?? "",
          row.desktop.serpFeatures.join(", "),
        ]
      : []),
    ...(showMobile
      ? [
          row.mobile.checkedAt ?? "",
          row.mobile.position ?? "",
          csvChange(row.mobile.position, row.mobile.previousPosition),
          row.mobile.rankingUrl ?? "",
          row.mobile.serpFeatures.join(", "),
        ]
      : []),
  ]);
  return { headers, rows };
}

export function exportRankTrackingToSheets(
  sorted: RankTrackingRow[],
  showDesktop: boolean,
  showMobile: boolean,
  locationName?: string | null,
  rate: number | null = null,
) {
  const { headers, rows } = buildRankTrackingExport(
    sorted,
    showDesktop,
    showMobile,
    locationName,
    rate,
  );
  void exportTableToSheets({ headers, rows, feature: "rank_tracking" });
}

export function exportRankTrackingCsv(
  sorted: RankTrackingRow[],
  showDesktop: boolean,
  showMobile: boolean,
  domain: string,
  {
    locationName,
    rate = null,
  }: { locationName?: string | null; rate?: number | null } = {},
) {
  if (sorted.length === 0) {
    toast.error("داده‌ای برای خروجی وجود ندارد");
    return;
  }
  const { headers, rows } = buildRankTrackingExport(
    sorted,
    showDesktop,
    showMobile,
    locationName,
    rate,
  );
  // CSV file download keeps cents-formatted CPC for human readability;
  // clipboard/Sheets export uses raw numbers (see buildRankTrackingExport).
  const csvRows = rows.map((row) =>
    row.map((cell, idx) =>
      idx === 3 && !rate && typeof cell === "number" ? cell.toFixed(2) : cell,
    ),
  );
  downloadCsv(`rank-tracking-${domain}.csv`, buildCsv(headers, csvRows));
  captureClientEvent("rank_tracking:export_csv");
}
