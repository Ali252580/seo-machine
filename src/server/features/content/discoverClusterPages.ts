import { clusterBody } from "./clusterBody";
import { declaredCanonical, inspectPageType } from "./inspectPageType";
import { isArchive, type PageType } from "@/shared/clusterPageType";
import { GscService } from "@/server/features/gsc/services/GscService";
import {
  listWordPressPages,
  listWordPressCategories,
} from "@/server/features/wordpress/WordPressService";
import { projectSiteIndex } from "./projectSiteIndex";
import { readPages } from "@/server/lib/scrape";
import {
  sameSitePage,
  isEditorialPage,
  normalizeTopicText,
  clusterSearchTopic,
  mergeDiscoveredPages,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { discoverSiteCategories, taxonomyPages } from "./siteCategories";

export async function discoverWritingPages(
  project: {
    id: string;
    domain: string | null;
  },
  sitemapLimit = 200,
) {
  try {
    return {
      pages: await discoverContentPages(project, "sitemap", "", sitemapLimit),
      unavailable: false,
    };
  } catch {
    return { pages: [], unavailable: true };
  }
}

export async function discoverContentPages(
  project: { id: string; domain: string | null },
  source: "sitemap" | "gsc" | "wordpress",
  search: string,
  sitemapLimit = 200,
) {
  const domain = project.domain ?? "";
  if (source === "wordpress") {
    const pages = await listWordPressPages(project.id, search);
    const categories = await listWordPressCategories(project.id).catch(
      () => null,
    );
    const published = pages
      .filter(
        (page) => page.status === "publish" && sameSitePage(page.link, domain),
      )
      .map((page) => ({
        sources: ["wordpress" as const],
        url: page.link,
        title:
          page.title.rendered.replace(/<[^>]*>/g, "").slice(0, 180) ||
          page.slug,
      }));
    const taxonomy = taxonomyPages(
      categories,
      pages
        .filter((page) => page.status === "publish" && page.kind === "post")
        .map((page) => ({ ...page, categories: page.categories ?? [] })),
      domain,
    );
    return mergeDiscoveredPages([
      ...published,
      ...(await discoverSiteCategories(domain, published)),
      ...taxonomy.map((page) => ({ ...page, sources: ["wordpress" as const] })),
    ]).filter((page) => isEditorialPage(page.url));
  }
  let urls: string[];
  let mapSource: "sitemap" | "navigation" = "sitemap";
  const queries = new Map<string, Set<string>>();
  let period: { start: string; end: string } | undefined;
  if (source === "gsc") {
    const result = await GscService.getPerformance({
      projectId: project.id,
      dimensions: ["page", "query"],
      dateRange: "last_28_days",
      rowLimit: 500,
      ...(search
        ? {
            filters: [
              {
                dimension: "query" as const,
                operator: "contains" as const,
                expression: search,
              },
            ],
          }
        : {}),
    });
    period = { start: result.request.startDate, end: result.request.endDate };
    urls = result.rows.flatMap((row) => {
      const url = row.keys?.[0];
      if (!url) return [];
      const terms = queries.get(url) ?? new Set<string>();
      if (row.keys?.[1]) terms.add(row.keys[1]);
      queries.set(url, terms);
      return [url];
    });
  } else {
    const discovery = await projectSiteIndex(
      project.id,
      domain,
      search ? 5000 : sitemapLimit,
    );
    if (discovery.blocked) throw new Error("Site inventory unavailable");
    urls = discovery.urls;
    if (discovery.source === "links") mapSource = "navigation";
  }
  const candidates = [...new Set(urls)].filter(
    (url) => sameSitePage(url, domain) && isEditorialPage(url),
  );
  const matches = (text: string) =>
    !search || normalizeTopicText(text).includes(normalizeTopicText(search));
  const pages: DiscoveredClusterPage[] = candidates.map((url) => ({
    url,
    sources: [
      source === "gsc"
        ? "gsc"
        : url === urls[0] && new URL(url).pathname === "/"
          ? "home"
          : mapSource,
    ],
    ...(period
      ? { gsc: { ...period, terms: [...(queries.get(url) ?? [])] } }
      : {}),
    title: clusterSearchTopic(url).slice(0, 180) || domain,
  }));
  // Read a small batch for real titles; remaining labels are explicitly URL-derived in the UI.
  const preferred = search
    ? pages.filter((page) =>
        matches(`${page.title} ${(page.gsc?.terms ?? []).join(" ")}`),
      )
    : pages;
  const toRead = (preferred.length ? preferred : pages).slice(0, 12);
  const bodies = new Map<string, ReturnType<typeof clusterBody>>();
  const types = new Map<string, PageType>();
  const canonicals = new Map<string, string>();
  const readings = await Promise.all(
    toRead.map((page) =>
      readPages([page.url], 1, {
        inspectHtml(html) {
          bodies.set(page.url, clusterBody(html));
          const canonical = declaredCanonical(html, page.url);
          if (canonical && isEditorialPage(canonical))
            canonicals.set(page.url, canonical);
          const type = inspectPageType(html, page.url);
          if (type) types.set(page.url, type);
        },
      }),
    ),
  );
  const titles = new Map(
    readings.flatMap((result) =>
      result.pages
        .filter((page) => page.title)
        .map((page) => [page.url, page.title!] as const),
    ),
  );
  const titled: DiscoveredClusterPage[] = pages.map((page) => {
    const pageType = types.get(page.url);
    return {
      ...page,
      ...bodies.get(page.url),
      ...(canonicals.has(page.url)
        ? { canonicalUrl: canonicals.get(page.url) }
        : {}),
      ...(pageType
        ? {
            pageType,
            ...(isArchive(pageType)
              ? { kind: "category" as const }
              : pageType === "article"
                ? { kind: "article" as const }
                : {}),
          }
        : {}),
      title: (titles.get(page.url) ?? page.title).slice(0, 180),
    };
  });
  const structure = await discoverSiteCategories(domain, titled);
  // URL discovery includes the root even when all public reads failed.
  if (
    source === "sitemap" &&
    candidates.length <= 1 &&
    !structure.length &&
    readings.every((read) => !read.pages.length)
  ) {
    throw new Error("No readable site inventory");
  }
  const combined = mergeDiscoveredPages([...titled, ...structure]).filter(
    (page) => isEditorialPage(page.url),
  );
  const matchingCategories = new Set(
    combined
      .filter((page) => page.kind === "category" && matches(page.title))
      .map((page) => page.url),
  );
  const matching = combined.filter(
    (page) =>
      matches(
        `${page.title} ${clusterSearchTopic(page.url)} ${(page.gsc?.terms ?? []).join(" ")}`,
      ) || page.categoryUrls?.some((url) => matchingCategories.has(url)),
  );
  return source === "sitemap" && search ? matching.slice(0, 200) : matching;
}
