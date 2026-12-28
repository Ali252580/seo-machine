import { normalizeTopicText, sameSitePage } from "@/shared/contentClusters";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { hostOf } from "@/server/features/rank-tracking/services/competitionSnapshot";
import { pageMatcher, publicTitles } from "./opportunityPages";
import { sort } from "remeda";
type Term = { keyword: string };
type Rank = Term & {
  url: string | null;
  position: number | null;
  device: string;
  checkedAt?: string;
};
function describe({
  newlySeen,
  weak,
  low,
  strongSnapshot,
  page,
  rank,
}: {
  newlySeen: boolean;
  weak: boolean;
  low: boolean;
  strongSnapshot: boolean;
  page: string | null;
  rank?: Rank;
}) {
  const reason = newlySeen
    ? "تازه در نمونهٔ سرچ کنسول"
    : weak
      ? strongSnapshot
        ? "ابتدا عنوان و نرخ کلیک را بررسی کنید"
        : "فرصت بهبود کلیک یا رتبه"
      : low
        ? rank?.position === null
          ? "در نتایج بررسی‌شده دیده نشد"
          : "رتبه پایین‌تر از ۱۰"
        : page
          ? "صفحهٔ مرتبط پیدا شد"
          : "هنوز صفحهٔ مرتبطی در داده‌های بررسی‌شده پیدا نشده است";
  return reason;
}
export function prioritizeTopics(
  domain: string,
  savedTerms: Term[],
  current: GscSearchAnalyticsRow[],
  previous: GscSearchAnalyticsRow[] | null,
  ...[ranks, pages]: [
    ranks: Rank[],
    pages: { url: string; title?: string | null }[],
  ]
) {
  const seen = new Set(
    previous?.map((row) => normalizeTopicText(row.keys?.[0] ?? "")),
  );
  const terms = new Map<
    string,
    {
      keyword: string;
      saved: boolean;
      search?: GscSearchAnalyticsRow;
      rank?: Rank;
      devices?: Rank[];
    }
  >();
  function get(keyword: string) {
    const key = normalizeTopicText(keyword);
    if (key.length < 2 || keyword.length > 100) return;
    if (!terms.has(key)) terms.set(key, { keyword, saved: false });
    return terms.get(key)!;
  }
  for (const row of savedTerms) {
    const entry = get(row.keyword);
    if (entry) entry.saved = true;
  }
  for (const row of current) {
    const page = row.keys?.[1];
    if (!page || !sameSitePage(page, domain)) continue;
    const entry = get(row.keys?.[0] ?? "");
    if (entry && row.impressions > (entry.search?.impressions ?? 0))
      entry.search = row;
  }
  for (const rank of ranks) {
    const entry = get(rank.keyword);
    if (entry) (entry.devices ??= []).push(rank);
    if (
      entry &&
      (!entry.rank ||
        (rank.position ?? Infinity) < (entry.rank.position ?? Infinity))
    )
      entry.rank = rank;
  }
  const match = pageMatcher(domain, pages);
  function resolvePage(
    keyword: string,
    search?: GscSearchAnalyticsRow,
    rank?: Rank,
  ) {
    const rankedUrl =
      rank?.url && sameSitePage(rank.url, domain) ? rank.url : null;
    const observed = search?.keys?.[1] ?? rankedUrl;
    const candidate = observed ? undefined : match(keyword);
    const page = observed ?? candidate?.url ?? null;
    const source = search
      ? "سرچ کنسول"
      : rankedUrl
        ? "ردیابی رتبه"
        : candidate?.related
          ? "تطبیق موضوعی، نیازمند بررسی"
          : candidate
            ? "عنوان یا نشانی صفحه"
            : null;
    return { page, source };
  }
  const sorted = sort(
    [...terms.entries()].flatMap(([key, { keyword, saved, search, rank }]) => {
      const newlySeen =
        !!search &&
        !!previous?.length &&
        !seen.has(key) &&
        search.impressions >= 10;
      const weak =
        !!search &&
        search.impressions >= 20 &&
        (search.position > 5 || !search.clicks);
      const low = !!rank && (rank.position === null || rank.position > 10);
      if (!weak && !low && !newlySeen && !saved) return [];
      const { page, source } = resolvePage(keyword, search, rank);
      // The Search Console position is a period average; the tracked rank is
      // a single-device snapshot. A strong snapshot alone doesn't justify a rewrite.
      const strongSnapshot = rank?.position != null && rank.position <= 3;
      const reason = describe({
        newlySeen,
        weak,
        low,
        strongSnapshot,
        page,
        rank,
      });
      return [
        {
          keyword,
          page,
          source,
          reason,
          saved,
          impressions: search?.impressions ?? null,
          clicks: search?.clicks ?? null,
          position: search?.position ?? null,
          rank: rank ?? null,
          devices: terms.get(key)?.devices ?? [],
          priority:
            (newlySeen ? 2 : 0) +
            (weak ? 3 : 0) +
            (low ? 3 : 0) +
            (saved ? 2 : 0) +
            (rank && search && !strongSnapshot ? 4 : 0) -
            (!key.includes(" ") && !saved && !rank ? 4 : 0),
        },
      ];
    }),
    (a, b) =>
      b.priority - a.priority || (b.impressions ?? 0) - (a.impressions ?? 0),
  );
  // Keep the highest-priority rows and reserve space for unmapped topics
  // even when a large site has hundreds of queries with existing pages.
  const picks = new Set(sorted.filter((r) => !r.page).slice(0, 5));
  for (const row of sorted) {
    if (picks.size >= 30) break;
    picks.add(row);
  }
  return sorted.filter((r) => picks.has(r) || (r.saved && !!r.page));
}

