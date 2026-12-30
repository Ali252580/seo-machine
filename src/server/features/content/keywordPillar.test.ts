vi.mock("../project-context/services/ProjectContextService", () => ({
  getProjectContext: async () => ({ sections: [] }),
}));
import { expect, vi, it } from "vitest";
import { findPillars } from "./keywordPillar";
const mocks = vi.hoisted(() => ({
  getConnection: vi.fn(),
  getPerformance: vi.fn(),
  discoverSiteUrls: vi.fn(),
  readPages:
    vi.fn<
      (
        urls: string[],
        limit: number,
        options: { inspectHtml: (html: string) => void },
      ) => Promise<unknown>
    >(),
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
  mocks.getConnection.mockResolvedValue({ siteUrl: "sc-domain:example.org" });
  mocks.getPerformance.mockResolvedValue({
    siteUrl: "sc-domain:example.org",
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
  mocks.getPerformance.mockRejectedValue(new Error("offline"));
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
it("automatically identifies a topic and reads supporting text, ignoring a gallery, an alias and a different site", async () => {
  const domain = "example.org";
  const hub = "https://example.org/تراس-سبز/";
  const member = hub + "طراحی-تراس-سبز/";
  const alias = hub + "تراس-سبز-تکراری/";
  const gallery = hub + "تصاویر-تراس-سبز/";
  const other = "https://other.test/تراس-سبز/";
  mocks.getConnection.mockResolvedValue(null);
  mocks.discoverSiteUrls.mockResolvedValue({
    urls: [hub, member, gallery, alias, other],
  });
  mocks.readPages.mockImplementation(async ([url], n, options) => {
    const canonical = url === alias ? member : url;
    const title = url === hub ? keyword : "طراحی تراس سبز";
    options.inspectHtml(
      '<link rel="canonical" href="' +
        canonical +
        '"><main><h1>' +
        title +
        "</h1>" +
        (url === gallery ? '<img src="pic">' : prose) +
        "</main>",
    );
    return { pages: [{ url, title }] };
  });
  const res = await findPillars("p", domain, "");
  expect(res.keyword).toBe(keyword);
  expect(res.choices[0].page.url).toBe(hub);
  expect(res.choices[0].members.map((m) => m.page.url)).toEqual([member]);
  expect(mocks.readPages.mock.calls.every(([[url]]) => url !== other)).toBe(
    true,
  );
});
it("does not turn a failed recheck into a recommendation", async () => {
  mocks.getConnection.mockResolvedValue(null);
  mocks.discoverSiteUrls.mockResolvedValue({
    urls: ["https://example.org/تراس-سبز/"],
  });
  mocks.readPages.mockRejectedValue(new Error("offline"));
  const result = await findPillars("p", "example.org", keyword);
  expect(result.incomplete).toBe(true);
  expect(result.choices).toEqual([]);
});
