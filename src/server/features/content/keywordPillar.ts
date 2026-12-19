import {
  automaticTopics,
  inspectionList,
  suggestedMembers,
} from "./automaticClusters";
import { load } from "cheerio";
import { clusterBody } from "./clusterBody";
import { GscService } from "@/server/features/gsc/services/GscService";
import { projectSiteIndex } from "./projectSiteIndex";
import { readPages } from "@/server/lib/scrape";
import { exactQueryMetrics } from "@/shared/articleCompetition";
import { rankPillars } from "@/shared/keywordPillar";
import {
  clusterSearchTopic,
  clusterLinkUrlKey,
  sameSitePage,
  isEditorialPage,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { readContentClusters, readDiscoveredPages } from "./contentClusters";
import { declaredCanonical, inspectPageType } from "./inspectPageType";

async function performanceFor(
  projectId: string,
  domain: string,
  keyword: string,
) {
  if (!(await GscService.getConnection(projectId)))
    return { status: "disconnected" as const, metrics: [] };
  const data = await GscService.getPerformance({
    projectId,
    dateRange: "last_3_months",
    dimensions: ["query", "page"],
    filters: [{ dimension: "query", operator: "equals", expression: keyword }],
    rowLimit: 100,
    type: "web",
    dataState: "final",
  });
  return {
    status: "connected" as const,
    metrics: exactQueryMetrics(data.rows, domain, keyword),
  };
}

async function limited<T>(work: Promise<T>, fallback: T, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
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
async function leadingQueries(projectId: string) {
  if (!(await GscService.getConnection(projectId))) return [];
  const report = await GscService.getPerformance({
    projectId,
    dateRange: "last_3_months",
    dimensions: ["query"],
    rowLimit: 100,
    type: "web",
    dataState: "final",
  });
  return report.rows.flatMap((row) => (row.keys?.[0] ? [row.keys[0]] : []));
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
) {
  const unavailable = { status: "unavailable" as const, metrics: [] };
  const getReport = (keyword: string) =>
    limited<Awaited<ReturnType<typeof performanceFor>> | typeof unavailable>(
      performanceFor(projectId, domain, keyword),
      unavailable,
      12000,
    );
  const [stored, clusters, site, initial, queries] = await Promise.all([
    readDiscoveredPages(projectId),
    readContentClusters(projectId),
    limited<Awaited<ReturnType<typeof projectSiteIndex>>>(
      projectSiteIndex(projectId, domain, 5000),
      { registered: null, blocked: true, urls: [] },
      20000,
    ),
    requested ? getReport(requested) : null,
    requested ? [] : limited(leadingQueries(projectId), [], 9000),
  ]);
  const inventory: DiscoveredClusterPage[] = [
    ...site.urls.map((url) => ({
      url,
      title:
        site.anchors?.[url]?.trim() ||
        clusterSearchTopic(url).slice(0, 180) ||
        domain,
    })),
    ...stored,
    ...clusters.flatMap((c) => [c.pillar, ...c.pages]),
  ];
  const topics = requested
    ? []
    : automaticTopics(domain, inventory, saved, queries, clusters);
  const keyword = requested || topics[0] || "";
  const report = initial ?? (keyword ? await getReport(keyword) : unavailable);
  const first = !keyword
    ? []
    : rankPillars(keyword, domain, inventory, report.metrics, {
        limit: 6,
      });
  const shortlist = inspectionList(
    domain,
    keyword,
    inventory,
    first.map((item) => item.page),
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
  const choices = rankPillars(keyword, domain, checked, report.metrics, {
    verified: true,
  }).map(({ page, aliases, ...evidence }) => ({
    ...evidence,
    aliases: aliases.slice(0, 20),
    members: suggestedMembers(
      domain,
      keyword,
      { pillar: page, aliases },
      checked,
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
    hasMetrics: report.metrics.length > 0,
    incomplete: readCount < shortlist.length,
    registered: site.registered,
    source:
      site.source ??
      (site.urls.length > 1 ? ("xml" as const) : ("none" as const)),
  };
}
