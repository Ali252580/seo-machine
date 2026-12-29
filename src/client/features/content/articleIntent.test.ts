import { articleEvidence } from "./articleEvidence.fixture";
import { expect, it } from "vitest";
import { buildArticlePrompt } from "./buildArticlePrompt";

it("sends both observed excerpts for a merge and scopes a distinct draft without contradictory instructions", () => {
  const evidence = articleEvidence();
  const split = buildArticlePrompt(
    "k",
    "t",
    evidence,
    "post",
    "guide",
    "",
    [],
    {
      type: "distinct",
      scope: "Different audience question",
      titles: ["Existing service"],
    },
  );
  expect(split).toContain("Different audience question");
  expect(split).toContain("Existing service");
  expect(split).not.toContain("فقط بهبود همان صفحه را پیشنهاد بده");
  const merged = buildArticlePrompt(
    "k",
    "t",
    {
      ...evidence,
      existingPage: {
        url: "https://site.test/main",
        title: "main",
        text: "PRIMARY " + "p".repeat(2200),
      },
    },
    "page",
    undefined,
    "",
    [],
    {
      type: "merge",
      source: "https://site.test/secondary",
      title: "Secondary",
      text: "SECONDARY " + "s".repeat(2500),
    },
    [1, 2, 3].map((i) => ({
      title: "t".repeat(120),
      url: "https://ref" + i + ".org/guide",
      commercial: i === 2,
      structure: { formats: ["جدول"], headings: ["معیار انتخاب"] },
      excerpt: "EXCERPT" + i + "e".repeat(480),
    })),
  );
  expect(merged).toContain("ref3.org");
  expect(merged).toContain("تجاری · ref2.org");
  expect(merged).toContain("EXCERPT3");
  expect(merged).toContain("جدول | معیار انتخاب");
  expect(merged).toContain("PRIMARY");
  expect(merged).toContain("SECONDARY");
  expect(merged).toContain("پیش‌نویس ادغام");
  expect(merged.length).toBeLessThanOrEqual(8000);
});
it("uses Google suggestions for both drafts and revisions without duplicating other pages", () => {
  for (const update of [false, true]) {
    const evidence = articleEvidence({
      existingPage: update
        ? { url: "https://site.test/a", text: "متن موجود", title: "عنوان اصلی" }
        : null,
      googleIdeas: [
        { phrase: "آموزش لوله کشی", action: "topic" },
        { phrase: "هزینه لوله کشی", action: "related" },
        { phrase: "خرید لوله کشی", action: "review" },
      ],
    });
    const prompt = buildArticlePrompt(
      "لوله کشی",
      "آموزش و راهنما",
      evidence,
      update ? "page" : "post",
    );
    expect(prompt).toContain("آموزش لوله کشی");
    expect(prompt).not.toContain("هزینه لوله کشی");
    expect(prompt).not.toContain("خرید لوله کشی");
    if (update) {
      expect(prompt).toContain("متن موجود");
      expect(prompt).toContain("جاافتاده");
    }
    expect(prompt.length).toBeLessThanOrEqual(8000);
  }
});
