import { expect, vi, it } from "vitest";
import { findPillars } from "./keywordPillar";
const mocks = vi.hoisted(() => ({
  getConnection: vi.fn(),
  getPerformance: vi.fn(),
  discoverSiteUrls: vi.fn(),
  readPages: vi.fn(),
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: mocks,
}));
vi.mock("@/server/lib/scrape", () => mocks);
vi.mock("./contentClusters", () => ({
  readContentClusters: async () => [],
  readDiscoveredPages: async () => [],
}));
const prose =
  "<p>" +
  "متن اصلی یک صفحه درباره تراس سبز با اطلاعات مفید برای خواننده ".repeat(6) +
  "</p>";
const keyword = "تراس سبز";
it("asks only for this project's exact web query and finds pages beyond the default sitemap batch", async () => {
  const url = "https://example.org/تراس-سبز/";
  mocks.getConnection.mockResolvedValue({});
  mocks.getPerformance.mockResolvedValue({
    rows: [
      { keys: [keyword, url], clicks: 11, impressions: 45, position: 3 },
      {
        keys: ["قیمت " + keyword, url],
        clicks: 80,
        impressions: 100,
        position: 1,
      },
    ],
  });
  mocks.discoverSiteUrls.mockResolvedValue({
    urls: [
      ...Array.from({ length: 260 }, (_, i) => "https://example.org/" + i),
      url,
    ],
  });
  mocks.readPages.mockImplementation(async (_urls, _limit, options) => {
    options.inspectHtml(prose);
    return { pages: [{ url }] };
  });
  const result = await findPillars("only-this", "example.org", keyword);
  expect(mocks.getPerformance).toHaveBeenCalledWith(
    expect.objectContaining({
      projectId: "only-this",
      type: "web",
      dateRange: "last_3_months",
      dimensions: ["query", "page"],
      filters: [
        { dimension: "query", operator: "equals", expression: keyword },
      ],
    }),
  );
  expect(result.choices[0].metric?.clicks).toBe(11);
  mocks.getPerformance.mockRejectedValueOnce(new Error("offline"));
  const offline = await findPillars("only-this", "example.org", keyword);
  expect(offline.status).toBe("unavailable");
  expect(offline.choices[0]).toMatchObject({ page: { url }, metric: null });
});

it("finds the canonical through the short slug even when only sitemap URLs are known", async () => {
  const short = "https://example.org/تراس-سبز/";
  const canonical = "https://example.org/terrace-green-تراس-سبز/";
  mocks.getConnection.mockResolvedValue(null);
  mocks.discoverSiteUrls.mockResolvedValue({ urls: [short, canonical] });
  mocks.readPages.mockImplementation(
    async (
      [url]: string[],
      _limit: number,
      { inspectHtml }: { inspectHtml: (s: string) => void },
    ) => {
      inspectHtml(
        '<html><head><link rel="canonical" href="' +
          canonical +
          '"/></head><body>' +
          prose +
          "</body></html>",
      );
      return { pages: [{ url, title: "تراس سبز » طراحی روف گاردن" }] };
    },
  );
  const result = await findPillars("p", "example.org", keyword);
  expect(result.status).toBe("disconnected");
  expect(result.choices).toHaveLength(1);
  expect(result.choices[0]).toMatchObject({
    page: { url: canonical },
    aliases: [short],
    metric: null,
  });
});
