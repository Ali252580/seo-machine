import { storedField } from "../../storedFields";
import { nodeCrawlStateSchema } from "./nodeCrawlState";
export function savedCrawl(config: string) {
  try {
    return nodeCrawlStateSchema.safeParse(storedField(config, "crawl")).data;
  } catch {
    return undefined;
  }
}
export function population(config: string) {
  const crawl = savedCrawl(config);
  return {
    pending: crawl?.pending.length ?? null,
    skipped: crawl?.skippedRobots ?? null,
    discovered: crawl?.seen.length ?? null,
  };
}
export function auditCoverage(
  config: string,
  pages: {
    url: string;
    fetchClass: string;
    statusCode: number | null;
    inSitemap: boolean;
  }[],
  issues: { pageUrl: string; issueType: string; detailsJson: string | null }[],
) {
  const crawl = savedCrawl(config);
  const broken = new Map(
    pages
      .filter((p) => p.fetchClass === "ok" && p.statusCode === 404)
      .map((p) => [
        p.url,
        {
          url: p.url,
          sitemap: p.inSitemap,
          sources: new Map<
            string,
            { url: string; anchor: string | null; nofollow: boolean | null }
          >(),
        },
      ]),
  );
  for (const [source, targets] of Object.entries(crawl?.edges ?? {})) {
    targets.forEach((url, i) => {
      const info = crawl?.linkInfo?.[source]?.[i];
      broken.get(url)?.sources.set(source, {
        url: source,
        anchor: info?.anchor ?? null,
        nofollow: info?.nofollow ?? null,
      });
    });
  }
  for (const issue of issues) {
    if (issue.issueType !== "broken-internal-link") continue;
    try {
      const target = storedField(issue.detailsJson, "targetUrl");
      if (typeof target !== "string") continue;
      const dest = broken.get(target);
      if (dest && !dest.sources.has(issue.pageUrl))
        dest.sources.set(issue.pageUrl, {
          url: issue.pageUrl,
          anchor: null,
          nofollow: null,
        });
    } catch {
      continue;
    }
  }
  return {
    pending: crawl?.pending.length ?? null,
    skipped: crawl?.skippedRobots ?? null,
    discovered: crawl?.seen.length ?? null,
    broken: [...broken.values()].map(({ url, sitemap, sources }) => ({
      url,
      sitemap,
      sources: [...sources.values()],
    })),
  };
}
