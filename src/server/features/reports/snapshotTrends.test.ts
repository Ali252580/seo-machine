import { it, expect, vi } from "vitest";
import { snapshotRange, series, readTrends } from "./snapshotTrends";
import { trendView } from "./trendView";
import { buildSearchSnapshot } from "./searchSnapshot";
const { getPerformance } = vi.hoisted(() => ({
  getPerformance:
    vi.fn<
      (req: { dimensions: string[]; startDate: string }) => Promise<unknown>
    >(),
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: {
    getConnection: async () => ({ siteUrl: "https://site.test/" }),
    getPerformance,
  },
}));
const now = new Date("2026-12-23Z");
const title = "عملکرد جست‌وجوی گوگل · ۱۴۰۵/۹/۸ تا ۱۴۰۵/۹/۱۴";
const previous = "دورهٔ مقایسه از ۱۴۰۵/۹/۱ تا ۱۴۰۵/۹/۷";
const range = snapshotRange(title, previous, now)!;
const row = { clicks: 10, impressions: 25, position: 5, ctr: 0.4 };
it("uses the dates saved in a historical report, rejecting wrong comparisons", () => {
  expect(range.current).toEqual({
    startDate: "2026-11-29",
    endDate: "2026-12-05",
  });
  expect(range.previous.startDate).toBe("2026-11-22");
  expect(snapshotRange(title, "", now)).toBeNull();
  expect(snapshotRange(title, previous, new Date("2029-01-01Z"))).toBeNull();
});
it("keeps gaps in both periods and treats zero clicks as observed", () => {
  const points = series(range, [{ ...row, clicks: 0, keys: ["2026-12-01"] }]);
  expect(points[2].current.row?.clicks).toBe(0);
  expect(points[1].current.row).toBeUndefined();
  expect(points[2].previous.row).toBeUndefined();
});
it("compares separate query and page samples with identical scope", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  try {
    const doc = buildSearchSnapshot({
      site: "https://site.test/",
      country: "irn",
      periods: range,
      current: [row],
      previous: [row],
      queryPages: [],
    })!;
    getPerformance.mockImplementation(async ({ dimensions, startDate }) => ({
      siteUrl: "https://site.test/",
      rows: [
        {
          ...row,
          keys: [dimensions[0] === "date" ? startDate : "<button>"],
          clicks: startDate === range.current.startDate ? 8 : 4,
        },
      ],
    }));
    const data = await readTrends("project", doc.html);
    expect(getPerformance).toHaveBeenCalledTimes(5);
    for (const [req] of getPerformance.mock.calls)
      expect(req).toMatchObject({
        projectId: "project",
        filters: [
          { dimension: "country", operator: "equals", expression: "irn" },
        ],
      });
    const result = trendView(data);
    expect(result).toContain("&lt;button&gt;");
    expect(result).toContain("+۴");
    expect(result.match(/<figure>/g)).toHaveLength(3);
    expect(
      await readTrends("other", doc.html.replace("site.test", "else.test")),
    ).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
