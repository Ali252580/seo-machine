import { sort } from "remeda";
import {
  phraseKey,
  iranIntent,
  matchesIranTopic,
} from "@/shared/iranKeywordResearch";
import { gscSiteMatchesProjectDomain } from "@/server/features/gsc/gscProjectSite";
import type { KeywordResearchRow as Row } from "@/types/keywords";
import type { GscPerformanceInput } from "@/server/features/gsc/searchAnalytics";

export type IranSample = {
  start: string;
  end: string;
  rows: {
    keys?: string[];
    clicks: number;
    impressions: number;
    position: number;
  }[];
};
function topicPattern(seed: string) {
  const longest = sort(
    phraseKey(seed).match(/[\p{L}\p{N}]+/gu) ?? [],
    (a, b) => b.length - a.length,
  )[0];
  return longest
    ?.slice(0, 100)
    .replace(/ی/g, "[یيى]")
    .replace(/ک/g, "[کك]")
    .replace(/\d/g, (d) => "[" + d + "۰۱۲۳۴۵۶۷۸۹"[+d] + "٠١٢٣٤٥٦٧٨٩"[+d] + "]");
}
export function iranSearchInput(
  projectId: string,
  seed: string,
): GscPerformanceInput {
  // Restrict Google's top rows to the topic before applying the row limit.
  const expression = topicPattern(seed);
  return {
    projectId,
    dimensions: ["query"],
    dateRange: "last_28_days",
    dataState: "final",
    type: "web",
    rowLimit: 1000,
    filters: [
      { dimension: "country", operator: "equals", expression: "irn" },
      ...(expression
        ? [
            {
              dimension: "query" as const,
              operator: "includingRegex" as const,
              expression: "(?i)" + expression,
            },
          ]
        : []),
    ],
  };
}

export function savedSearchInput(projectId: string, terms: string[]) {
  const input = iranSearchInput(projectId, "");
  // Scope the top 1,000 queries before matching normalized phrases exactly.
  const patterns = new Set<string>();
  for (const term of terms) {
    const token = topicPattern(term);
    if (token) patterns.add(token);
  }
  const expression = "(?i)(" + [...patterns].join("|") + ")";
  if (patterns.size && expression.length < 3800)
    input.filters?.push({
      dimension: "query",
      operator: "includingRegex",
      expression,
    });
  return input;
}
export async function readIranSample(
  projectId: string,
  domain: string | null,
  seed: string | string[],
): Promise<IranSample | null> {
  if (!domain || seed === "") return null;
  try {
    const { GscService } =
      await import("@/server/features/gsc/services/GscService");
    const result = await GscService.getPerformance(
      Array.isArray(seed)
        ? savedSearchInput(projectId, seed)
        : iranSearchInput(projectId, seed),
    );
    if (!gscSiteMatchesProjectDomain(result.siteUrl, domain)) return null;
    return {
      start: result.request.startDate,
      end: result.request.endDate,
      rows: result.rows,
    };
  } catch {
    return null;
  }
}

export function iranSiteStats(sample: IranSample | null, seed?: string) {
  const stats = new Map<
    string,
    { keyword: string; siteStats: NonNullable<Row["siteStats"]> }
  >();
  if (sample) {
    const rawSeen = new Set<string>();
    for (const entry of sample.rows) {
      const keyword = entry.keys?.[0]?.trim();
      const { clicks, impressions, position } = entry;
      if (
        !keyword ||
        rawSeen.has(keyword) ||
        (seed !== undefined && !matchesIranTopic(seed, keyword)) ||
        !Number.isSafeInteger(impressions) ||
        impressions <= 0 ||
        !Number.isSafeInteger(clicks) ||
        clicks < 0 ||
        !Number.isFinite(position) ||
        position < 1
      )
        continue;
      rawSeen.add(keyword);
      const key = phraseKey(keyword);
      const prev = stats.get(key)?.siteStats;
      const total = impressions + (prev?.impressions ?? 0);
      stats.set(key, {
        keyword,
        siteStats: {
          start: sample.start,
          end: sample.end,
          clicks: clicks + (prev?.clicks ?? 0),
          impressions: total,
          position:
            (impressions * position +
              (prev ? prev.position * prev.impressions : 0)) /
            total,
        },
      });
    }
  }

  return stats;
}
const empty = (keyword: string): Row => ({
  keyword,
  searchVolume: null,
  trend: [],
  keywordDifficulty: null,
  cpc: null,
  competition: null,
  intent: "unknown",
});

export function mergeIranIdeas(
  seed: string,
  ideas: Row[],
  sample: IranSample | null,
  limit: number,
): Row[] {
  const rows = new Map<string, Row>();
  const seedKey = phraseKey(seed);
  const put = (row: Row) => {
    const key = phraseKey(row.keyword);
    if (!key || !matchesIranTopic(seed, row.keyword)) return;
    const prev = rows.get(key);
    // Never sum volumes for close variants. Retain one location-verified estimate.
    const best =
      prev &&
      (prev.searchVolume != null || (!row.fromGoogleAds && prev.fromGoogleAds))
        ? prev
        : row;
    rows.set(key, {
      ...best,
      keyword: key === seedKey ? seed.trim() : best.keyword,
      iranResearch: true,
      intent: iranIntent(best.keyword),
      fromGoogleAds: !!(prev?.fromGoogleAds || row.fromGoogleAds),
      fromGoogleSuggest: !!(prev?.fromGoogleSuggest || row.fromGoogleSuggest),
    });
  };
  put(empty(seed));
  ideas.forEach(put);
  for (const [key, stats] of iranSiteStats(sample, seed)) {
    if (!rows.has(key)) put(empty(stats.keyword));
    const row = rows.get(key);
    if (row) row.siteStats = stats.siteStats;
  }
  return sort(
    [...rows.values()],
    (a, b) =>
      Number(phraseKey(b.keyword) === seedKey) -
        Number(phraseKey(a.keyword) === seedKey) ||
      (b.siteStats?.impressions ?? 0) - (a.siteStats?.impressions ?? 0) ||
      Number(!!b.fromGoogleSuggest) - Number(!!a.fromGoogleSuggest) ||
      (b.searchVolume ?? -1) - (a.searchVolume ?? -1),
  ).slice(0, limit);
}
