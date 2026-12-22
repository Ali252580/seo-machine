import type {
  RecommendationEvidence,
  RecommendationCandidate,
} from "./periodicRecommendationEvidence";
import { brainEvidence } from "../content/brainContext";
import type { Index } from "../content/semanticIndex";
import { clusterLinkUrlKey, sameSitePage } from "@/shared/contentClusters";

export function weeklyBrain(
  index: Index | undefined,
  observations: RecommendationEvidence,
  candidates: RecommendationCandidate[],
) {
  if (!index) return [];
  return candidates.slice(0, 6).flatMap((candidate) => {
    if (!candidate.page || !sameSitePage(candidate.page, index.domain))
      return [];
    const key = clusterLinkUrlKey(candidate.page);
    if (!key) return [];
    const same = (url: string | null) =>
      !!url && clusterLinkUrlKey(url) === key;
    const queries = observations.gscRows
      .filter((r) => same(r.page))
      .slice(0, 5);
    const rank = observations.rankRows.filter((r) => same(r.page)).slice(0, 5);
    const ga4 = observations.joinedRows.find((r) => same(r.page));
    const doc = index.docs.find((d) => same(d.url ?? null));
    const keyword = queries[0]?.query ?? rank[0]?.keyword ?? doc?.title;
    if (!keyword) return [];
    const memory = brainEvidence(index, keyword);
    return [
      {
        candidateId: candidate.id,
        query: keyword,
        queries,
        rank,
        analytics:
          observations.sources.ga4 === "connected" && ga4?.hasAnalytics
            ? {
                sessions: ga4.sessions,
                keyEvents: ga4.keyEvents,
                engagementRate: ga4.engagementRate,
              }
            : null,
        aliases: memory.aliases,
        relatedKeywords: memory.terms,
        relatedPages: memory.pages.filter((p) => !same(p.url)).slice(0, 3),
      },
    ];
  });
}
