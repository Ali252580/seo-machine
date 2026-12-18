import { mergeIranIdeas } from "./iran-research";
import { AppError } from "@/server/lib/errors";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import type { CreditFeature } from "@/shared/billing-credit-features";
import {
  CACHE_TTL,
  buildCacheKey,
  getCached,
  setCached,
} from "@/server/lib/r2-cache";
import { KeywordResearchRepository } from "@/server/features/keywords/repositories/KeywordResearchRepository";
import type { KeywordResearchRow } from "@/types/keywords";
import type { ResolvedResearchKeywordsInput } from "@/types/schemas/keywords";
import { z } from "zod";
import { getKeywordDataProvider } from "@/shared/keyword-locations";
import { type EnrichedKeyword, normalizeKeyword } from "./helpers";
import { fetchGoogleSuggestRows } from "./google-suggest";
import {
  fetchGoogleAdsResearchRows,
  fetchResearchRowsBySource,
} from "./research-data";
import {
  AUTO_KEYWORD_SOURCES,
  MIN_NON_SEED_FOR_AUTO,
  countNonSeedKeywords,
  hasSufficientCoverage,
  type KeywordMode,
  type KeywordSource,
  type ResearchSource,
} from "./selection";

type SourceAttempt = {
  source: ResearchSource;
  rowCount: number;
  nonSeedCount: number;
};

type ResearchDiagnostics = {
  requestedMode: KeywordMode;
  threshold: number;
  sourceAttempts: SourceAttempt[];
};

type ResearchResult = {
  rows: KeywordResearchRow[];
  source: ResearchSource;
  usedFallback: boolean;
  diagnostics: ResearchDiagnostics;
};

type CachedResult = ResearchResult;

const cachedKeywordRowSchema = z.object({
  keyword: z.string(),
  fromGoogleSuggest: z.boolean().optional(),
  iranResearch: z.boolean().optional(),
  fromGoogleAds: z.boolean().optional(),
  searchVolume: z.number().nullable(),
  trend: z.array(
    z.object({
      year: z.number(),
      month: z.number(),
      searchVolume: z.number(),
    }),
  ),
  cpc: z.number().nullable(),
  competition: z.number().nullable(),
  keywordDifficulty: z.number().nullable(),
  intent: z.enum([
    "informational",
    "commercial",
    "transactional",
    "navigational",
    "unknown",
  ]),
});

const sourceAttemptSchema = z.object({
  source: z.enum([
    "related",
    "suggestions",
    "ideas",
    "google_ads",
    "google_suggest",
  ]),
  rowCount: z.number(),
  nonSeedCount: z.number(),
});

const cachedResultSchema = z.object({
  rows: z.array(cachedKeywordRowSchema),
  source: z.enum([
    "related",
    "suggestions",
    "ideas",
    "google_ads",
    "google_suggest",
  ]),
  usedFallback: z.boolean(),
  diagnostics: z.object({
    requestedMode: z.enum(["auto", "related", "suggestions", "ideas"]),
    threshold: z.number(),
    sourceAttempts: z.array(sourceAttemptSchema),
  }),
});

const CACHE_VERSION = 4;
// Only Iran needs fresh rows after the Persian-language filter changed.
const IRAN_CACHE_VERSION = 6;

async function fetchRowsFromSource(
  source: KeywordSource,
  input: ResolvedResearchKeywordsInput,
  seedKeyword: string,
  billingCustomer: BillingCustomerContext,
  creditFeature?: CreditFeature,
): Promise<EnrichedKeyword[]> {
  return fetchResearchRowsBySource(
    {
      source,
      seedKeyword,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      resultLimit: input.resultLimit,
      includeClickstreamData: input.clickstream,
      creditFeature,
    },
    billingCustomer,
  );
}

