import { it, expect } from "vitest";
import { suggestArchitecture } from "./keywordArchitecture";
import { planBrief, planLinkTargets, type KeywordPlan } from "./keywordPlan";
import type { SavedKeywordRow } from "@/types/keywords";
const market = { locationCode: 2364, languageCode: "fa" };
function row(keyword: string): SavedKeywordRow {
  return {
    ...market,
    projectId: "mine",
    id: "id-" + keyword,
    keyword,
    createdAt: "",
    searchVolume: null,
    keywordDifficulty: null,
    competition: null,
    cpc: null,
    intent: null,
    monthlySearches: [],
    fetchedAt: null,
    tags: [],
  };
}
const base = {
  projectId: "mine",
  rows: [
    "قیمت تراس سبز",
    "هزینه تراس سبز",
    "تراس سبز کوچک",
    "تراس سبز",
    "طراحی تراس سبز",
    "روف گاردن",
    "عکس روف گاردن",
    "لوله کشی",
  ].map(row),
  plans: [],
  domain: "site.test",
  inventory: [],
  clusters: [],
};
it("suggests multiple real branches and keeps complementary words together", () => {
  const { proposals, unassigned } = suggestArchitecture(base);
  expect(proposals.map((b) => b.pillar.keyword)).toEqual([
    "تراس سبز",
    "روف گاردن",
  ]);
  expect(proposals[0].pages).toHaveLength(4);
  expect(proposals[0].pages.some((p) => p.secondary.length === 1)).toBe(true);
  expect(unassigned.map((r) => r.keyword)).toEqual(["لوله کشی"]);
});
it("never groups terms by project leakage, another locale, a generic modifier or partial token", () => {
  const rows = [
    row("تراس سبز"),
    { ...row("قیمت تراس سبز"), projectId: "other" },
    { ...row("هزینه تراس سبز"), locationCode: 2840 },
    { ...row("عکس تراس سبز"), languageCode: "en" },
    row("تراس سبزی"),
    row("طراحی"),
    row("طراحی آشپزخانه"),
  ];
  const result = suggestArchitecture({ ...base, rows });
  expect(result.proposals).toHaveLength(0);
  expect(result.unassigned).toHaveLength(6);
});
it("recognizes planned phrases, inferred URL collisions and already mapped pages", () => {
  const page = {
    url: "https://site.test/a",
    title: "تراس سبز",
    gsc: { start: "a", end: "b", terms: ["طراحی تراس سبز"] },
  };
  const plans: KeywordPlan[] = [
    {
      ...market,
      id: "plan",
      goal: "growth",
      createdAt: "",
      pages: [
        { keyword: "روف گاردن", format: "guide", secondary: ["عکس روف گاردن"] },
      ],
    },
  ];
  const result = suggestArchitecture({
    ...base,
    plans,
    inventory: [page, { ...page, url: "https://not-site.test/a" }],
    clusters: [{ pillar: page, pages: [] }],
  });
  expect(result.planned).toBe(2);
  expect(result.proposals).toHaveLength(1);
  const pages = result.proposals[0].pages;
  expect(pages[0].matches).toHaveLength(1);
  expect(pages.filter((p) => p.collision && p.alreadyMapped)).toHaveLength(2);
  expect(
    planLinkTargets(pages.map((p) => p.matches)).filter(Boolean),
  ).toHaveLength(0);
});
it("warns about collisions with a prior plan only within its own market", () => {
  const inventory = [
    {
      title: "تراس سبز",
      url: "https://site.test/a",
      gsc: { start: "a", end: "b", terms: ["بالکن سرسبز"] },
    },
  ];
  const prior: KeywordPlan = {
    ...market,
    id: "prior",
    goal: "growth",
    createdAt: "",
    pages: [{ keyword: "بالکن سرسبز", format: "guide", secondary: [] }],
  };
  const verdict = (plan: KeywordPlan) =>
    suggestArchitecture({ ...base, inventory, plans: [plan] }).proposals[0]
      .pages[0].collision;
  expect(verdict(prior)).toBe(true);
  expect(verdict({ ...prior, locationCode: 2840 })).toBe(false);
});
it("does not truncate URLs in a brief or assign ambiguous destinations", () => {
  const a = { title: "A", url: "https://site.test/a" };
  const b = { title: "B", url: "https://site.test/b" };
  expect(planLinkTargets([[a], [b, { ...a, url: a.url + "/" }]])).toEqual([
    undefined,
    undefined,
  ]);
  expect(planLinkTargets([[a], [b]])).toEqual([a, b]);
  const page = { keyword: "موضوع", format: "guide" as const, secondary: [] };
  const text = planBrief(page, { goal: "sales", pages: [page] }, a.url, [
    b.url,
    b.url + "x".repeat(155),
  ]);
  expect(text).toContain(b.url);
  expect(text).not.toContain("xx");
  expect(text.length).toBeLessThanOrEqual(400);
});
it("bounds a branch to the planner limit and leaves overflow for explicit review", () => {
  const rows = [
    row("تراس سبز"),
    ...Array.from({ length: 60 }, (_, i) => row("تراس سبز مدل " + i)),
  ];
  const result = suggestArchitecture({ ...base, rows });
  expect(result.proposals[0].terms).toHaveLength(50);
  expect(result.unassigned).toHaveLength(11);
});
