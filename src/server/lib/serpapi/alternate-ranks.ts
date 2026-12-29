import { type OrganicHit } from "@/server/features/rank-tracking/services/competitionSnapshot";
import { AppError } from "@/server/lib/errors";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import {
  fetchIranPlaywrightResults,
  IranGoogleChallengeError,
} from "./iran-playwright-client";
import {
  SCRAPINGDOG_SEARCH_URL,
  PAGE_SIZE,
  REQUEST_TIMEOUT_MS,
  type SerpApiResponse,
  scrapingDogResponseSchema,
  type ScrapingDogResponse,
  type RankCheckResult,
  type RankCheckInput,
  RankProviderRequestError,
  matchesDomain,
  canonicalResultUrl,
  estimateSerpMetrics,
  collectSerpFeatures,
  classifyHttpError,
} from "./rank-results";

function normalizeScrapingDogResponse(
  response: ScrapingDogResponse,
): SerpApiResponse {
  return {
    search_information: response.search_information,
    organic_results: response.organic_results?.map((result) => ({
      ...result,
      position: result.rank,
    })),
    ads: response.ads,
    shopping_results: response.shopping_results,
    people_also_ask: response.peopleAlsoAskedFor,
    related_searches: response.relatedSearches,
  };
}

async function fetchScrapingDogPage(
  apiKey: string,
  input: RankCheckInput,
  page: number,
): Promise<ScrapingDogResponse> {
  const url = new URL(SCRAPINGDOG_SEARCH_URL);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("query", input.keyword);
  url.searchParams.set("country", getIsoCountryCode(input.locationCode));
  url.searchParams.set("domain", "google.com");
  url.searchParams.set("language", input.languageCode);
  url.searchParams.set("results", String(PAGE_SIZE));
  url.searchParams.set("page", String(page));
  url.searchParams.set("nfpr", "1");
  if (input.locationName) url.searchParams.set("location", input.locationName);
  if (input.device === "mobile") url.searchParams.set("mob_search", "true");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      error instanceof Error ? error.message : "Scrapingdog request failed",
    );
  }
  if (!response.ok) {
    throw new AppError(
      classifyHttpError(response.status),
      "Scrapingdog request failed with HTTP " + response.status,
    );
  }
  const parsed = scrapingDogResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Scrapingdog returned an invalid response",
    );
  }
  if (parsed.data.error) {
    throw new AppError("UPSTREAM_UNAVAILABLE", parsed.data.error);
  }
  return parsed.data;
}

export async function fetchScrapingDogRankCheck(
  apiKey: string,
  input: RankCheckInput,
): Promise<{ data: RankCheckResult; searchesUsed: number }> {
  const maxPages = Math.max(
    1,
    Math.min(10, Math.ceil(input.depth / PAGE_SIZE)),
  );
  const features = new Set<string>();
  const observed: OrganicHit[] = [];
  let searchesUsed = 0;
  let estimatedMetrics = { searchVolume: 10, keywordDifficulty: 10, cpc: 0.05 };

  for (let page = 0; page < maxPages; page++) {
    let response: ScrapingDogResponse;
    try {
      response = await fetchScrapingDogPage(apiKey, input, page);
      searchesUsed += 1;
    } catch (error) {
      if (error instanceof AppError) {
        throw new RankProviderRequestError(
          error.code,
          error.message,
          searchesUsed,
        );
      }
      throw error;
    }

    const normalized = normalizeScrapingDogResponse(response);
    for (const hit of normalized.organic_results ?? []) {
      observed.push({
        url: canonicalResultUrl(hit.link),
        position: page * PAGE_SIZE + hit.position,
        title: hit.title,
      });
    }
    for (const feature of collectSerpFeatures(normalized))
      features.add(feature);
    if (page === 0) estimatedMetrics = estimateSerpMetrics(normalized, input);
    const match = normalized.organic_results?.find((item) =>
      matchesDomain(canonicalResultUrl(item.link), input.targetDomain),
    );
    if (match) {
      return {
        data: {
          keywordId: input.keywordId,
          keyword: input.keyword,
          position: page * PAGE_SIZE + match.position,
          organic: observed,
          provider: "scrapingdog",
          url: canonicalResultUrl(match.link),
          serpFeatures: [...features],
          estimatedSearchVolume: estimatedMetrics.searchVolume,
          estimatedKeywordDifficulty: estimatedMetrics.keywordDifficulty,
          estimatedCpc: estimatedMetrics.cpc,
        },
        searchesUsed,
      };
    }

    const resultCount = response.organic_results?.length ?? 0;
    const hasNext = Object.keys(
      response.scrapingdog_pagination?.page_no ?? {},
    ).some((number) => Number(number) > page + 1);
    if (resultCount === 0 || !hasNext) break;
  }

  return {
    data: {
      keywordId: input.keywordId,
      keyword: input.keyword,
      position: null,
      url: null,
      organic: observed,
      provider: "scrapingdog",
      serpFeatures: [...features],
      estimatedSearchVolume: estimatedMetrics.searchVolume,
      estimatedKeywordDifficulty: estimatedMetrics.keywordDifficulty,
      estimatedCpc: estimatedMetrics.cpc,
    },
    searchesUsed,
  };
}

export async function fetchIranPlaywrightRankCheck(
  endpoint: string,
  secret: string | undefined,
  input: RankCheckInput,
): Promise<{ data: RankCheckResult; searchesUsed: number }> {
  let response;
  try {
    response = await fetchIranPlaywrightResults(endpoint, secret, input);
  } catch (error) {
    if (error instanceof IranGoogleChallengeError) throw error;
    if (error instanceof AppError) {
      throw new RankProviderRequestError(error.code, error.message, 0);
    }
    throw new RankProviderRequestError(
      "UPSTREAM_UNAVAILABLE",
      error instanceof Error
        ? error.message
        : "Iran Playwright rank service request failed",
      0,
    );
  }

  const searchesUsed =
    response.pages_used ??
    Math.max(1, Math.min(10, Math.ceil(input.depth / PAGE_SIZE)));
  const metrics = estimateSerpMetrics(response, input);
  const match = response.organic_results?.find((item) =>
    matchesDomain(canonicalResultUrl(item.link), input.targetDomain),
  );

  return {
    data: {
      keywordId: input.keywordId,
      keyword: input.keyword,
      position: match?.position ?? null,
      url: match ? canonicalResultUrl(match.link) : null,
      serpFeatures: collectSerpFeatures(response),
      provider: "iran-playwright",
      organic: response.organic_results?.map((hit) => ({
        url: canonicalResultUrl(hit.link),
        position: hit.position,
        title: hit.title,
      })),
      estimatedSearchVolume: metrics.searchVolume,
      estimatedKeywordDifficulty: metrics.keywordDifficulty,
      estimatedCpc: metrics.cpc,
    },
    searchesUsed,
  };
}
