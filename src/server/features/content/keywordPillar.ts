import { GscService } from "@/server/features/gsc/services/GscService";
import { discoverSiteUrls, readPages } from "@/server/lib/scrape";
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
  let pageType = page.pageType;
  const result = await readPages([page.url], 1, {
    inspectHtml(html) {
      canonicalUrl = declaredCanonical(html, page.url);
      pageType = inspectPageType(html, page.url) ?? pageType;
    },
  });
  const read = result.pages[0];
  return read
    ? {
        ...page,
        title: read.title?.slice(0, 180) || page.title,
        pageType,
        canonicalUrl,
      }
    : page;
}
export async function findPillars(
  projectId: string,
  domain: string,
  keyword: string,
) {
  const unavailable = { status: "unavailable" as const, metrics: [] };
  const [stored, clusters, site, report] = await Promise.all([
    readDiscoveredPages(projectId),
    readContentClusters(projectId),
    limited(discoverSiteUrls(domain, 5000), { blocked: true, urls: [] }, 12000),
    limited<Awaited<ReturnType<typeof performanceFor>> | typeof unavailable>(
      performanceFor(projectId, domain, keyword),
      unavailable,
      12000,
    ),
  ]);
  const inventory: DiscoveredClusterPage[] = [
    ...site.urls.map((url) => ({
      url,
      title: clusterSearchTopic(url).slice(0, 180) || domain,
    })),
    ...stored,
    ...clusters.flatMap((c) => [c.pillar, ...c.pages]),
  ];
  const ranked = () => rankPillars(keyword, domain, inventory, report.metrics);
  const first = ranked();
  const checked = await Promise.all(
    first.map(({ page }) => limited(inspect(page), page, 6500)),
  );
  inventory.push(...checked);
  // A declared canonical may live under an unrelated slug outside the sitemap.
  const known = new Set(inventory.map((p) => clusterLinkUrlKey(p.url)));
  const targets = checked.flatMap(({ canonicalUrl: url }) =>
    url &&
    sameSitePage(url, domain) &&
    isEditorialPage(url) &&
    !known.has(clusterLinkUrlKey(url))
      ? [url]
      : [],
  );
  await Promise.all(
    [...new Set(targets)].map(async (url) => {
      const page = {
        url,
        title: clusterSearchTopic(url).slice(0, 180) || domain,
      };
      const verified = await limited<DiscoveredClusterPage | null>(
        inspect(page),
        null,
        4500,
      );
      if (verified && verified !== page) inventory.push(verified);
    }),
  );
  const choices = ranked().map(({ page, aliases, ...evidence }) => ({
    ...evidence,
    aliases: aliases.slice(0, 20),
    page: { url: page.url, title: page.title, pageType: page.pageType },
  }));
  return {
    choices,
    status: report.status,
    hasMetrics: report.metrics.length > 0,
    hasSitemap: site.urls.length > 1,
  };
}
