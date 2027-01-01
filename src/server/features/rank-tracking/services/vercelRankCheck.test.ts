import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import { IranGoogleChallengeError } from "@/server/lib/serpapi/iran-playwright-client";
import { IRAN_GOOGLE_CHALLENGE_MESSAGE } from "@/shared/rank-tracking";
import { beginVercelRankCheck } from "./vercelRankCheck";

const mocks = vi.hoisted(() => ({
  jobs: [] as Promise<unknown>[],
  tryCreateRun: vi.fn(),
  getActiveRunForConfig: vi.fn(),
  updateRun: vi.fn(),
  insertSnapshots: vi.fn(),
  updateKeywordMetrics: vi.fn(),
  updateConfig: vi.fn(),
  getLatestSnapshotsForKeywords: vi.fn(async () => []),
  rankCheck:
    vi.fn<
      (input: {
        device: string;
        keywordId: string;
        keyword: string;
      }) => Promise<unknown>
    >(),
}));

vi.mock("@vercel/functions", () => ({
  waitUntil: (job: Promise<unknown>) => {
    mocks.jobs.push(job);
  },
}));
vi.mock(
  "@/server/features/rank-tracking/repositories/RankTrackingRepository",
  () => ({
    RankTrackingRepository: mocks,
  }),
);
vi.mock("@/server/lib/serpapi/rank-tracking", () => ({
  createSerpApiRankClient: () => ({ rankCheck: mocks.rankCheck }),
}));

const config: RankTrackingConfig = {
  scheduleInterval: "weekly",
  isActive: true,
  lastCheckedAt: null,
  nextCheckAt: null,
  lastSkipReason: null,
  createdAt: "2026-01-01",
  id: "config-1",
  projectId: "project-1",
  domain: "example.com",
  locationCode: 2364,
  languageCode: "fa",
  locationName: null,
  devices: "both",
  serpDepth: 10,
};

