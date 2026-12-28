import { it, expect } from "vitest";
import { auditCoverage } from "./auditCoverage";
import { initialNodeCrawlState } from "./nodeCrawlState";
it("separates sources, 404 destinations, blocked URLs and pending pages", () => {
  const urls = Array.from(
    { length: 136 },
    (_, i) => "https://example.org/" + i,
  );
  const crawl = initialNodeCrawlState(urls[0]);
  crawl.seen = urls;
  crawl.pending = urls
    .slice(100)
    .map((url) => ({ url, sitemap: true, depth: null }));
  crawl.edges = { [urls[1]]: [urls[3]], [urls[2]]: [urls[3]] };
  crawl.linkInfo = { [urls[1]]: [{ anchor: "more", nofollow: true }] };
  const coverage = auditCoverage(
    JSON.stringify({ crawl }),
    urls.slice(0, 100).map((url, i) => ({
      url,
      statusCode: i === 3 || i === 4 ? 404 : 200,
      fetchClass: i === 4 ? "blocked" : "ok",
      inSitemap: true,
    })),
    [],
  );
  expect(coverage.pending).toBe(36);
  expect(coverage.broken).toHaveLength(1);
  expect(coverage.broken[0].sources).toHaveLength(2);
  expect(coverage.broken[0].sources[0].anchor).toBe("more");
});
it("does not interpret missing discovery history as zero", () =>
  expect(auditCoverage("{}", [], []).pending).toBeNull());
