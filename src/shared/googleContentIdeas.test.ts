import { it, expect } from "vitest";
import {
  googleContentIdeas,
  pillarSeed,
  writingQuestions,
} from "./googleContentIdeas";
const pillar = { url: "https://alpha.test/main", title: "لوله کشی | نام سایت" };
const price = { url: "https://alpha.test/cost", title: "تعرفه لوله‌کشی" };
const seed = pillarSeed(pillar);
const data = {
  seed,
  domain: "alpha.test",
  target: pillar.url,
  pages: [pillar, price],
  phrases: [
    "لوله کشی",
    "لوله كشي چیست",
    "لوله‌کشی یعنی چی",
    "قیمت لوله کشی",
    "هزینه لوله کشی",
    "آموزش لوله کشی",
    "قیمت لوله کشی هتل دیگر",
    "روف گاردن چیست",
  ],
};
it("keeps relevant questions and routes overlaps away from new articles", () => {
  const ideas = googleContentIdeas(data);
  expect(seed).toBe("لوله کشی");
  expect(ideas).toHaveLength(4);
  expect(ideas).toContainEqual(
    expect.objectContaining({
      phrase: "قیمت لوله کشی",
      action: "related",
      page: objectContaining({ url: price.url }),
    }),
  );
  expect(writingQuestions(ideas)).toEqual(["لوله كشي چیست", "آموزش لوله کشی"]);
  expect(ideas.find((i) => i.phrase.includes("هتل"))?.action).toBe("review");
});
it("uses the current site only and ignores mentions already present in an existing article", () => {
  const mixed = {
    ...data,
    pages: [pillar, { ...price, url: "https://other.test/x" }],
    text: "لوله کشی چیست و چرا مهم است",
  };
  const ideas = googleContentIdeas(mixed);
  expect(ideas.every((i) => !i.page)).toBe(true);
  expect(writingQuestions(ideas)).toContain("قیمت لوله کشی");
  expect(ideas.some((i) => i.phrase.includes("چیست"))).toBe(false);
  expect(
    googleContentIdeas({ ...mixed, target: "https://other.test/x" }),
  ).toEqual([]);
});
it("respects same-site search terms, ambiguous matches and canonical URLs", () => {
  const item = {
    ...pillar,
    gsc: { terms: ["قیمت لوله کشی"], start: "a", end: "b" },
  };
  const only = {
    ...data,
    phrases: ["قیمت لوله کشی"],
    pages: [item],
    target: pillar.url + "/",
  };
  expect(googleContentIdeas(only)[0].action).toBe("expand");
  expect(googleContentIdeas({ ...only, pages: [item, price] })[0].action).toBe(
    "review",
  );
  expect(googleContentIdeas({ ...only, phrases: [] })).toEqual([]);
});

function objectContaining(value: object): unknown {
  return expect.objectContaining(value);
}