async function fetchAutoRows(
  input: ResolvedResearchKeywordsInput,
  seedKeyword: string,
  billingCustomer: BillingCustomerContext,
  creditFeature?: CreditFeature,
): Promise<ResearchResult> {
  const attempts: SourceAttempt[] = [];
  let lastSource: KeywordSource = "related";
  const accumulatedRows: EnrichedKeyword[] = [];
  const seenKeywords = new Set<string>();

  for (const source of AUTO_KEYWORD_SOURCES) {
    const rows = await fetchRowsFromSource(
      source,
      input,
      seedKeyword,
      billingCustomer,
      creditFeature,
    );
    for (const row of rows) {
      if (accumulatedRows.length >= input.resultLimit) break;
      if (seenKeywords.has(row.keyword)) continue;
      seenKeywords.add(row.keyword);
      accumulatedRows.push(row);
    }

    attempts.push({
      source,
      rowCount: rows.length,
      nonSeedCount: countNonSeedKeywords(rows, seedKeyword),
    });

    lastSource = source;

    if (
      hasSufficientCoverage(accumulatedRows, seedKeyword, MIN_NON_SEED_FOR_AUTO)
    ) {
      return {
        rows: accumulatedRows,
        source,
        usedFallback: source !== AUTO_KEYWORD_SOURCES[0],
        diagnostics: {
          requestedMode: "auto",
          threshold: MIN_NON_SEED_FOR_AUTO,
          sourceAttempts: attempts,
        },
      };
    }
  }

  return {
    rows: accumulatedRows,
    source: lastSource,
    usedFallback: true,
    diagnostics: {
      requestedMode: "auto",
      threshold: MIN_NON_SEED_FOR_AUTO,
      sourceAttempts: attempts,
    },
  };
}

async function fetchGoogleAdsRows(
  input: ResolvedResearchKeywordsInput,
  seedKeyword: string,
  billingCustomer: BillingCustomerContext,
  creditFeature?: CreditFeature,
): Promise<ResearchResult> {
  const adsRequest = fetchGoogleAdsResearchRows(
    {
      seedKeyword,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      resultLimit: input.resultLimit,
      creditFeature,
    },
    billingCustomer,
  );

  // For Iran, add real Autocomplete phrases to the paid Ads ideas. Suggestions
  // have no trustworthy volume/KD/CPC, so only Ads rows carry those metrics.
  const suggestRequest =
    input.locationCode === 2364
      ? fetchGoogleSuggestRows(seedKeyword, input.resultLimit)
      : Promise.resolve([] as EnrichedKeyword[]);
  const [ads, suggestions] = await Promise.allSettled([
    adsRequest,
    suggestRequest,
  ]);
  if (ads.status === "rejected") {
    // Provider credit is separate from the workspace wallet. Keep authorization
    // and workspace credit checks intact even if Autocomplete succeeded.
    const error = ads.reason;
    const providerFailure =
      error instanceof AppError
        ? [
            "UPSTREAM_UNAVAILABLE",
            "DATAFORSEO_AUTH_FAILED",
            "RATE_LIMITED",
            "AUTH_CONFIG_MISSING",
          ].includes(error.code) ||
          (error.code === "INTERNAL_ERROR" &&
            (error.details?.provider === "dataforseo" ||
              /DataForSEO/i.test(error.message)))
        : error instanceof TypeError ||
          (error instanceof Error &&
            /DATAFORSEO_API_KEY|DataForSEO/i.test(error.message));
    if (input.locationCode !== 2364 || !providerFailure) throw error;
  }
  const adsRows = ads.status === "fulfilled" ? ads.value : [];
  const suggestRows =
    suggestions.status === "fulfilled" ? suggestions.value : [];
  const rows =
    input.locationCode === 2364
      ? mergeIranIdeas(
          seedKeyword,
          [...adsRows, ...suggestRows],
          null,
          input.resultLimit,
        )
      : adsRows.slice(0, input.resultLimit);
  if (
    input.locationCode === 2364 &&
    !rows.some((row) => row.fromGoogleAds || row.fromGoogleSuggest)
  )
    rows.length = 0;
  const source = adsRows.length > 0 ? "google_ads" : "google_suggest";

  return {
    rows,
    source,
    usedFallback: source === "google_suggest",
    diagnostics: {
      requestedMode: "auto",
      threshold: MIN_NON_SEED_FOR_AUTO,
      sourceAttempts: [
        {
          source: "google_ads",
          rowCount: adsRows.length,
          nonSeedCount: countNonSeedKeywords(adsRows, seedKeyword),
        },
        ...(input.locationCode === 2364
          ? [
              {
                source: "google_suggest" as const,
                rowCount: suggestRows.length,
                nonSeedCount: countNonSeedKeywords(suggestRows, seedKeyword),
              },
            ]
          : []),
      ],
    },
  };
}

