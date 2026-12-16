import { expect, it } from "vitest";
import { planArticle } from "./planArticle";

const source = (host: string) => ({
  url: "https://" + host,
  structure: { headings: ["زهکشی بام سبز", "زهکشی"], formats: ["جدول"] },
});

it("counts a domain once and excludes the keyword itself", () => {
  const sources = [source("a.example.org"), source("b.example.org")];
  expect(planArticle("بام سبز", "guide", sources, []).formats).toEqual([]);
  const plan = planArticle(
    "بام سبز",
    "guide",
    [...sources, source("example.net")],
    [],
  );
  expect(plan.formats).toEqual(["جدول"]);
  expect(plan.topics).toEqual(["زهکشی"]);
});

it("separates proven demand, potential questions and sparse data per project", () => {
  const rows = [
    { keys: ["آبیاری بام سبز"], clicks: 16, impressions: 40 },
    { keys: ["زهکشی بام سبز"], clicks: 0, impressions: 12 },
    { keys: ["زهکشی بام سبز"], clicks: 1, impressions: 11 },
    { keys: ["موضوع نامرتبط"], clicks: 200, impressions: 5000 },
  ];
  const plan = planArticle("بام سبز", "guide", [], rows);
  expect(plan.interest).toBe("آبیاری بام سبز");
  expect(plan.opportunity).toBe("زهکشی بام سبز");
  const other = planArticle("بام سبز", "service", [], [rows[1]]);
  expect(other.interest).toBeUndefined();
  expect(other.opportunity).toBeUndefined();
  expect(other.action).not.toBe(plan.action);
});
it("merges reordered queries, rejects weak matches and checks independent headings", () => {
  const sources = [source("first.org"), source("second.net")];
  const rows = [
    { keys: ["آبیاری بام سبز"], clicks: 0, impressions: 12 },
    { keys: ["بام سبز آبياري"], clicks: 0, impressions: 13 },
    { keys: ["چای سبز"], clicks: 0, impressions: 9000 },
    { keys: ["بام سبز"], clicks: 0, impressions: 8000 },
  ];
  const plan = planArticle("بام سبز", "guide", sources, rows);
  expect(plan.gap).toBe("آبیاری بام سبز");
  expect(plan.summary.join(" ")).toContain("25 نمایش");
  expect(
    planArticle("بام سبز", "guide", sources.slice(0, 1), rows).gap,
  ).toBeUndefined();
  expect(
    planArticle("بام سبز", "guide", sources, [
      { keys: ["زهکشی بام سبز"], clicks: 0, impressions: 25 },
    ]).gap,
  ).toBeUndefined();
});

it("keeps the reason and the method separate, even when both use the same terms", () => {
  const plan = planArticle(
    "بام سبز",
    "guide",
    [],
    [
      { keys: ["چرا آبیاری بام سبز"], clicks: 3, impressions: 40 },
      { keys: ["چگونه آبیاری بام سبز"], clicks: 0, impressions: 30 },
    ],
  );
  expect(plan.interest).toContain("چرا");
  expect(plan.opportunity).toContain("چگونه");
});
