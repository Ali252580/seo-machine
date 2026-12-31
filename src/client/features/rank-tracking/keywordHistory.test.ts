import { it, expect } from "vitest";
import { buildHistoryRows } from "./keywordHistory";
it("separates same-day runs, distinguishes absent ranks and compares within device", () => {
  const data = buildHistoryRows([
    {
      runId: "a",
      checkedAt: "2026-12-30T09:00Z",
      position: 3,
      device: "mobile",
    },
    {
      runId: "b",
      checkedAt: "2026-12-30T09:10Z",
      position: 2,
      device: "desktop",
    },
    {
      runId: "c",
      checkedAt: "2026-12-30T09:15Z",
      position: null,
      device: "mobile",
    },
    {
      runId: "d",
      checkedAt: "2026-12-30T09:45Z",
      position: 9,
      device: "mobile",
    },
  ]);
  expect(data.map((x) => x.runId)).toEqual(["d", "c", "b", "a"]);
  expect(data.map((x) => x.previousPosition)).toEqual([null, 3, null, null]);
});
