import { expect, it } from "vitest";
import { matchesFilter } from "./text-filter";

it("matches Persian and Arabic keyboards, diacritics and half-spaces", () => {
  expect(matchesFilter("كلمات ذخيره شده", "کلمات ذخیره‌شده")).toBe(true);
  expect(matchesFilter("بک لینک", "بک‌لینک‌ها")).toBe(true);
  expect(matchesFilter("گزارش", "گُزارش")).toBe(true);
});

it("finds terms across fields in either order and requires every term", () => {
  expect(matchesFilter("SAM سایت", "ممیزی سایت", "Sam")).toBe(true);
  expect(matchesFilter("برند سایت", "ممیزی سایت", "Sam")).toBe(false);
  expect(matchesFilter("  ", "پژوهش")).toBe(true);
});
