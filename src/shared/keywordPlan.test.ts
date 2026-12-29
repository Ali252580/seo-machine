import { describe, it, expect } from "vitest";
import {
  groupKeywords,
  formatFor,
  suggestPillar,
  researchShortlist,
} from "./keywordStrategy";
import {
  keywordPlanInput,
  planAssignments,
  planBrief,
  assemblePlan,
  matchPlanPages,
} from "./keywordPlan";
import type { KeywordResearchRow } from "@/types/keywords";
const seed = "روف گاردن";
const terms = [
  seed,
  seed + " چیست؟",
  "هزینه " + seed,
  "قیمت " + seed,
  "تصاویر " + seed,
  "عکس " + seed,
  "معایب " + seed,
  "لوله کشی تهران",
  "اجرای " + seed,
].map((keyword, i) => ({
  keyword,
  id: "k" + i,
  projectId: "mine",
  languageCode: "fa",
  locationCode: 2364,
}));
const sets = groupKeywords(terms, terms[0]);
const input = keywordPlanInput.parse({
  projectId: "mine",
  goal: "sales",
  groups: planAssignments(terms, "k0", sets, {}),
});
const plan = assemblePlan(input, terms, "k0")!;
const row = (keyword: string): KeywordResearchRow => ({
  keyword,
  searchVolume: null,
  trend: [],
  keywordDifficulty: null,
  competition: null,
  cpc: null,
  intent: "unknown",
  fromGoogleSuggest: true,
});
describe("keyword planning", () => {
  it("prefers broad parents, groups Persian variants and leaves unrelated topics for review", () => {
    expect(suggestPillar([...terms.slice(1), terms[0]])?.id).toBe("k0");
    expect(sets).toMatchObject({
      k0: "k0",
      k1: "k0",
      k2: "k2",
      k3: "k2",
      k4: "k4",
      k5: "k4",
      k6: "k6",
      k7: "",
      k8: "k8",
    });
    expect(plan.pages.map((p) => p.format)).toEqual([
      "guide",
      "comparison",
      "gallery",
      "article",
      "service",
    ]);
    expect(plan.pages[1].secondary).toEqual(["قیمت روف گاردن"]);
    expect(JSON.stringify(plan)).not.toContain("لوله کشی");
    expect(formatFor("خرید گلدان")).toBe("product");
  });
  it("allows an explicit regrouping, format override, and separate pages with the same service noun", () => {
    const groups = planAssignments(
      terms,
      "k0",
      { ...sets, k6: "k0" },
      { k0: "service" },
    );
    expect(groups[0]).toEqual({
      head: "k0",
      terms: ["k1", "k6"],
      format: "service",
    });
    expect(groupKeywords(terms, terms[2]).k6).toBe("k6");
  });
  it("rejects foreign, missing, duplicate and cross-market keyword IDs", () => {
    for (const patch of [
      { projectId: "other" },
      { languageCode: "en" },
      { locationCode: 2840 },
      { keyword: seed },
    ]) {
      expect(
        assemblePlan(
          input,
          [terms[0], { ...terms[1], ...patch }, ...terms.slice(2)],
          "k0",
        ),
      ).toBeNull();
    }
    expect(assemblePlan(input, terms.slice(1), "k0")).toBeNull();
    expect(
      keywordPlanInput.safeParse({
        ...input,
        groups: [input.groups[0], input.groups[0]],
      }).success,
    ).toBe(false);
    expect(keywordPlanInput.safeParse({ ...input, groups: [] }).success).toBe(
      false,
    );
  });
  it("selects different measured opportunities for sales and growth and never invents volume", () => {
    const list = [
      row(seed),
      row("قیمت " + seed),
      row("هزینه " + seed),
      row("هزینه تعمیر پمپ"),
      {
        ...row("معایب " + seed),
        siteStats: {
          start: "a",
          end: "b",
          impressions: 198,
          clicks: 4,
          position: 7.8,
        },
      },
    ];
    expect(researchShortlist(list, seed, "sales")[0].row.keyword).toContain(
      "قیمت",
    );
    const picks = researchShortlist(list, seed, "growth");
    expect(picks).toHaveLength(2);
    expect(picks[0].row.siteStats?.position).toBe(7.8);
    expect(picks.every((item) => item.row.searchVolume === null)).toBe(true);
  });
  it("matches only the current domain and editorial pages, keeping ambiguous matches visible", () => {
    const [pillar, pricing] = matchPlanPages(
      plan.pages,
      [
        { title: "روف‌گاردن چیست؟ | برند", url: "https://site.ir/roof" },
        {
          title: "خدمات",
          url: "https://site.ir/service",
          gsc: { terms: ["قيمت روف گاردن"], start: "a", end: "b" },
        },
        { title: seed, url: "https://site.ir/second" },
        { title: seed, url: "https://other.ir/" },
        { title: seed, url: "https://site.ir/wp-admin/" },
        { title: "اجرای روف گاردن", url: "https://site.ir/do" },
      ],
      "site.ir",
    );
    expect(pillar.map((x) => x.url)).toEqual([
      "https://site.ir/roof",
      "https://site.ir/second",
    ]);
    expect(pricing.map((x) => x.url)).toEqual(["https://site.ir/service"]);
    expect(matchPlanPages(plan.pages, [], "")[0]).toHaveLength(0);
  });
  it("hands the editor the parent, secondary queries and link without fabricating a URL", () => {
    const entry = plan.pages[1];
    const text = planBrief(entry, plan, "https://site.ir/roof");
    expect(text).toContain("قیمت روف گاردن");
    expect(text).toContain("https://site.ir/roof");
    expect(planBrief(entry, plan)).not.toContain("https:");
    expect(
      planBrief(
        { ...entry, secondary: Array<string>(40).fill("a".repeat(90)) },
        plan,
      ),
    ).toHaveLength(400);
    expect(planBrief(plan.pages[0], plan)).toContain("معایب");
  });
});
