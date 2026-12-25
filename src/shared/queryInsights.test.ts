import { it, expect } from "vitest";
import { queryAdvice, queryPatterns, summarizeQueries } from "./queryInsights";
const row = {
  query: "هزینه ساخت روف گاردن روی پشت بام چقدر است",
  page: "https://site.ir/a",
  clicks: 2,
  impressions: 100,
  position: 10,
};
it("uses the supplied 8+ term boundary and keeps ZWNJ within one word", () => {
  const long = new RegExp(queryPatterns.long!);
  expect(long.test("هزینه ساخت روف گاردن در تهران چقدر")).toBe(false);
  expect(long.test("هزینه ساخت روف گاردن   در تهران چقدر است")).toBe(true);
  expect(long.test("طراحی روف گاردن روی پشت‌بام چند می‌شود")).toBe(false);
  expect(long.test(row.query)).toBe(true);
});
it("distinguishes questions and intent from coincidental substrings", () => {
  const matches = (segment: "purchase" | "question", text: string) =>
    new RegExp(queryPatterns[segment]!.slice(4), "iu").test(text);
  expect(matches("question", row.query)).toBe(true);
  expect(matches("question", "باغچه کوچک")).toBe(false);
  expect(matches("question", "بام سبز؟")).toBe(true);
  expect(matches("purchase", "قیمت‌گذاری روف گاردن")).toBe(true);
  expect(matches("purchase", "buying time")).toBe(false);
  expect(queryAdvice(row)).toContain("پاسخ کوتاه");
});
it("counts queries separately from distinct matching pages and weights CTR by impressions", () => {
  const extra = {
    ...row,
    page: "https://site.ir/b",
    impressions: 300,
    clicks: 0,
    position: 20,
  };
  const rows = [row, extra, extra, { ...row, query: "empty", impressions: 0 }];
  expect(summarizeQueries(rows, "low", 30, 2)).toEqual({
    rows: [extra, row],
    queries: 1,
    impressions: 400,
    clicks: 2,
    ctr: 0.5,
  });
  expect(summarizeQueries(rows, "low", 30, 1).rows).toEqual([extra]);
  expect(summarizeQueries(rows, "low", 301, 2).rows).toEqual([]);
  expect(summarizeQueries(rows, "zero", 1, 2).rows).toEqual([extra]);
  expect(
    summarizeQueries(
      [...rows, { ...row, query: "deep", position: 20.1 }],
      "near",
      1,
      2,
    ).rows,
  ).toEqual([extra]);
  expect(summarizeQueries([], "all", 1, 2).ctr).toBe(0);
});
