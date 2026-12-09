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
