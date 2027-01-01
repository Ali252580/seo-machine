import { it, expect } from "vitest";
import { draftLabel, matchesDraft } from "./draftLabel";
const about = { url: "https://example.com/about-us/", type: "AboutPage" };
it.each([
  "درباره ما",
  "دربارهٔ ما",
  "about us",
  "/about-us/",
  "AboutPage",
  about.url,
])("finds the about page by %s", (q) => {
  expect(matchesDraft(about, q)).toBe(true);
});
it("distinguishes other pages and normalizes Persian keyboard variants", () => {
  const page = { url: "https://example.com/کف-سازی/", type: "WebPage" };
  expect(draftLabel(page)).toBe("کف سازی");
  expect(matchesDraft(page, "كف‌سازي")).toBe(true);
  expect(matchesDraft(page, "درباره")).toBe(false);
});