async function fetchManualRows(
  mode: Exclude<KeywordMode, "auto">,
  input: ResolvedResearchKeywordsInput,
  seedKeyword: string,
  billingCustomer: BillingCustomerContext,
  creditFeature?: CreditFeature,
): Promise<ResearchResult> {
  const rows = await fetchRowsFromSource(
    mode,
    input,
    seedKeyword,
    billingCustomer,
    creditFeature,
  );
  const attempt: SourceAttempt = {
    source: mode,
    rowCount: rows.length,
    nonSeedCount: countNonSeedKeywords(rows, seedKeyword),
  };

  return {
    rows,
    source: mode,
    usedFallback: false,
    diagnostics: {
      requestedMode: mode,
      threshold: MIN_NON_SEED_FOR_AUTO,
      sourceAttempts: [attempt],
    },
  };
}

async function buildResearchCacheKey(
  input: ResolvedResearchKeywordsInput,
  normalizedKeywords: string[],
  mode: KeywordMode,
  billingCustomer: BillingCustomerContext,
): Promise<string> {
  return buildCacheKey("kw:research", {
    cacheVersion:
      input.locationCode === 2364 ? IRAN_CACHE_VERSION : CACHE_VERSION,
    organizationId: billingCustomer.organizationId,
    projectId: input.projectId,
    keywords: normalizedKeywords,
    locationCode: input.locationCode,
    languageCode: input.languageCode,
    resultLimit: input.resultLimit,
    mode,
    depth: 3,
    clickstream: input.clickstream,
  });
}

function persistRows(
  input: ResolvedResearchKeywordsInput,
  rows: EnrichedKeyword[],
) {
  void Promise.all(
    rows
      .filter(
        (row) =>
          // Suggest phrases have no metrics; don't overwrite an older measured
          // row with nulls when refreshing ideas.
          row.searchVolume !== null ||
          row.cpc !== null ||
          row.competition !== null ||
          row.keywordDifficulty !== null ||
          row.trend.length > 0,
      )
      .map((row) =>
        KeywordResearchRepository.upsertKeywordMetric({
          projectId: input.projectId,
          keyword: row.keyword,
          locationCode: input.locationCode,
          languageCode: input.languageCode,
          searchVolume: row.searchVolume,
          cpc: row.cpc,
          competition: row.competition,
          keywordDifficulty: row.keywordDifficulty,
          intent: row.intent,
          monthlySearchesJson: JSON.stringify(row.trend),
        }),
      ),
  ).catch((error) => {
    console.error("keywords.research.persist-metrics failed:", error);
  });
}

export async function research(
  input: ResolvedResearchKeywordsInput,
  billingCustomer: BillingCustomerContext,
  creditFeature?: CreditFeature,
): Promise<ResearchResult> {
  const uniqueKeywords = [
    ...new Set(input.keywords.map(normalizeKeyword)),
  ].filter((keyword) => keyword.length > 0);

  if (uniqueKeywords.length === 0) {
    throw new AppError("VALIDATION_ERROR");
  }

  const seedKeyword = uniqueKeywords[0];
  const provider = getKeywordDataProvider(input.locationCode);
  // Labs source modes and clickstream refinement don't exist for
  // Google-Ads-served countries; collapse both so equivalent requests share
  // one cache entry.
  const effectiveInput: ResolvedResearchKeywordsInput =
    provider === "google_ads"
      ? { ...input, mode: "auto", clickstream: false }
      : input;
  const mode = effectiveInput.mode ?? "auto";
  const cacheKey = await buildResearchCacheKey(
    effectiveInput,
    uniqueKeywords,
    mode,
    billingCustomer,
  );

  const cachedRaw = await getCached(cacheKey);
  const cachedResult = cachedResultSchema.safeParse(cachedRaw);
  const cached: CachedResult | null = cachedResult.success
    ? cachedResult.data
    : null;

  if (cached && cached.rows.length > 0) {
    return cached;
  }

  const result =
    provider === "google_ads"
      ? await fetchGoogleAdsRows(
          effectiveInput,
          seedKeyword,
          billingCustomer,
          creditFeature,
        )
      : mode === "auto"
        ? await fetchAutoRows(
            effectiveInput,
            seedKeyword,
            billingCustomer,
            creditFeature,
          )
        : await fetchManualRows(
            mode,
            effectiveInput,
            seedKeyword,
            billingCustomer,
            creditFeature,
          );

  if (
    input.locationCode !== 2364 ||
    result.rows.some((row) => row.fromGoogleAds || row.fromGoogleSuggest)
  )
    await setCached(cacheKey, result, CACHE_TTL.researchResult); // Do not cache a synthetic seed on provider outages.
  persistRows(effectiveInput, result.rows);

  return result;
}
