import { it, expect, vi } from "vitest";
import {
  loadPillarReport,
  projectSearch,
  closedMonths,
  topicPattern,
} from "./pillarSearchConsole";
import { pillarInsights } from "./pillarInsights";
import { findPillars } from "./keywordPillar";
import { automaticTopics } from "./automaticClusters";
import type { GscPerformanceInput } from "@/server/features/gsc/searchAnalytics";
import type { DiscoveredClusterPage } from "@/shared/contentClusters";

const mocks = vi.hoisted(() => ({
  getConnection: vi.fn(),
  getPerformance: vi.fn<(input: GscPerformanceInput) => Promise<unknown>>(),
  readPages:
    vi.fn<
      (
        urls: string[],
        limit: number,
        options: { inspectHtml: (html: string) => void },
      ) => Promise<unknown>
    >(),
  discoverSiteUrls: vi.fn(),
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: mocks,
}));
vi.mock("@/server/lib/scrape", () => mocks);
vi.mock("./contentClusters", () => ({
  readContentClusters: async () => [],
  readDiscoveredPages: async () => [],
}));
const siteUrl = "sc-domain:example.org";
const domain = "example.org";
const keyword = "تراس سبز";
const hub = "https://example.org/hub";
const other = "https://example.org/123";
const alias = "https://example.org/alias";
const related = "قیمت تراس سبز";
const stat = (
  keys: string[],
  clicks: number,
  impressions: number,
  position: number,
) => ({ keys, clicks, impressions, position, ctr: clicks / impressions });
const page = (url: string, title: string): DiscoveredClusterPage => ({
  url,
  title,
  bodyKind: "text",
  bodyTerms: ["تراس", "سبز", "قیمت"],
  pageType: "article",
});
const pages = [
  page(hub, keyword),
  page(other, related),
  { ...page(alias, keyword), canonicalUrl: hub },
];
function setup() {
  mocks.getConnection.mockResolvedValue({ siteUrl });
  mocks.getPerformance.mockImplementation(
    async (input: GscPerformanceInput) => {
      const filter = input.filters?.[0];
      const response = (...rows: ReturnType<typeof stat>[]) => ({
        siteUrl,
        rows,
      });
      if (filter?.operator === "equals")
        return response(
          stat([keyword, hub], 30, 100, 2),
          stat([keyword, alias], 10, 100, 4),
        );
      if (input.dimensions?.length === 2)
        return response(
          stat([keyword, hub], 30, 100, 2),
          stat([related, hub], 3, 90, 9),
          stat([related, other], 7, 210, 6),
          stat(["تراس‌های سبز", other], 1, 5, 8),
          stat(["سبز", other], 300, 1000, 1),
          stat([keyword, "https://outside.test/"], 800, 1000, 1),
        );
      if (input.startDate) {
        const periods = closedMonths(
          new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10),
        );
        return input.startDate === periods.previous.startDate
          ? response(stat([hub], 60, 600, 4))
          : response(stat([hub], 20, 540, 8), stat([other], 12, 300, 9));
      }
      return response(
        stat([hub], 45, 5000, 8),
        stat([other], 100, 1000, 6),
        stat(["https://example.org/a"], 40, 400, 7),
        stat(["https://example.org/b"], 30, 300, 9),
      );
    },
  );
}
it("groups the exact and related queries once, canonicalizes pages and flags competing intent", async () => {
  setup();
  const report = await loadPillarReport(
    await projectSearch("own", domain),
    domain,
    keyword,
  );
  expect(report.info.termCount).toBe(3);
  expect(report.info.pageCount).toBe(3);
  const analysis = pillarInsights(report, pages);
  const score = analysis.byPage(hub);
  expect(score.topic).toMatchObject({ clicks: 43, impressions: 290 });
  expect(score.topic?.position).toBeCloseTo((200 + 400 + 810) / 290);
  expect(score.total?.clicks).toBe(45);
  expect(score.benchmark).toMatchObject({ peers: 3, ctr: 0.1, low: true });
  expect(score.action).toMatchObject({
    lowCtr: true,
    declining: true,
    focus: { term: related },
  });
  expect(score.change?.positionGain).toBe(-4);
  expect(score.change?.clicksPerDay).toBeLessThan(0);
  expect(analysis.byPage(other).change).toBeNull();
  expect(analysis.byPage(alias)).toEqual(score);
  expect(analysis.conflicts.map((c) => c.term)).toEqual([related]);
  expect(analysis.byPage(other).review).toBe(true);
  expect(
    pillarInsights(report, [pages[0], { ...pages[1], pageType: "product" }])
      .conflicts,
  ).toEqual([]);
  expect(
    mocks.getPerformance.mock.calls.every(
      ([x]) =>
        x.projectId === "own" && x.dataState === "final" && x.type === "web",
    ),
  ).toBe(true);
  expect(
    mocks.getPerformance.mock.calls.filter(([x]) => x.startDate),
  ).toHaveLength(2);
});
it("checks actual body text of landing pages discovered solely through related queries", async () => {
  setup();
  mocks.discoverSiteUrls.mockResolvedValue({ urls: [hub] });
  mocks.readPages.mockImplementation(async ([url], n, options) => {
    const title = url === other ? "راهنمای هزینه" : keyword;
    options.inspectHtml(
      '<link rel="canonical" href="' +
        (url === alias ? hub : url) +
        '"><main><h1>' +
        title +
        "</h1><p>" +
        "این متن تراس سبز با اطلاعات مفید برای خواننده است ".repeat(9) +
        "</p></main>",
    );
    return { pages: [{ url, title }] };
  });
  const result = await findPillars("own", domain, keyword);
  expect(result.choices[0].metric?.clicks).toBe(40);
  expect(result.choices[0].insight.topic?.clicks).toBe(43);
  expect(result.choices[0].members[0]).toMatchObject({
    page: { url: other },
    insight: { topic: { clicks: 8 }, review: true },
  });
  expect(result.search.conflicts).toHaveLength(1);
});
it("never loads another property and discards results if a project changed properties during retrieval", async () => {
  mocks.getConnection.mockResolvedValue({ siteUrl: "sc-domain:unrelated.org" });
  const first = await loadPillarReport(
    await projectSearch("own", domain),
    domain,
    keyword,
  );
  expect(first.status).toBe("mismatch");
  expect(mocks.getPerformance).not.toHaveBeenCalled();
  mocks.getConnection.mockResolvedValue({ siteUrl });
  mocks.getPerformance.mockResolvedValue({
    siteUrl: "sc-domain:unrelated.org",
    rows: [stat([keyword, hub], 1, 2, 1)],
  });
  const changed = await loadPillarReport(
    await projectSearch("own", domain),
    domain,
    keyword,
  );
  expect(changed.all).toEqual([]);
  expect(changed.status).toBe("unavailable");
});
it("preserves available query evidence without guessing missing monthly or property data", async () => {
  setup();
  mocks.getPerformance.mockImplementation(
    async (input: GscPerformanceInput) => {
      if (
        input.dimensions?.length !== 2 ||
        input.filters?.[0]?.operator === "equals"
      )
        throw new Error("unavailable");
      return { siteUrl, rows: [stat([keyword, hub], 5, 13, 1)] };
    },
  );
  const r = await loadPillarReport(
    await projectSearch("own", domain),
    domain,
    keyword,
  );
  expect(r.info).toMatchObject({
    monthlyAvailable: false,
    exactAvailable: false,
    relatedAvailable: true,
    pagesAvailable: false,
  });
  expect(r.metrics[0].clicks).toBe(5);
  expect(pillarInsights(r, pages).byPage(hub)).toMatchObject({
    change: null,
    benchmark: null,
    total: null,
  });
});
it("uses complete months including February and year boundaries", () => {
  expect(closedMonths("2024-03-20").current).toEqual({
    startDate: "2024-02-01",
    endDate: "2024-02-29",
    days: 29,
  });
  expect(closedMonths("2026-01-02").previous.startDate).toBe("2025-11-01");
  expect(closedMonths("2026-12-31").current.endDate).toBe("2026-12-31");
});
it("escapes punctuation and matches Persian and Arabic variants without partial word matches", () => {
  const pattern = new RegExp(topicPattern("لوله‌کشی (.*)")!, "iu");
  expect(pattern.test("قیمت لوله كشي در تهران")).toBe(true);
  expect(pattern.test("لوله کشیدن")).toBe(false);
  expect(pattern.test("چیز دیگری")).toBe(false);
});
it("prioritizes demonstrated demand between similarly supported topics", () => {
  const options = automaticTopics(
    domain,
    [],
    ["تراس سبز", "باغ سبز"],
    [{ term: "تراس سبز", clicks: 90, impressions: 800 }],
    [],
  );
  expect(options[0]).toBe("تراس سبز");
});
