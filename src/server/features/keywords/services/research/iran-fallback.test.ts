import { expect, it, vi } from "vitest";
import { AppError } from "@/server/lib/errors";
import { research } from "./research";
const mock = vi.hoisted(() => ({
  ads: vi.fn(),
  suggest: vi.fn(),
  cache: vi.fn(),
  upsert: vi.fn(),
}));
vi.mock("./research-data", () => ({
  fetchGoogleAdsResearchRows: mock.ads,
  fetchResearchRowsBySource: vi.fn(),
}));
vi.mock("./google-suggest", () => ({ fetchGoogleSuggestRows: mock.suggest }));
vi.mock("@/server/lib/r2-cache", () => ({
  getCached: vi.fn(),
  setCached: mock.cache,
  buildCacheKey: vi.fn(() => "key"),
  CACHE_TTL: { researchResult: 300 },
}));
vi.mock(
  "@/server/features/keywords/repositories/KeywordResearchRepository",
  () => ({ KeywordResearchRepository: { upsertKeywordMetric: mock.upsert } }),
);
const input = {
  keywords: ["روف گاردن"],
  projectId: "p",
  languageCode: "fa",
  locationCode: 2364,
  mode: "auto",
  resultLimit: 150,
  clickstream: false,
} as const;
const run = () =>
  research(
    { ...input, keywords: [...input.keywords] },
    {
      organizationId: "org",
      userId: "u",
      userEmail: "u@example.test",
    },
  );
const row = {
  keyword: "قیمت روف گاردن",
  searchVolume: null,
  cpc: null,
  competition: null,
  keywordDifficulty: null,
  trend: [],
  intent: "unknown",
  fromGoogleSuggest: true,
};
it("keeps live suggestions on a provider 402 but never invents or persists volume", async () => {
  mock.ads.mockRejectedValueOnce(
    new AppError("INTERNAL_ERROR", "DataForSEO HTTP 402", {
      provider: "dataforseo",
      providerStatus: "402",
    }),
  );
  mock.suggest.mockResolvedValueOnce([row]);
  const result = await run();
  expect(result.rows[1]).toMatchObject({
    keyword: row.keyword,
    searchVolume: null,
    fromGoogleSuggest: true,
  });
  expect(mock.upsert).not.toHaveBeenCalled();
});
it("never bypasses the project's own credit gate", async () => {
  const denied = new AppError("INSUFFICIENT_CREDITS");
  mock.ads.mockRejectedValueOnce(denied);
  mock.suggest.mockResolvedValueOnce([row]);
  await expect(run()).rejects.toBe(denied);
});
it("does not cache a user-entered phrase as a successful search if both providers fail", async () => {
  mock.cache.mockClear();
  mock.ads.mockRejectedValueOnce(new AppError("UPSTREAM_UNAVAILABLE"));
  mock.suggest.mockRejectedValueOnce(new Error("offline"));
  expect((await run()).rows).toEqual([]);
  expect(mock.cache).not.toHaveBeenCalled();
});
