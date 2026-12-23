import {
  clusterLinkUrlKey,
  clusterSearchTopic,
  isEditorialPage,
  normalizeTopicText,
  sameSitePage,
  sameTopicTitle,
  type DiscoveredClusterPage,
  type ContentCluster,
} from "./contentClusters";
import { supportsTopic } from "./clusterEvidence";
import { sort } from "remeda";
import { formatFor, topicKey } from "./keywordStrategy";
import { phraseKey } from "./iranKeywordResearch";
import { isArchive, pageTypeOf } from "./clusterPageType";
import type { exactQueryMetrics } from "./articleCompetition";

type Metric = ReturnType<typeof exactQueryMetrics>[number];
type Page = DiscoveredClusterPage;
const key = (url: string) => clusterLinkUrlKey(url) ?? url;
function addMetric(previous: Metric | undefined, next: Metric, url: string) {
  if (!previous) return { ...next, url };
  const impressions = next.impressions + previous.impressions;
  return {
    url,
    impressions,
    clicks: previous.clicks + next.clicks,
    position:
      (next.impressions * next.position +
        previous.impressions * previous.position) /
      impressions,
  };
}
// A subtopic can earn clicks for the head query without being the hub.
export function primarySubject(
  keyword: string,
  page: Page,
  includeSlug = false,
) {
  const subject = topicKey(normalizeTopicText(keyword));
  const title = page.title.split(/[|｜»]/u)[0].trim();
  const headings = [title, title.split(/[؟?:؛]|\s+[–—-]\s+/u)[0]];
  if (includeSlug) headings.push(clusterSearchTopic(page.url));
  return (
    !!subject &&
    headings.some(
      (h) =>
        topicKey(
          normalizeTopicText(h).replace(
            /^(?:راهنمای جامع|راهنمای کامل|همه چیز درباره) /u,
            "",
          ),
        ) === subject,
    )
  );
}
function relevance(page: Page, keyword: string, verified = false) {
  const type = pageTypeOf(page);
  const goal = formatFor(keyword);
  // Titles and slugs only select a shortlist to read. Recommendations require body or query evidence.
  const labels = verified
    ? [page.title.split(/[|｜»]/u)[0]]
    : [
        ...page.title.split(/[|｜»]/u)[0].split(/\s+[–—-]\s+/u),
        clusterSearchTopic(page.url),
      ];
  const topic = (v: string) =>
    topicKey(normalizeTopicText(v)).replace(
      /(?<=\p{Script=Arabic}) (?=\p{Script=Arabic})/gu,
      "",
    );
  const requested = topic(keyword);
  const exact = !!requested && labels.some((t) => topic(t) === requested);
  const related = labels.some((t) => sameTopicTitle(keyword, t));
  const approved =
    page.pillarTopics?.some((t) => phraseKey(t) === phraseKey(keyword)) ??
    false;
  const historical = page.gsc?.terms.some(
    (t) => phraseKey(t) === phraseKey(keyword),
  );
  const narrow =
    type === "portfolio" || type === "portfolioCategory"
      ? goal !== "gallery"
      : type === "product"
        ? goal !== "product"
        : isArchive(type)
          ? !exact
          : !exact &&
            labels.some(
              (t) =>
                ["comparison", "gallery"].includes(formatFor(t)) &&
                formatFor(t) !== goal,
            );
  const supported = supportsTopic(page, keyword);
  const fit = verified
    ? supported
      ? 3
      : historical
        ? 1
        : 0
    : exact
      ? 3
      : related
        ? 2
        : historical
          ? 1
          : 0;
  return { fit, narrow, approved };
}