describe("Vercel Iran rank runner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DATAFORSEO_API_KEY", "");
    vi.stubEnv("IRAN_SERP_API_URL", "https://iran-serp.example/search");
    vi.stubEnv("IRAN_SERP_API_SECRET", "test-secret");
    mocks.jobs.length = 0;
    mocks.tryCreateRun.mockResolvedValue(true);
    mocks.updateRun.mockResolvedValue(undefined);
    mocks.insertSnapshots.mockResolvedValue(undefined);
    mocks.updateKeywordMetrics.mockResolvedValue(undefined);
    mocks.updateConfig.mockResolvedValue(undefined);
    mocks.rankCheck.mockImplementation(
      async ({
        keywordId,
        keyword,
      }: {
        keywordId: string;
        keyword: string;
      }) => ({
        keywordId,
        keyword,
        position: 4,
        url: "https://example.com/page",
        serpFeatures: ["organic", "local"],
        estimatedSearchVolume: 500,
        estimatedKeywordDifficulty: 42,
        estimatedCpc: 0.85,
      }),
    );
  });

  afterEach(() => vi.unstubAllEnvs());

  it("persists both device ranks and marks the run complete", async () => {
    const result = await beginVercelRankCheck({
      config,
      projectId: "project-1",
      billingCustomer: {
        userId: "user-1",
        userEmail: "owner@example.com",
        organizationId: "org-1",
      },
      keywords: [{ id: "keyword-1", keyword: "seo" }],
    });

    expect(result.ok).toBe(true);
    await Promise.all(mocks.jobs);
    expect(mocks.rankCheck).toHaveBeenCalledTimes(2);
    expect(mocks.insertSnapshots).toHaveBeenCalledWith([
      expect.objectContaining({
        trackingKeywordId: "keyword-1",
        device: "desktop",
        position: 4,
        url: "https://example.com/page",
        serpFeatures: JSON.stringify(["organic", "local"]),
      }),
      expect.objectContaining({
        trackingKeywordId: "keyword-1",
        device: "mobile",
        position: 4,
      }),
    ]);
    expect(mocks.updateRun).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ status: "completed", keywordsChecked: 1 }),
    );
    expect(mocks.updateKeywordMetrics).not.toHaveBeenCalled();
  });

  const checkInput = {
    config,
    projectId: "project-1",
    billingCustomer: {
      userId: "user-1",
      userEmail: "owner@example.com",
      organizationId: "org-1",
    },
    keywords: [
      { id: "keyword-1", keyword: "one" },
      { id: "keyword-2", keyword: "two" },
      { id: "keyword-3", keyword: "three" },
    ],
  };

  it("retains a device error outside Iran even when every keyword has a desktop rank", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "fixture");
    const getRank = mocks.rankCheck.getMockImplementation()!;
    mocks.rankCheck.mockImplementation((input) =>
      input.device === "mobile"
        ? Promise.reject(new Error("provider unavailable"))
        : getRank(input),
    );
    await beginVercelRankCheck({
      ...checkInput,
      config: { ...config, locationCode: 2840 },
    });
    await Promise.all(mocks.jobs);
    expect(mocks.updateRun).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        status: "partial",
        keywordsChecked: 0,
        errorMessage: "coverage:3/6|provider unavailable",
      }),
    );
  });

  it("does not advance the last complete timestamp when one of two devices fails", async () => {
    const getRank = mocks.rankCheck.getMockImplementation()!;
    mocks.rankCheck.mockImplementation((input) =>
      input.device === "desktop"
        ? Promise.reject(Error("offline"))
        : getRank(input),
    );
    await beginVercelRankCheck({
      ...checkInput,
      keywords: Array.from({ length: 8 }, (_, i) => ({
        id: "k" + i,
        keyword: "q" + i,
      })),
    });
    await Promise.all(mocks.jobs);
    expect(mocks.updateConfig).not.toHaveBeenCalled();
    expect(mocks.updateRun).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        status: "partial",
        keywordsChecked: 0,
        errorMessage: "coverage:8/16|offline",
      }),
    );
  });
  it("starts with DataForSEO alone and preserves metrics absent from live ranks", async () => {
    vi.stubEnv("DATAFORSEO_API_KEY", "dataforseo-key");
    vi.stubEnv("IRAN_SERP_API_URL", "");
    vi.stubEnv("IRAN_SERP_API_SECRET", "");
    mocks.rankCheck.mockResolvedValue({
      position: 3,
      url: "https://example.com/roof",
      serpFeatures: ["organic"],
    });

    await expect(
      beginVercelRankCheck({
        ...checkInput,
        keywords: checkInput.keywords.slice(0, 1),
      }),
    ).resolves.toMatchObject({ ok: true });
    await Promise.all(mocks.jobs);

    expect(mocks.insertSnapshots).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ device: "desktop", position: 3 }),
      expect.objectContaining({ device: "mobile", position: 3 }),
    ]);
    expect(mocks.updateKeywordMetrics).not.toHaveBeenCalled();
    expect(mocks.updateRun).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ status: "completed", keywordsChecked: 1 }),
    );
  });

  it("limits simultaneous Iran searches to two while persisting every device", async () => {
    const rankCheck = mocks.rankCheck.getMockImplementation()!;
    let active = 0;
    let peak = 0;
    mocks.rankCheck.mockImplementation(async (input) => {
      active += 1;
      peak = Math.max(peak, active);
      try {
        return await rankCheck(input);
      } finally {
        active -= 1;
      }
    });

    await beginVercelRankCheck(checkInput);
    await Promise.all(mocks.jobs);

    expect(peak).toBe(2);
    expect(mocks.rankCheck).toHaveBeenCalledTimes(6);
    expect(mocks.insertSnapshots.mock.calls.flat(2)).toHaveLength(6);
    expect(mocks.updateRun).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ status: "completed", keywordsChecked: 3 }),
    );
  });

  it("keeps valid ranks from the current batch and stops after a Google challenge", async () => {
    const rankCheck = mocks.rankCheck.getMockImplementation()!;
    mocks.rankCheck.mockImplementation((input) => {
      if (input.device === "mobile")
        return Promise.reject(new IranGoogleChallengeError());
      return rankCheck(input);
    });

    await beginVercelRankCheck(checkInput);
    await Promise.all(mocks.jobs);

    expect(mocks.rankCheck).toHaveBeenCalledTimes(2);
    expect(mocks.insertSnapshots).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({
        trackingKeywordId: "keyword-1",
        device: "desktop",
        position: 4,
      }),
    ]);
    expect(mocks.updateRun).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        status: "partial",
        keywordsChecked: 0,
        errorMessage: "coverage:1/6|" + IRAN_GOOGLE_CHALLENGE_MESSAGE,
      }),
    );
  });

  it("writes no snapshots when the first batch is blocked on both devices", async () => {
    mocks.rankCheck.mockRejectedValue(new IranGoogleChallengeError());

    await beginVercelRankCheck(checkInput);
    await Promise.all(mocks.jobs);

    expect(mocks.rankCheck).toHaveBeenCalledTimes(2);
    expect(mocks.insertSnapshots).not.toHaveBeenCalled();
    expect(mocks.updateConfig).not.toHaveBeenCalled();
    expect(mocks.updateRun).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        status: "failed",
        keywordsChecked: 0,
        errorMessage: IRAN_GOOGLE_CHALLENGE_MESSAGE,
      }),
    );
  });

  it.each(["IRAN_SERP_API_URL", "IRAN_SERP_API_SECRET"])(
    "does not create a run without %s",
    async (missingVariable) => {
      vi.stubEnv(missingVariable, "");

      await expect(beginVercelRankCheck(checkInput)).rejects.toMatchObject({
        code: "AUTH_CONFIG_MISSING",
      });
      expect(mocks.tryCreateRun).not.toHaveBeenCalled();
      expect(mocks.rankCheck).not.toHaveBeenCalled();
    },
  );
});
