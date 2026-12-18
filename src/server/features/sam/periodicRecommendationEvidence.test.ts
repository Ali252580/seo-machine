import { describe, expect, it } from "vitest";
import { vi } from "vitest";

vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: {},
}));
vi.mock("@/server/features/ga4/repositories/Ga4ConnectionRepository", () => ({
  Ga4ConnectionRepository: {},
}));
vi.mock("@/server/features/ga4/services/SearchOpportunityService", () => ({
  SearchOpportunityService: {},
}));
vi.mock("@/server/features/ga4/services/Ga4ReportingService", () => ({
  Ga4ReportingService: {},
}));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/db/schema", () => ({ projects: {} }));
vi.mock(
  "@/server/features/rank-tracking/repositories/RankTrackingRepository",
  () => ({ RankTrackingRepository: {} }),
);
vi.mock("@/server/features/rank-tracking/services/rankTrackingResults", () => ({
  getLatestResults: vi.fn(),
}));
import {
  buildRecommendationCandidates,
  type RecommendationEvidence,
} from "./periodicRecommendationEvidence";

function evidence(
  patch: Partial<RecommendationEvidence>,
): RecommendationEvidence {
  return {
    sources: { gsc: "connected", ga4: "connected", rank: "connected" },
    gscRows: [],
    joinedRows: [],
    rankRows: [],
    ...patch,
  };
}

describe("periodic recommendation evidence", () => {
  it("pairs a real rival lead with the matching query and page only", () => {
    const rivals: NonNullable<RecommendationEvidence["rivals"]> = [
      {
        keyword: "بام سبز",
        domain: "rival.example",
        device: "mobile",
        location: "تهران",
        source: "serpapi",
        own: 6,
        priorOwn: 2,
        ownUrl: "https://site.test/a",
        checkedAt: "2026-12-10",
        priorAt: "2026-11-10",
        hit: { url: "https://rival.example/a", position: 2, title: "رقیب" },
        old: { url: "https://rival.example/a", position: 4, title: "رقیب" },
        ahead: true,
        overtook: true,
        signals: [],
      },
    ];
    const gscRows = [
      {
        query: "بام سبز",
        page: "https://site.test/a",
        clicks: 20,
        impressions: 100,
        position: 5,
        ctr: 0.2,
      },
    ];
    expect(
      buildRecommendationCandidates(evidence({ rivals, gscRows }))[0]?.evidence,
    ).toContain("rival.example");
    expect(
      buildRecommendationCandidates(evidence({ rivals, gscRows }))[0]?.evidence,
    ).toContain("20 کلیک");
    expect(buildRecommendationCandidates(evidence({ rivals }))).toEqual([]);
  });
  it("uses a measured organic key-event rate drop without Search Console", () => {
    const row = {
      page: "https://example.com/services",
      sessions: 95,
      previousSessions: 100,
      engagementRate: 0.6,
      previousEngagementRate: 0.65,
      keyEventRate: 0.03,
      previousKeyEventRate: 0.1,
      previousKeyEvents: 10,
      ranges: "2026-10-01 تا 2026-10-28 / 2026-09-03 تا 2026-09-30",
    };
    const input = evidence({
      sources: { gsc: "not_connected", ga4: "connected", rank: "empty" },
      organicLandingPages: [row],
    });
    const [suggestion] = buildRecommendationCandidates(input);
    expect(suggestion?.action).toContain("ثبت رویدادهای کلیدی");
    expect(suggestion?.evidence).toContain("3.0٪ در برابر 10.0٪");
    expect(
      buildRecommendationCandidates({
        ...input,
        organicLandingPages: [{ ...row, previousKeyEvents: 2 }],
      }),
    ).toEqual([]);
  });

  it("does not propose work without observed demand or a rank drop", () => {
    expect(
      buildRecommendationCandidates(
        evidence({
          gscRows: [
            {
              query: "آموزش سئو",
              page: "https://example.com/guide",
              impressions: 12,
              clicks: 0,
              position: 8,
              ctr: 0,
            },
          ],
          rankRows: [{ keyword: "سئو", page: null, previous: 4, current: 5 }],
        }),
      ),
    ).toEqual([]);
  });

  it("deduplicates GSC and GA4 opportunities for the same page", () => {
    const candidates = buildRecommendationCandidates(
      evidence({
        joinedRows: [
          {
            page: "https://example.com/guide/",
            impressions: 100,
            clicks: 4,
            position: 8,
            score: 71,
            sessions: 5,
            keyEvents: 1,
          },
        ],
        gscRows: [
          {
            query: "راهنمای سئو",
            page: "https://www.example.com/guide",
            impressions: 100,
            clicks: 4,
            position: 8,
            ctr: 0.04,
          },
        ],
      }),
    );
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.evidence).toContain("GA4");
  });

  it("reports a measured drop without inventing a new page", () => {
    const candidates = buildRecommendationCandidates(
      evidence({
        rankRows: [
          {
            keyword: "سئو محلی",
            page: "https://example.com/local",
            previous: 3,
            current: 9,
          },
        ],
      }),
    );
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.evidence).toContain("رتبهٔ قبلی 3");
    expect(candidates[0]?.action).toContain("ساخت مقالهٔ تازه نیست");
  });
});
