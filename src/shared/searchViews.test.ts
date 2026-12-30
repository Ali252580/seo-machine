import { it, expect } from "vitest";
import { positionTrend, defaultFilters, scopeMeta } from "./searchViews";
import { quickWins, actionFor } from "./quickWins";
const row = {
  query: "تاسیسات",
  page: "https://example.ir/a",
  clicks: 0,
  impressions: 4,
  position: 13.7,
};
it("PE01 consistent filters, dates, property and rank direction", () => {
  expect(defaultFilters("irn")).toEqual({
    dateRange: "last_28_days",
    country: "irn",
  });
  expect(defaultFilters("ALL")).not.toHaveProperty("country");
  expect(positionTrend(5.1, 13.6)).toEqual({ delta: 8.5, direction: "down" });
  expect(positionTrend(0, 13.6)).toBeNull();
  expect(
    scopeMeta(
      "example.ir",
      defaultFilters("irn"),
      { startDate: "2026-01-01", endDate: "2026-01-28" },
      2,
      1000,
    ),
  ).toMatchObject({
    country: "irn",
    dataState: "final",
    type: "web",
    truncated: false,
  });
});
it("PE06 low sample can be watched without prescribing an edit", () => {
  expect(quickWins([row], 10).rows).toHaveLength(0);
  expect(quickWins([row], 1, "small").rows).toHaveLength(1);
  expect(actionFor(row).label).toMatch(/پایش/);
  expect(
    quickWins([{ ...row, position: 2, impressions: 32 }], 10, "protect").rows,
  ).toHaveLength(1);
});
