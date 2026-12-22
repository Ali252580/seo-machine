import type { Index } from "./semanticIndex";
import { clusterLinkUrlKey } from "@/shared/contentClusters";
import { matches, synonymsFor } from "./semanticIndex";
import { editorialTerms } from "./editorialTerms";

// Optional enrichment must not block unindexed projects or trigger paid requests.
export async function optionalBrain(id: string, domain?: string | null) {
  if (!domain) return;
  try {
    const { readBrain } = await import("./projectBrain");
    return await readBrain(id, domain);
  } catch {
    console.warn("[project-brain] index unavailable");
    return;
  }
}
export function brainEvidence(index: Index | undefined, keyword: string) {
  const aliases = index ? synonymsFor(index.rules, keyword) : [];
  const related = matches(
    index,
    keyword,
    index ? editorialTerms(index.domain, keyword) : [],
  );
  const pages = related
    .flatMap((r) =>
      r.url
        ? [{ url: r.url, title: r.title, kind: r.kind, semantic: r.semantic }]
        : [],
    )
    .slice(0, 6);
  const terms = related
    .filter((r) => !r.url)
    .map((r) => r.title)
    .slice(0, 8);
  return { aliases, pages, terms };
}
export function matchingUrls(index: Index | undefined, keyword: string) {
  const { pages } = brainEvidence(index, keyword);
  const keys = new Set(
    pages
      .filter((p) => p.semantic)
      .map((p) => clusterLinkUrlKey(p.url))
      .filter(Boolean),
  );
  return (url: string) => !!url && keys.has(clusterLinkUrlKey(url));
}

export async function semanticCoverageFor(
  id: string,
  domain: string | null,
  terms: string[],
) {
  const index = await optionalBrain(id, domain);
  return index
    ? terms
        .slice(0, 6)
        .map((keyword) => ({ keyword, ...brainEvidence(index, keyword) }))
    : [];
}
