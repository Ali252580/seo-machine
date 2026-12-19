import {
  clusterLinkUrlKey,
  normalizeTopicText,
  isEditorialPage,
  type DiscoveredClusterPage,
} from "./contentClusters";
import { topicKey } from "./keywordStrategy";
import { phraseKey } from "./iranKeywordResearch";

type Page = DiscoveredClusterPage;
export function verifiedText(page: Page) {
  return (
    page.bodyKind === "text" &&
    isEditorialPage(page.url) &&
    (!page.canonicalUrl ||
      clusterLinkUrlKey(page.url) === clusterLinkUrlKey(page.canonicalUrl))
  );
}
export function verifiedInventory(pages: Page[]) {
  const seen = new Set<string>();
  return pages.filter((page) => {
    const id = clusterLinkUrlKey(page.url);
    if (!id || seen.has(id) || !verifiedText(page)) return false;
    seen.add(id);
    return true;
  });
}
export function supportsTopic(page: Page, keyword: string) {
  const terms = topicKey(normalizeTopicText(keyword))
    .split(" ")
    .filter((t) => t.length >= 2);
  return terms.length > 0 && terms.every((t) => page.bodyTerms?.includes(t));
}
export function relevantSupport(pillar: Page, page: Page) {
  if (!verifiedText(page)) return false;
  const queries = new Set(pillar.gsc?.terms.map(phraseKey));
  if (page.gsc?.terms.some((t) => queries.has(phraseKey(t)))) return true;
  const topics = pillar.pillarTopics?.length
    ? pillar.pillarTopics
    : [pillar.title.split(/[|»｜]/)[0]];
  return topics.some((term) => supportsTopic(page, term));
}
// The queue may reuse a previous manual approval, but never a raw sitemap hit.
export function queueInventory(pages: Page[]) {
  return pages.filter(
    (p) => verifiedText(p) || (!p.bodyKind && !!p.pillarTopics?.length),
  );
}
