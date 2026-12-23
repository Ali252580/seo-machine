import { it, expect } from "vitest";
import { snapshotView } from "./snapshotView";
import { buildSearchSnapshot, snapshotPeriods } from "./searchSnapshot";
const input = {
  site: "https://example.org/",
  periods: snapshotPeriods(7, new Date("2026-12-08T10:00:00Z")),
  current: [
    { clicks: 803, impressions: 13976, position: 6.5, ctr: 803 / 13976 },
  ],
  previous: [
    { clicks: 703, impressions: 14070, position: 7, ctr: 703 / 14070 },
  ],
  queryPages: [
    {
      keys: ["عبارت", "https://example.org/"],
      clicks: 3,
      impressions: 195,
      position: 9,
      ctr: 3 / 195,
    },
  ],
};
it("renders existing snapshots with labeled comparisons and preserves evidence", () => {
  const s = snapshotView(
    buildSearchSnapshot({ ...input, rankNotes: ["<script>test</script>"] })!
      .html,
  );
  expect(s.match(/<article>/g)).toHaveLength(4);
  for (const label of [
    "۱۰۰ بیشتر",
    "۹۴ کمتر",
    "۰٫۷ واحد درصد بیشتر",
    "۰٫۵ رتبه بهتر",
    "۱۹۵",
    "&lt;script&gt;test",
    "قدم بعدی پیشنهادی",
    "https://example.org/",
  ])
    expect(s).toContain(label);
  expect(s).not.toContain("<script>");
});
it("does not mistake missing comparisons for zero or restyle other documents", () => {
  const report = buildSearchSnapshot({ ...input, previous: [] })!;
  expect(snapshotView(report.html)).toContain("بدون مقایسه");
  expect(snapshotView("<p>other</p>")).toBe("<p>other</p>");
});
