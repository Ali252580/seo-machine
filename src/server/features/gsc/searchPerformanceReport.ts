import { sort } from "remeda";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import type { SearchPerformanceDateRange } from "@/types/schemas/search-performance";

/**
 * Pure shaping helpers for the Search Performance page. Kept separate from the
 * server function so the aggregation and striking-distance rules are unit
 * testable without a GSC client.
 */

type SearchPerformanceTotals = {
  clicks: number;
  impressions: number;
  /** 0..1 (clicks / impressions). */
  ctr: number;
  /** Impression-weighted average position; 0 when there were no impressions. */
  position: number;
};

type SearchPerformanceDimensionRow = {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

type StrikingDistanceRow = {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  position: number;
};

// "Striking distance" = already ranking, not yet in the top spots: the queries
// where a content improvement most plausibly moves real traffic.
const STRIKING_DISTANCE_MIN_POSITION = 5;
const STRIKING_DISTANCE_MAX_POSITION = 20;
const STRIKING_DISTANCE_ROW_LIMIT = 100;

export function sumSearchTotals(
  rows: GscSearchAnalyticsRow[],
): SearchPerformanceTotals {
  let clicks = 0;
  let impressions = 0;
  let weightedPosition = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
    weightedPosition += row.position * row.impressions;
  }
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    position: impressions > 0 ? weightedPosition / impressions : 0,
  };
}

/** Flatten single-dimension rows (query or page) into a keyed table row. */
export function toDimensionRows(
  rows: GscSearchAnalyticsRow[],
): SearchPerformanceDimensionRow[] {
  const output: SearchPerformanceDimensionRow[] = [];
  for (const row of rows) {
    const key = row.keys?.[0];
    if (!key) continue;
    output.push({
      key,
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: row.ctr,
      position: row.position,
    });
  }
  return output;
}

type SearchChangeRow = {
  key: string;
  current: SearchPerformanceTotals | null;
  previous: SearchPerformanceTotals | null;
  clickChange: number | null;
  lossSignal?: "impressions" | "ctr";
};

export const SEARCH_CHANGE_GROUP_LIMIT = 20;

/** Search Console returns top rows. A key absent in one window may still
 * have impressions, so only rows returned in both windows get a delta. */
const byClickChange = (a: SearchChangeRow, b: SearchChangeRow) =>
  (a.clickChange ?? 0) - (b.clickChange ?? 0);
const observedClicks = (row: SearchChangeRow) =>
  row.previous?.clicks ?? row.current?.clicks ?? 0;
export function buildSearchChanges(
  currentRows: GscSearchAnalyticsRow[],
  previousRows: GscSearchAnalyticsRow[],
) {
  const currentByKey = new Map(
    toDimensionRows(currentRows).map(({ key, ...metrics }) => [key, metrics]),
  );
  const previousByKey = new Map(
    toDimensionRows(previousRows).map(({ key, ...metrics }) => [key, metrics]),
  );
  const losses: SearchChangeRow[] = [];
  const gains: SearchChangeRow[] = [];
  const onePeriod: SearchChangeRow[] = [];

  for (const key of new Set([
    ...currentByKey.keys(),
    ...previousByKey.keys(),
  ])) {
    const current = currentByKey.get(key) ?? null;
    const previous = previousByKey.get(key) ?? null;
    if (!current || !previous) {
      onePeriod.push({ key, current, previous, clickChange: null });
      continue;
    }

    const clickChange = current.clicks - previous.clicks;
    if (clickChange > 0) gains.push({ key, current, previous, clickChange });
    if (clickChange < 0) {
      // Split the loss using the two periods' average CTR and impression count.
      // The larger negative contribution is a lead to investigate.
      const averageCtr = (current.ctr + previous.ctr) / 2;
      const averageImpressions =
        (current.impressions + previous.impressions) / 2;
      const impressionsEffect =
        (current.impressions - previous.impressions) * averageCtr;
      const ctrEffect = (current.ctr - previous.ctr) * averageImpressions;
      const difference = impressionsEffect - ctrEffect;
      losses.push({
        key,
        current,
        previous,
        clickChange,
        lossSignal:
          Math.abs(difference) < 1
            ? undefined
            : difference < 0
              ? "impressions"
              : "ctr",
      });
    }
  }

  return {
    sample: {
      common:
        currentByKey.size +
        previousByKey.size -
        new Set([...currentByKey.keys(), ...previousByKey.keys()]).size,
      union: new Set([...currentByKey.keys(), ...previousByKey.keys()]).size,
      currentOnly: onePeriod.filter((r) => r.current).length,
      previousOnly: onePeriod.filter((r) => r.previous).length,
    },
    losses: sort(losses, byClickChange).slice(0, SEARCH_CHANGE_GROUP_LIMIT),
    gains: sort(gains, (a, b) => byClickChange(b, a)).slice(
      0,
      SEARCH_CHANGE_GROUP_LIMIT,
    ),
    onePeriod: sort(
      onePeriod,
      (a, b) => observedClicks(b) - observedClicks(a),
    ).slice(0, SEARCH_CHANGE_GROUP_LIMIT),
  };
}

