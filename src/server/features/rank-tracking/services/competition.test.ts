import { describe, expect, it } from "vitest";
import { monthPeriods, compareCompetition, queryKey } from "./competition";
import { encodeRankSnapshot, readRankSnapshot } from "./competitionSnapshot";

const config = {
  domain: "mine.test",
  locationCode: 2364,
  locationName: "Tehran,Tehran Province,Iran",
  languageCode: "fa",
  serpDepth: 40,
};
const periods = monthPeriods(new Date("2026-12-18T15:00:00Z"));
function sample(
  date: string,
  own: number | null,
  other: number,
  provider = "serpapi",
  title = "title",
) {
  return {
    trackingKeywordId: "kw",
    device: "mobile" as const,
    keyword: "بام سبز",
    position: own,
    checkedAt: date,
    url: own ? "https://mine.test/" : null,
    serpFeatures: encodeRankSnapshot(config, {
      provider,
      serpFeatures: ["organic"],
      organic: [
        { url: "https://notrival.test/", position: 1 },
        {
          url: "https://blog.rival.test/x",
          position: other,
          title,
          contentHash: date,
        },
        { url: "https://rival.test/y", position: 10 },
        { url: "javascript:alert(1)", position: 1 },
      ],
    }),
  };
}
const prev = sample("2026-11-14 08:00:00", 2, 4);
const now = sample("2026-12-14T08:00:00Z", 5, 2, "serpapi", "updated");
describe("competition", () => {
  it("uses adjacent Solar Hijri months at midnight in Tehran", () => {
    expect(periods.current.toISOString()).toBe("2026-11-21T20:30:00.000Z");
    expect(monthPeriods(new Date("2026-12-18"), 1).end).toEqual(
      periods.current,
    );
    expect(monthPeriods(new Date(+periods.current - 1)).current).toEqual(
      periods.previous,
    );
    expect(queryKey("  كاشت‌گياه ")).toEqual(queryKey("کاشت گیاه"));
  });
  it("takes the latest check in each month, matches subdomains and compares the same page", () => {
    const [row] = compareCompetition(
      config,
      ["rival.test", "mine.test", "absent.test"],
      [now, prev, sample("2026-12-01", 1, 7)],
      periods,
    );
    expect(row).toMatchObject({
      overtook: true,
      ahead: true,
      own: 5,
      priorOwn: 2,
      hit: { position: 2 },
      old: { position: 4 },
    });
    expect(row.signals.join(" ")).toContain("متن قابل‌خواندن");
    expect(row.signals.join(" ")).toContain("عنوان");
    expect(readRankSnapshot(now.serpFeatures, config)?.hits).toHaveLength(3);
  });
  it("never infers changes across devices, markets, providers, legacy or missing data", () => {
    for (const previous of [
      { ...prev, device: "desktop" as const },
      sample(prev.checkedAt, 2, 4, "other"),
      { ...prev, serpFeatures: '["organic"]' },
    ]) {
      expect(
        compareCompetition(config, ["rival.test"], [previous, now], periods)[0],
      ).toMatchObject({ overtook: false, priorOwn: null, old: null });
    }
    expect(
      compareCompetition(
        { ...config, locationName: null },
        ["rival.test"],
        [now],
        periods,
      ),
    ).toEqual([]);
    expect(compareCompetition(config, ["rival.test"], [prev], periods)).toEqual(
      [],
    );
    expect(
      compareCompetition(
        config,
        ["rival.test"],
        [sample(now.checkedAt, null, 2)],
        periods,
      )[0],
    ).toMatchObject({ own: null, ahead: true, overtook: false });
    expect(readRankSnapshot("not json", config)).toBeNull();
  });
});
