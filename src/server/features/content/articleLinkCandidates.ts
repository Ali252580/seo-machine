import { inspectPageType } from "./inspectPageType";
import { pageTypeOf, type PageType } from "@/shared/clusterPageType";
import { sort } from "remeda";
import { linkPhrases } from "@/shared/completeArticleLinks";
import {
  normalizeTopicText,
  sameSitePage,
  isEditorialPage,
  editorialOverlap,
  clusterLinkUrlKey,
} from "@/shared/contentClusters";
import { readPages } from "@/server/lib/scrape";

const normalize = (url: string) => clusterLinkUrlKey(url) ?? url;
type LinkPage = {
  url: string;
  title: string;
  kind?: string;
  pageType?: PageType;
  anchors?: string[];
  linkScore?: number;
  position?: number;
  impressions?: number;
};
export function selectArticleLinks(input: {
  domain: string;
  topic: string;
  target?: string;
  pages: LinkPage[];
  mapped: { url: string; title: string }[];
  queries?: { keys?: string[]; impressions: number }[];
  rankRows?: { keys?: string[]; position: number; impressions: number }[];
}) {
  const mapped = new Map(input.mapped.map((page, index) => [page.url, index]));
  const knownTypes = new Map(
    input.pages
      .filter((page) => page.pageType || page.kind === "article")
      .map((page) => [
        normalize(page.url),
        page.pageType ?? ("article" as const),
      ]),
  );
  const articles = new Set(
    input.pages
      .filter((page) => pageTypeOf(page) === "article")
      .map((page) => page.url),
  );
  const ranks = new Map(
    (input.rankRows ?? []).flatMap((row) => {
      const url = row.keys?.[0];
      return url &&
        sameSitePage(url, input.domain) &&
        Number.isFinite(row.position) &&
        row.position > 0 &&
        row.impressions > 0
        ? [[normalize(url), row] as const]
        : [];
    }),
  );
  const terms = new Map<string, string[]>();
  for (const row of input.queries ?? []) {
    const [url, term] = row.keys ?? [];
    if (
      !term ||
      !url ||
      row.impressions <= 0 ||
      !sameSitePage(url, input.domain)
    )
      continue;
    const key = normalize(url);
    const list = terms.get(key) ?? [];
    if (list.length < 20 && editorialOverlap(input.topic, term) > 0)
      list.push(term);
    terms.set(key, list);
  }
  const unique = new Map<string, LinkPage & { score: number }>();
  for (const page of [...input.mapped, ...input.pages]) {
    if (!sameSitePage(page.url, input.domain) || !isEditorialPage(page.url))
      continue;
    const url = normalize(page.url);
    if (input.target && url === normalize(input.target)) continue;
    const phrases = terms.get(url) ?? [];
    const matched = phrases.filter(
      (t) =>
        editorialOverlap(t, page.title, true) > 0 &&
        editorialOverlap(input.topic, t) > 0,
    );
    const relevance = Math.max(
      editorialOverlap(input.topic, page.title),
      ...matched.map((t) => editorialOverlap(input.topic, t)),
    );
    let score = mapped.has(page.url)
      ? 100 + input.mapped.length - mapped.get(page.url)!
      : relevance;
    if (score <= 0 || unique.has(url)) continue;
    const article = articles.has(page.url);
    const rank = ranks.get(url);
    const opportunity = rank
      ? rank.position > 3 && rank.position <= 20
        ? 30
        : rank.position <= 3
          ? 10
          : 15
      : 0;
    const linkScore = Math.min(
      100,
      Math.min(40, relevance * 10) +
        (mapped.has(page.url) ? 20 : 0) +
        (article ? 10 : 0) +
        opportunity,
    );
    if (input.rankRows) score = mapped.get(page.url) === 0 ? 101 : linkScore;
    unique.set(url, {
      url: page.url,
      title: page.title,
      ...(knownTypes.has(url) ? { pageType: knownTypes.get(url) } : {}),
      ...(matched.length ? { anchors: matched } : {}),
      score,
      ...(input.rankRows
        ? {
            linkScore,
            ...(rank
              ? { position: rank.position, impressions: rank.impressions }
              : {}),
          }
        : {}),
    });
  }
  const ranked = sort([...unique.values()], (a, b) => b.score - a.score);
  // Reserve a prompt slot for a relevant page outside the saved cluster.
  const outside = ranked.find((page) => !mapped.has(page.url));
  if (outside && ranked.indexOf(outside) > 2) {
    ranked.splice(ranked.indexOf(outside), 1);
    ranked.splice(2, 0, outside);
  }
  return ranked
    .slice(0, 10)
    .map(({ score: _score, kind: _kind, ...page }) => page);
}

export async function verifyArticleLinks(
  candidates: LinkPage[],
  topic?: string,
) {
  const results = await Promise.all(
    candidates.map(async (candidate) => {
      let currentType: PageType | undefined;
      const result = await readPages([candidate.url], 1, {
        articleBody: true,
        inspectHtml(html) {
          currentType = inspectPageType(html, candidate.url);
        },
      }).catch(() => null);
      const page = result?.pages.find(
        (item) => normalize(item.url) === normalize(candidate.url),
      );
      if (!page?.text.trim()) return [];
      const { anchors: terms, ...target } = candidate;
      const title = page.title || candidate.title;
      // A stale title or good position alone cannot make the destination useful.
      const body = normalizeTopicText(page.text.slice(0, 8000));
      if (
        topic &&
        !editorialOverlap(topic, body) &&
        !editorialOverlap(topic, title)
      )
        return [];
      if (
        topic &&
        !editorialOverlap(title, body, true) &&
        !editorialOverlap(topic, body)
      )
        return [];
      const text = " " + normalizeTopicText(title) + " " + body + " ";
      const anchors = linkPhrases(title, terms)
        .filter((t) => text.includes(" " + t + " "))
        .slice(0, 3);
      return [
        {
          ...target,
          ...(currentType ? { pageType: currentType } : {}),
          title,
          ...(anchors.length ? { anchors } : {}),
          excerpt: page.text.slice(0, 600),
        },
      ];
    }),
  );
  return results.flat();
}
