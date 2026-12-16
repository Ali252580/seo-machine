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
