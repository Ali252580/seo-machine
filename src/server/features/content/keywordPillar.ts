import { optionalBrain, matchingUrls } from "./brainContext";
import {
  automaticTopics,
  inspectionList,
  suggestedMembers,
} from "./automaticClusters";
import { load } from "cheerio";
import { clusterBody } from "./clusterBody";
import {
  projectSearch,
  leadingQueries,
  loadPillarReport,
  limited,
} from "./pillarSearchConsole";
import { pillarInsights, searchInventory } from "./pillarInsights";
import { projectSiteIndex } from "./projectSiteIndex";
import { readPages } from "@/server/lib/scrape";
import { rankPillars, primarySubject } from "@/shared/keywordPillar";
import {
  clusterSearchTopic,
  clusterLinkUrlKey,
  sameSitePage,
  isEditorialPage,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { readContentClusters, readDiscoveredPages } from "./contentClusters";
import { declaredCanonical, inspectPageType } from "./inspectPageType";

async function inspect(page: DiscoveredClusterPage) {
  let canonicalUrl: string | undefined;
  let heading = "";
  let pageType = page.pageType;
  let evidence: ReturnType<typeof clusterBody> | undefined;
  const result = await readPages([page.url], 1, {
    inspectHtml(html) {
      heading = load(html)("h1")
        .first()
        .text()
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);
      evidence = clusterBody(html);
      canonicalUrl = declaredCanonical(html, page.url);
      pageType = inspectPageType(html, page.url) ?? pageType;
    },
  });
  const read = result.pages[0];
  return read
    ? {
        ...page,
        title: heading || read.title?.slice(0, 180) || page.title.slice(0, 180),
        pageType,
        ...evidence,
        canonicalUrl,
      }
    : page;
}
export async function inspectClusterBatch(pages: DiscoveredClusterPage[]) {
  return Promise.all(pages.map((page) => limited(inspect(page), page, 6500)));
}
async function inspectCandidates(pages: DiscoveredClusterPage[]) {
  const checked: DiscoveredClusterPage[] = [];
  for (let i = 0; i < pages.length; i += 6) {
    const batch = pages.slice(i, i + 6);
    const results = await inspectClusterBatch(batch);
    for (const [index, page] of results.entries()) {
      if (page !== batch[index] && page.bodyKind) checked.push(page);
    }
  }
  return checked;
}
export async function findPillars(
  projectId: string,
  domain: string,
  requested: string,
  saved: string[] = [],
  additional: DiscoveredClusterPage[] = [],
) {
  const source = projectSearch(projectId, domain);
  const getReport = async (keyword: string) =>
    loadPillarReport(await source, domain, keyword);
  const [stored, clusters, site, initial, queries, memory] = await Promise.all([
    readDiscoveredPages(projectId),
    readContentClusters(projectId),
    limited<Awaited<ReturnType<typeof projectSiteIndex>>>(
      projectSiteIndex(projectId, domain, 5000),
      { registered: null, blocked: true, urls: [] },
      20000,
    ),
    requested ? getReport(requested) : null,
    requested ? [] : source.then(leadingQueries),
    optionalBrain(projectId, domain),
  ]);
  const inventory: DiscoveredClusterPage[] = [
    ...site.urls.map((url) => ({
      url,
      title:
        site.anchors?.[url]?.trim() ||
        clusterSearchTopic(url).slice(0, 180) ||
        domain,
    })),
    ...additional,
    ...stored.map((p) => ({ ...p, gsc: undefined })),
    ...clusters.flatMap((c) => [c.pillar, ...c.pages]),
  ];
  const context = requested
    ? null
    : await import("../project-context/services/ProjectContextService")
        .then((m) => m.getProjectContext(projectId))
        .catch(() => null);
  const topics = requested
    ? []
    : automaticTopics(
        domain,
        inventory,
        {
          saved,
          profile: context?.sections
            .filter(
              (f) => f.key === "business_overview" || f.key === "current_goal",
            )
            .map((f) => f.content)
            .join(" "),
        },
        queries,
        clusters,
      );
  const keyword = requested || topics[0] || "";
  const semantic = matchingUrls(memory, keyword);
  const report = initial ?? (await getReport(keyword));
  const before = pillarInsights(report, []);
  const candidates = searchInventory(report, domain, inventory).map(
    before.enrich,
  );
  const first = !keyword
    ? []
    : rankPillars(keyword, domain, candidates, report.metrics, {
        limit: 6,
        priority: before.priority,
      });
  const shortlist = inspectionList(
    domain,
    keyword,
    candidates,
    [
      ...candidates.filter((p) => primarySubject(keyword, p, true)).slice(0, 4),
      ...first.map((item) => item.page),
      ...candidates.filter((p) => semantic(p.url)).slice(0, 3),
    ],
    before.priority,
  );
  const checked = await inspectCandidates(shortlist);
  const readCount = checked.length;
  // A declared canonical may live under an unrelated slug outside the sitemap.
  const known = new Set(
    checked.filter((p) => p.bodyKind).map((p) => clusterLinkUrlKey(p.url)),
  );
  const targets = checked.flatMap(({ canonicalUrl: url }) =>
    url &&
    sameSitePage(url, domain) &&
    isEditorialPage(url) &&
    !known.has(clusterLinkUrlKey(url))
      ? [url]
      : [],
  );
  await Promise.all(
    [...new Set(targets)].slice(0, 6).map(async (url) => {
      const page = {
        url,
        title: clusterSearchTopic(url).slice(0, 180) || domain,
      };
      const verified = await limited<DiscoveredClusterPage | null>(
        inspect(page),
        null,
        4500,
      );
      if (verified && verified !== page) checked.push(verified);
    }),
  );
  const analysis = pillarInsights(report, checked);
  const withEvidence = checked.map(analysis.enrich);
  const choices = rankPillars(keyword, domain, withEvidence, report.metrics, {
    priority: (url) => analysis.priority(url) + (semantic(url) ? 1 : 0),
    verified: true,
    limit: 8,
  }).map(({ page, aliases, ...evidence }) => ({
    ...evidence,
    aliases: aliases.slice(0, 20),
    insight: analysis.byPage(page.url),
    saved:
      clusters
        .find((c) =>
          [page.url, ...aliases].some(
            (url) => clusterLinkUrlKey(url) === clusterLinkUrlKey(c.pillar.url),
          ),
        )
        ?.pages.filter(
          (p) => sameSitePage(p.url, domain) && isEditorialPage(p.url),
        )
        .map((p) => ({ url: p.url, insight: analysis.byPage(p.url) })) ?? [],
    members: suggestedMembers(
      domain,
      keyword,
      { pillar: page, aliases, analysis, semantic },
      withEvidence,
      clusters,
    ),
    page: {
      url: page.url,
      title: page.title,
      pageType: page.pageType,
      bodyKind: page.bodyKind,
      bodyWords: page.bodyWords,
      bodyTerms: page.bodyTerms,
    },
  }));
  return {
    keyword,
    topics,
    inspected: checked
      .filter((p) => p.bodyKind)
      .map(
        ({
          url,
          title,
          bodyTerms,
          bodyKind,
          bodyWords,
          pageType,
          canonicalUrl,
        }) => ({
          url,
          title,
          bodyTerms,
          bodyKind,
          bodyWords,
          pageType,
          canonicalUrl,
        }),
      ),
    choices,
    status: report.status,
    search: { ...report.info, conflicts: analysis.conflicts },
    hasMetrics: report.metrics.length > 0,
    incomplete: readCount < shortlist.length,
    registered: site.registered,
    source:
      site.source ??
      (site.urls.length > 1 ? ("xml" as const) : ("none" as const)),
  };
}
