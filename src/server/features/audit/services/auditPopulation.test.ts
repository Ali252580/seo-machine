import { it, expect } from "vitest";
import { population } from "./auditCoverage";
import { initialNodeCrawlState } from "./nodeCrawlState";
it("PE09 reads the saved queue instead of subtracting the crawl cap", () => {
  const urls = Array.from(
    { length: 102 },
    (_, i) => "https://example.org/" + i,
  );
  const crawl = initialNodeCrawlState(urls[0]);
  crawl.seen = urls;
  crawl.pending = urls
    .slice(10)
    .map((url) => ({ url, sitemap: true, depth: null }));
  expect(population(JSON.stringify({ crawl, maxPages: 10 }))).toEqual({
    discovered: 102,
    pending: 92,
    skipped: 0,
  });
  crawl.pending.pop();
  crawl.skippedRobots = 1;
  expect(population(JSON.stringify({ crawl })).pending).toBe(91);
  for (const c of ["{}", "{"]) expect(population(c).pending).toBeNull();
});