export async function keywordOpportunities(project: {
  id: string;
  domain: string | null;
  locationCode: number;
  languageCode: string;
}) {
  const { id: projectId, domain } = project;
  if (!domain)
    return { rows: [], search: false, history: false, tracking: false };
  const { GscService } =
    await import("@/server/features/gsc/services/GscService");
  const { snapshotPeriods } =
    await import("@/server/features/reports/searchSnapshot");
  const { RankTrackingRepository: repo } =
    await import("@/server/features/rank-tracking/repositories/RankTrackingRepository");
  const { KeywordResearchService } =
    await import("@/server/features/keywords/services/KeywordResearchService");
  const { ProjectContextRepository } =
    await import("@/server/features/project-context/repositories/ProjectContextRepository");
  const { readContentClusters, readDiscoveredPages } =
    await import("./contentClusters");
  const { checkedTime } =
    await import("@/server/features/rank-tracking/services/competition");
  const periods = snapshotPeriods(28);
  const search = async (range: typeof periods.current) => {
    const data = await GscService.getPerformance({
      projectId,
      ...range,
      dimensions: ["query", "page"],
      rowLimit: 1000,
      dataState: "final",
      type: "web",
      ...(project.locationCode === 2364
        ? {
            filters: [
              {
                dimension: "country" as const,
                operator: "equals" as const,
                expression: "irn",
              },
            ],
          }
        : {}),
    });
    return hostOf(data.siteUrl.replace(/^sc-domain:/, "")) === hostOf(domain)
      ? data
      : null;
  };
  const [
    now,
    before,
    keywords,
    configs,
    pages,
    titles,
    keyPages,
    clusters,
    performancePages,
  ] = await Promise.all([
    search(periods.current).catch(() => null),
    search(periods.previous).catch(() => null),
    KeywordResearchService.getSavedKeywords({
      projectId,
      page: 1,
      pageSize: 50,
      sort: "createdAt",
      order: "desc",
    }).catch(() => null),
    repo.getConfigsForProject(projectId).catch(() => []),
    readDiscoveredPages(projectId).catch(() => []),
    publicTitles(domain).catch(() => []),
    ProjectContextRepository.listKeyPages(projectId).catch(() => []),
    readContentClusters(projectId).catch(() => []),
    GscService.getPerformance({
      projectId,
      dateRange: "last_3_months",
      dimensions: ["page"],
      rowLimit: 1000,
      type: "web",
      dataState: "final",
    }).catch(() => null),
  ]);
  const ranks: Rank[] = [];
  for (const c of configs.filter(
    (config) =>
      hostOf(config.domain) === hostOf(domain) &&
      config.locationCode === project.locationCode &&
      config.languageCode === project.languageCode,
  )) {
    const [active, latest] = await Promise.all([
      repo.getKeywordsForConfig(c.id).catch(() => []),
      repo.getLatestSnapshotsForKeywords(c.id).catch(() => []),
    ]);
    const ids = new Set(active.map((k) => k.id));
    for (const r of latest)
      if (
        ids.has(r.trackingKeywordId) &&
        (c.devices === "both" || r.device === c.devices) &&
        Date.now() - +checkedTime(r.checkedAt) < 30 * 86400000
      )
        ranks.push({
          keyword: r.keyword,
          url: r.url,
          position: r.position,
          device: r.device,
          checkedAt: new Date(checkedTime(r.checkedAt)).toISOString(),
        });
  }
  const saved =
    keywords?.rows.filter(
      (r) =>
        r.locationCode === project.locationCode &&
        r.languageCode === project.languageCode,
    ) ?? [];
  const previous =
    before && before.siteUrl === now?.siteUrl ? before.rows : null;
  return {
    rows: prioritizeTopics(domain, saved, now?.rows ?? [], previous, ranks, [
      ...titles,
      ...keyPages.map((p) => ({ url: p.url, title: p.topic })),
      ...pages,
      ...clusters.flatMap((c) => [c.pillar, ...c.pages]),
      ...(performancePages?.rows ?? []).flatMap((r) =>
        r.keys?.[0] ? [{ url: r.keys[0] }] : [],
      ),
    ]),
    search: !!now,
    history: !!previous?.length,
    tracking: !!ranks.length,
  };
}
