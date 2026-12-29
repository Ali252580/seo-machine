import { it, expect } from "vitest";
import { quickWins, actionFor } from "./quickWins";
const pair = {
  query: "بام سبز",
  page: "https://example.ir/a",
  clicks: 1,
  impressions: 10,
  position: 4,
};
it("uses the unrounded inclusive 4–15 band and minimum impressions", () => {
  const rows = [3.99, 4, 10, 10.01, 15, 15.01].map((position) => ({
    ...pair,
    position,
    query: String(position),
  }));
  expect(quickWins(rows, 10).rows.map((r) => r.position)).toEqual([
    4, 10, 10.01, 15,
  ]);
  expect(quickWins(rows, 11).rows).toEqual([]);
});
it("keeps each query-page pair once and orders by impressions minus clicks", () => {
  const b = {
      ...pair,
      page: "https://example.ir/b",
      impressions: 11,
      clicks: 4,
    },
    c = { ...pair, query: "other", clicks: 0 };
  expect(quickWins([pair, b, c, pair], 1)).toEqual({
    count: 3,
    rows: [c, pair, b],
  });
});
it("rejects malformed rows and omits fully clicked pairs", () => {
  expect(
    quickWins(
      [
        { ...pair, position: NaN },
        { ...pair, page: "javascript:test" },
        { ...pair, clicks: -1 },
        { ...pair, clicks: 10 },
      ],
      1,
    ).rows,
  ).toEqual([]);
});
it("selects different actions by position and actual CTR", () => {
  expect(
    new Set(
      [pair, { ...pair, impressions: 50 }, { ...pair, position: 10.1 }].map(
        (r) => actionFor(r).label,
      ),
    ).size,
  ).toBe(3);
});
