import { frequentTopics, matchesSubtopic } from "@/shared/iranKeywordResearch";
import { describe, expect, it, vi } from "vitest";
import {
  inIranGroup,
  iranIntent,
  matchesIranTopic,
  phraseKey,
  ideaSources,
} from "@/shared/iranKeywordResearch";
import {
  savedSearchInput,
  iranSiteStats,
  iranSearchInput,
  mergeIranIdeas,
  readIranSample,
} from "./iran-research";
it("limits the GSC sample by topic and keeps zero clicks for exact matches", () => {
  const filters = savedSearchInput("p", ["روف گاردن", "تراس سبز"]).filters;
  expect(filters?.[1].expression).toBe("(?i)(گاردن|تراس)");
  const stats = iranSiteStats({
    start: "a",
    end: "b",
    rows: [{ keys: ["تراس سبز"], impressions: 4, clicks: 0, position: 3 }],
  });
  expect(stats.get("تراس سبز")?.siteStats.clicks).toBe(0);
  expect(stats.get("تراس")).toBeUndefined();
});
const getPerformance = vi.hoisted(() => vi.fn());
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance },
}));
const sample = {
  start: "2026-01-01",
  end: "2026-01-28",
  rows: [
    { keys: ["قيمت لوله‌كشي"], impressions: 100, clicks: 6, position: 5 },
    { keys: ["قیمت لوله کشی"], impressions: 20, clicks: 2, position: 11 },
    { keys: ["قیمت لوله کشی"], impressions: 20, clicks: 2, position: 11 },
    { keys: ["قیمت لوله"], impressions: 7000, clicks: 10, position: 2 },
    { keys: ["لوله کشی چگونه است"], impressions: 50, clicks: 2, position: 3 },
  ],
};
const idea = {
  keyword: "قیمت لوله کشی",
  searchVolume: 90,
  fromGoogleAds: true,
  trend: [],
  competition: null,
  cpc: null,
  intent: "unknown" as const,
  keywordDifficulty: null,
};
describe("Iran keyword evidence", () => {
  it("uses the connected site only and restricts the server-side query before the row limit", async () => {
    const input = iranSearchInput("p", "لوله کشی");
    expect(input).toMatchObject({
      projectId: "p",
      type: "web",
      dataState: "final",
      dateRange: "last_28_days",
      dimensions: ["query"],
      filters: [
        { dimension: "country", operator: "equals", expression: "irn" },
        {
          dimension: "query",
          operator: "includingRegex",
          expression: "(?i)لوله",
        },
      ],
    });
    const result = {
      siteUrl: "sc-domain:other.ir",
      request: { startDate: sample.start, endDate: sample.end },
      rows: sample.rows,
    };
    getPerformance
      .mockResolvedValueOnce(result)
      .mockResolvedValueOnce({ ...result, siteUrl: "sc-domain:example.ir" })
      .mockRejectedValueOnce(new Error("offline"));
    expect(await readIranSample("p", "example.ir", "لوله کشی")).toBeNull();
    expect(await readIranSample("p", "example.ir", "لوله کشی")).toEqual(sample);
    expect(await readIranSample("p", "example.ir", "لوله کشی")).toBeNull();
  });
  it("keeps measured impressions, weighted position and estimated volume separate", () => {
    const rows = mergeIranIdeas(
      "لوله کشی",
      [
        idea,
        {
          ...idea,
          keyword: "قيمت لوله‌كشي",
          searchVolume: null,
          fromGoogleAds: false,
          fromGoogleSuggest: true,
        },
      ],
      sample,
      150,
    );
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatchObject({
      searchVolume: 90,
      siteStats: { impressions: 120, clicks: 8, position: 6 },
      intent: "commercial",
    });
    expect(rows[2].searchVolume).toBeNull();
    expect(inIranGroup(rows[1], "confirmed")).toBe(true);
    expect(inIranGroup(rows[1], "near")).toBe(true);
    expect(inIranGroup(rows[2], "questions")).toBe(true);
    expect(inIranGroup(rows[2], "near")).toBe(false);
    expect(ideaSources(rows[0])).toBe("عبارت ورودی");
    expect(ideaSources(rows[1])).toBe("سرچ کنسول + پیشنهاد گوگل + گوگل ادز");
    expect(idea).not.toHaveProperty("siteStats");
  });
  it("does not mark input as evidence, drop the seed or invent values on an empty response", () => {
    expect(mergeIranIdeas("روف گاردن", [], null, 10)).toMatchObject([
      {
        keyword: "روف گاردن",
        searchVolume: null,
        fromGoogleSuggest: false,
        fromGoogleAds: false,
      },
    ]);
    expect(
      mergeIranIdeas("لوله کشی", [idea], sample, 1).map((r) => r.keyword),
    ).toEqual(["لوله کشی"]);
  });
  it("handles letters, digits and whole phrases without substring noise", () => {
    expect(phraseKey("  كِشي‌ ۲٣ ")).toBe("کشی 23");
    expect(matchesIranTopic("روف گاردن", "اجرای روف‌گاردن")).toBe(true);
    expect(matchesIranTopic("روف گاردن", "قیمت روفگاردن")).toBe(true);
    expect(matchesIranTopic("روف گاردن", "اجرای روف گاردنر")).toBe(false);
    expect(matchesIranTopic("کار", "نمونه کارگاه")).toBe(false);
    expect(matchesIranTopic("seo", "سئو و SEO")).toBe(true);
    expect(iranIntent("خرید ابزار")).toBe("transactional");
    expect(iranIntent("روف گاردن")).toBe("unknown");
  });
});
it("extracts recurring modifiers from this search and excludes only a complete word", () => {
  const rows = [
    "روف گاردن",
    "هتل روف گاردن هتل",
    "قیمت روف گاردن هتل",
    "هتلداری روف گاردن",
  ].map((keyword) => ({ ...idea, keyword }));
  expect(frequentTopics("روف گاردن", rows)).toEqual([["هتل", 2]]);
  expect(rows.filter((row) => matchesSubtopic(row.keyword, "-هتل"))).toEqual([
    rows[0],
    rows[3],
  ]);
  expect(rows.filter((row) => matchesSubtopic(row.keyword, "هتل"))).toEqual([
    rows[1],
    rows[2],
  ]);
});
