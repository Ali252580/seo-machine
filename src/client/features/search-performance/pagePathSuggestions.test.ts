import { expect, it } from "vitest";
import { pagePathSuggestions } from "./pagePathSuggestions";

it("suggests only observed URL groups and matches complete path segments", () => {
  const rows = [
    "https://example.com/",
    "https://example.com/standalone/",
    "https://example.com/guide.v2/start",
    "https://example.com/guide.v2/finish",
    "https://example.com/plumbing-services/repair",
    "invalid URL",
  ].map((key) => ({ key }));

  const suggestions = pagePathSuggestions(rows);
  expect(suggestions.map(({ label }) => label)).toEqual([
    "/guide.v2/",
    "/plumbing-services/",
  ]);
  const regex = new RegExp(suggestions[0].expression);
  expect(regex.test("https://example.com/guide.v2?source=search")).toBe(true);
  expect(regex.test("https://example.com/guideXv2/start")).toBe(false);
  expect(regex.test("https://example.com/other?next=/guide.v2/")).toBe(false);
  expect(pagePathSuggestions(rows.slice(0, 2))).toEqual([]);
});

it("keeps language prefixes out of suggestions and preserves the scope of localized groups", () => {
  const rows = [
    "https://example.com/en/about/",
    "https://example.com/en/contact/",
    "https://example.com/en/product/roof/",
    "https://example.com/fa-IR/product/garden/",
    "https://example.com/product/terrace/",
  ].map((key) => ({ key }));

  const suggestions = pagePathSuggestions(rows);
  expect(suggestions.map(({ label }) => label)).toEqual([
    "/en/product/",
    "/fa-IR/product/",
    "/product/",
  ]);
  const englishProducts = new RegExp(suggestions[0].expression);
  expect(englishProducts.test(rows[2].key)).toBe(true);
  expect(englishProducts.test(rows[3].key)).toBe(false);
  expect(englishProducts.test(rows[4].key)).toBe(false);
  expect(pagePathSuggestions(rows.slice(0, 2))).toEqual([]);
});

it("does not infer groups from utility directories, pagination or feed URLs", () => {
  const rows = [
    "https://example.com/wp-json/wp/v2",
    "https://example.com/en/search/roof",
    "https://example.com/page/2/",
    "https://example.com/roof/page/2/",
    "https://example.com/garden/feed/",
    "https://example.com/category/roof/",
  ].map((key) => ({ key }));

  expect(pagePathSuggestions(rows).map(({ label }) => label)).toEqual([
    "/category/",
  ]);
});
