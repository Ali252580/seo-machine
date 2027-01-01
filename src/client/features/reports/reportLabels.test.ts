import { it, expect } from "vitest";
import { reportKind, latestFinal } from "./reportLabels";
it("selects only the newest final report regardless of other activity", () => {
  const a = { skill: "seo-final", createdAt: "2026-03-01T10:00:00Z" };
  const b = { ...a, createdAt: "2026-03-01T12:00:00Z" };
  const c = { skill: "search-performance", createdAt: "2026-03-02T15:00:00Z" };
  expect(latestFinal([c, a, b])).toBe(b);
  expect(latestFinal([b, a])).toBe(b);
  expect(latestFinal([c])).toBeUndefined();
  expect(latestFinal([])).toBeUndefined();
  expect(reportKind(null)).toBe("سایر گزارش‌ها");
  expect(reportKind(c.skill)).toContain("جست‌وجو");
});