/** Reduce `["query","page"]` rows to one striking-distance row per query.
 *
 *  GSC returns a row per page that ranks for a query, so a query fans out across
 *  every page it appears on. A query only belongs in "striking distance" when
 *  the site's BEST-ranking page for it sits in the 5..20 band — if any page
 *  already ranks above position 5, the site effectively ranks near the top and
 *  improving a secondary page won't move traffic. So we collapse each query to
 *  its top page (lowest average position; ties broken by impressions) and keep
 *  it only when that top page is in band. Result is sorted by impressions. */
export function buildStrikingDistanceRows(
  rows: GscSearchAnalyticsRow[],
  limit: number = STRIKING_DISTANCE_ROW_LIMIT,
): StrikingDistanceRow[] {
  const topPageByQuery = new Map<string, StrikingDistanceRow>();
  for (const row of rows) {
    const query = row.keys?.[0];
    const page = row.keys?.[1];
    if (!query || !page) continue;

    const current = topPageByQuery.get(query);
    const isBetter =
      !current ||
      row.position < current.position ||
      (row.position === current.position &&
        row.impressions > current.impressions);
    if (!isBetter) continue;

    topPageByQuery.set(query, {
      query,
      page,
      clicks: row.clicks,
      impressions: row.impressions,
      position: row.position,
    });
  }

  return sort(
    Array.from(topPageByQuery.values()).filter(
      (row) =>
        row.position >= STRIKING_DISTANCE_MIN_POSITION &&
        row.position <= STRIKING_DISTANCE_MAX_POSITION,
    ),
    (a, b) => b.impressions - a.impressions,
  ).slice(0, limit);
}

/** The same-length period immediately before [startDate, endDate], for the
 *  totals comparison. Dates are YYYY-MM-DD in UTC. */
export function previousPeriod(
  startDate: string,
  endDate: string,
): { startDate: string; endDate: string } {
  const dayMs = 24 * 60 * 60 * 1000;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  const lengthMs = Math.max(end - start, 0);
  const prevEnd = start - dayMs;
  const prevStart = prevEnd - lengthMs;
  return {
    startDate: formatUtcDate(prevStart),
    endDate: formatUtcDate(prevEnd),
  };
}

export function searchPerformancePeriods(
  dateRange: SearchPerformanceDateRange,
  today = new Date(),
) {
  const current = resolveDateRange({ dateRange }, today);
  if (dateRange !== "last_3_months") {
    const days = dateRange === "last_7_days" ? 7 : 28;
    const end = Date.parse(`${current.endDate}T00:00:00Z`);
    // Both endpoints are included in Search Console's date window.
    current.startDate = formatUtcDate(end - (days - 1) * 86_400_000);
  }
  return {
    current,
    previous: previousPeriod(current.startDate, current.endDate),
  };
}

function formatUtcDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
