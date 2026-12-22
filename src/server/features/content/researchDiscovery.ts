import { sort } from "remeda";
import { getDomain } from "tldts";
import { discoverSiteUrls } from "@/server/lib/scrape";
import {
  isEditorialPage,
  normalizeTopicText,
  sameSitePage,
} from "@/shared/contentClusters";
import { articleMatchers, type SourceInput } from "./articleSourceMatch";
import { isArchive, pageTypeOf } from "@/shared/clusterPageType";
import { topicKey } from "@/shared/keywordStrategy";
import { offTopicComparison } from "@/shared/articleFocus";
import { editorialTerms } from "./editorialTerms";

type Result = SourceInput["results"][number];
const hostKey = (host: string) =>
  getDomain(host, { allowPrivateDomains: true }) ?? host;

// Only saved competitors from this project, never a URL supplied as a search term.
// Keep these candidates separate from measured positions.
export async function discoverCompetitorArticles(
  domain: string,
  keyword: string,
  rivals: string[],
  discover = discoverSiteUrls,
): Promise<Result[]> {
  const hosts = new Map<string, string>();
  for (const rival of rivals) {
    try {
      const url = new URL(rival.includes("://") ? rival : "https://" + rival);
      if (
        !/^https?:$/.test(url.protocol) ||
        url.username ||
        url.password ||
        url.port ||
        !getDomain(url.hostname) ||
        sameSitePage(url.href, domain)
      )
        continue;
      hosts.set(hostKey(url.hostname), url.hostname);
      if (hosts.size === 3) break;
    } catch {
      continue;
    }
  }
  const { relevance } = articleMatchers(domain, {
    keyword,
    selected: [],
    results: [],
    deep: true,
  });
  const aliases = editorialTerms(domain, keyword);
  const groups = await Promise.all(
    [...hosts.values()].map(async (host) => {
      const index = await discover(host, 120, "cluster").catch(() => null);
      if (!index || index.blocked) return [];
      return sort(
        index.urls.flatMap((url) => {
          try {
            const parsed = new URL(url);
            if (
              url.length > 2048 ||
              !sameSitePage(url, host) ||
              !isEditorialPage(url) ||
              isArchive(pageTypeOf({ url })) ||
              /\/(?:tags?|author|gallery|page|category)\//i.test(
                parsed.pathname,
              ) ||
              parsed.pathname === "/"
            )
              return [];
            const slug =
              decodeURIComponent(parsed.pathname)
                .split("/")
                .filter(Boolean)
                .at(-1)
                ?.replace(/[-_]+/g, " ") ?? "";
            const title = (index.anchors?.[url] || slug).trim().slice(0, 180);
            const score = relevance(title);
            if (!score || offTopicComparison(keyword, title, aliases))
              return [];
            return [
              {
                url,
                title,
                referringDomains: null,
                score:
                  score +
                  Number(
                    normalizeTopicText(title) === normalizeTopicText(keyword),
                  ) *
                    10 +
                  Number(topicKey(title) === topicKey(keyword)) * 6 +
                  Number(topicKey(slug) === topicKey(keyword)) * 4,
              },
            ];
          } catch {
            return [];
          }
        }),
        (a, b) => b.score - a.score,
      ).slice(0, 2);
    }),
  );
  return groups
    .flatMap((g) => g.slice(0, 1))
    .concat(groups.flatMap((g) => g.slice(1)))
    .map(({ url, title, referringDomains }) => ({
      url,
      title,
      referringDomains,
    }));
}

export function mergeResearchResults(rows: Result[], translation?: string) {
  const unique = new Map<string, Result>();
  for (const row of rows) {
    try {
      const url = new URL(row.url);
      if (
        !/^https?:$/.test(url.protocol) ||
        url.username ||
        url.password ||
        url.port ||
        row.url.length > 2048
      )
        continue;
      url.hash = "";
      const remove: string[] = [];
      for (const k of url.searchParams.keys())
        if (/^(utm_|gclid$|fbclid$)/i.test(k)) remove.push(k);
      for (const k of remove) url.searchParams.delete(k);
      const id = url.href.replace(/\/$/, "");
      const previous = unique.get(id);
      if (previous && (previous.rank || !row.rank)) continue;
      unique.set(id, {
        ...row,
        url: url.href,
        translatedTopic: translation ?? row.translatedTopic,
      });
    } catch {
      continue;
    }
  }
  return [...unique.values()].slice(0, 20);
}
