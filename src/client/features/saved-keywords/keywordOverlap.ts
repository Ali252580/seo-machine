import { z } from "zod";
import type { QueryClient } from "@tanstack/react-query";
import { clusterLinkUrlKey } from "@/shared/contentClusters";
import { resolveMarket } from "@/shared/keyword-locations";
import { phraseKey } from "@/shared/iranKeywordResearch";
type Market = { locationCode: number; languageCode: string };
type Term = Market & { keyword: string; id: string };
const snapshotSchema = z.object({
  items: z.array(z.object({ url: z.string(), rank: z.number() })),
  requestedKeyword: z.string().optional(),
});

// Read only already-purchased results. Never infer overlap from domains alone.
export function cachedKeywordOverlap(
  client: QueryClient,
  projectId: string,
  project: Market | undefined,
  terms: Term[],
) {
  const hints = new Map<string, { phrase: string; count: number }>();
  if (!project) return hints;
  const candidates = client
    .getQueryCache()
    .findAll({ queryKey: ["serpAnalysis", projectId] });
  const urls = new Map<string, { time: number; keys: Set<string> }>();
  for (const query of candidates) {
    const [, id, phrase, code] = query.queryKey;
    if (
      id !== projectId ||
      typeof phrase !== "string" ||
      (code !== undefined && typeof code !== "number")
    )
      continue;
    const snapshot = snapshotSchema.safeParse(query.state.data).data;
    if (
      !snapshot?.items?.length ||
      (snapshot.requestedKeyword &&
        phraseKey(phrase) !== phraseKey(snapshot.requestedKeyword))
    )
      continue;
    const market = resolveMarket({ locationCode: code }, project);
    const term = terms.find(
      (row) =>
        row.locationCode === market.locationCode &&
        row.languageCode === market.languageCode &&
        phraseKey(row.keyword) === phraseKey(phrase),
    );
    if (!term || (urls.get(term.id)?.time ?? -1) >= query.state.dataUpdatedAt)
      continue;
    const keys = new Set<string>();
    for (const item of snapshot.items) {
      if (!(item.rank >= 1 && item.rank <= 10)) continue;
      const key = clusterLinkUrlKey(item.url);
      if (key) keys.add(key);
    }
    urls.set(term.id, { time: query.state.dataUpdatedAt, keys });
  }
  for (const [i, term] of terms.entries()) {
    const first = urls.get(term.id);
    if (!first || first.keys.size < 5) continue;
    for (const other of terms.slice(0, i)) {
      if (
        term.locationCode !== other.locationCode ||
        term.languageCode !== other.languageCode
      )
        continue;
      const second = urls.get(other.id);
      if (!second || second.keys.size < 5) continue;
      const count = [...first.keys].filter((key) =>
        second.keys.has(key),
      ).length;
      if (count >= 3 && count > (hints.get(term.id)?.count ?? 0))
        hints.set(term.id, { phrase: other.keyword, count });
    }
  }
  return hints;
}