// Resolve aliases only to a known page of this project. Keep the highest-click
// result visible even when it answers a narrower question than the pillar.
export function rankPillars(
  keyword: string,
  domain: string,
  inventory: Page[],
  metrics: Metric[],
  options: {
    limit?: number;
    verified?: boolean;
    priority?: (url: string) => number;
  } = {},
) {
  const eligible = (url: string) =>
    url.length <= 1000 && sameSitePage(url, domain) && isEditorialPage(url);
  const pages = new Map<string, Page>();
  for (const page of inventory) {
    if (!eligible(page.url)) continue;
    const id = key(page.url);
    pages.set(id, { ...pages.get(id), ...page });
  }
  for (const row of metrics) {
    if (!eligible(row.url) || pages.has(key(row.url))) continue;
    pages.set(key(row.url), {
      url: row.url,
      title: clusterSearchTopic(row.url).slice(0, 180) || domain,
    });
  }
  const resolve = (page: Page) => {
    const target = page.canonicalUrl && pages.get(key(page.canonicalUrl));
    return target &&
      (!target.canonicalUrl || key(target.canonicalUrl) === key(target.url))
      ? target
      : page;
  };
  const counts = new Map<string, Metric>();
  for (const row of metrics) {
    const page = pages.get(key(row.url));
    if (!page || !eligible(row.url)) continue;
    const { url } = resolve(page);
    counts.set(key(url), addMetric(counts.get(key(url)), row, url));
  }
  const groups = new Map<
    string,
    {
      page: Page;
      aliases: string[];
      fit: number;
      narrow: boolean;
      approved: boolean;
    }
  >();
  for (const original of pages.values()) {
    const page = resolve(original);
    if (
      options.verified &&
      (page.bodyKind !== "text" ||
        (page.canonicalUrl && key(page.canonicalUrl) !== key(page.url)))
    )
      continue;
    const id = key(page.url);
    const info = relevance(original, keyword, options.verified);
    if (!info.fit && !info.approved && !counts.has(id) && original === page)
      continue;
    const item = groups.get(id) ?? {
      page,
      aliases: [],
      ...relevance(page, keyword, options.verified),
    };
    if (!options.verified || original === page)
      item.fit = Math.max(info.fit, item.fit);
    item.approved ||= info.approved;
    if (original !== page) item.aliases.push(original.url);
    groups.set(id, item);
  }
  const top = Math.max(
    0,
    ...Array.from(groups.keys(), (id) => counts.get(id)?.clicks ?? 0),
  );
  const choices = sort(
    Array.from(groups.values()).flatMap((item) => {
      const metric = counts.get(key(item.page.url)) ?? null;
      if (!metric && !item.fit && !item.approved) return [];
      if (
        options.verified &&
        !metric &&
        !item.approved &&
        new URL(item.page.url).pathname === "/"
      )
        return [];
      const most = top > 0 && metric?.clicks === top;
      const priority = item.approved
        ? 5
        : item.narrow
          ? 0
          : metric?.clicks
            ? 4
            : item.fit;
      const primary =
        !item.narrow &&
        primarySubject(keyword, item.page, !options.verified) &&
        (!options.verified || item.fit === 3);
      return [{ ...item, metric, most, priority, primary }];
    }),
    (a, b) =>
      Number(b.approved) - Number(a.approved) ||
      Number(b.primary) - Number(a.primary) ||
      b.priority - a.priority ||
      (b.metric?.clicks ?? 0) - (a.metric?.clicks ?? 0) ||
      b.fit - a.fit ||
      (b.metric?.impressions ?? 0) - (a.metric?.impressions ?? 0) ||
      (options.priority?.(b.page.url) ?? 0) -
        (options.priority?.(a.page.url) ?? 0) ||
      (options.verified
        ? (b.page.bodyWords ?? 0) - (a.page.bodyWords ?? 0)
        : a.page.url.length - b.page.url.length),
  );
  const limit = options.limit ?? 3;
  const best = choices.slice(0, limit);
  const leader = choices.find((c) => c.most);
  if (leader && !best.includes(leader)) best[limit - 1] = leader;
  return best;
}

export function assignPillar(
  clusters: ContentCluster[],
  keyword: string,
  page: ContentCluster["pillar"],
  aliases: string[],
  {
    members = [],
    expected,
  }: {
    members?: ContentCluster["pages"];
    expected?: ContentCluster | null;
  } = {},
) {
  const urls = new Set([page.url, ...aliases].map(key));
  const existing = clusters.filter((c) => urls.has(key(c.pillar.url)));
  if (
    existing.length > 1 ||
    clusters.some(
      (c) =>
        !urls.has(key(c.pillar.url)) &&
        c.pillar.pillarTopics?.some((t) => phraseKey(t) === phraseKey(keyword)),
    )
  )
    return null;
  const current = existing[0];
  if (
    expected !== undefined &&
    JSON.stringify(current ?? null) !== JSON.stringify(expected)
  )
    return null;
  const used = new Set([
    ...urls,
    ...clusters.flatMap((c) => [c.pillar, ...c.pages].map((p) => key(p.url))),
  ]);
  for (const member of members) {
    const id = key(member.url);
    if (
      used.has(id) ||
      member.bodyKind !== "text" ||
      isArchive(pageTypeOf(member))
    )
      return null;
    used.add(id);
  }
  const pages = [...(current?.pages ?? []), ...members];
  if (pages.length > 20) return null;
  if (current?.pages.some((p) => urls.has(key(p.url)))) return null;
  const topics = current?.pillar.pillarTopics ?? [];
  const pillar = {
    ...current?.pillar,
    ...page,
    pillarTopics: topics.some((t) => phraseKey(t) === phraseKey(keyword))
      ? topics
      : [...topics, keyword],
  };
  if (pillar.pillarTopics.length > 50 || (!current && clusters.length >= 20))
    return null;
  return current
    ? clusters.map((c) => (c === current ? { ...c, pillar, pages } : c))
    : [...clusters, { pillar, pages }];
}
