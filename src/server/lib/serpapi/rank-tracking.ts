import { serpApiBackups } from "./backup-keys";
import { resolveVercelRankProvider } from "./rank-provider";
import type { OrganicHit } from "@/server/features/rank-tracking/services/competitionSnapshot";
import { getIranSerpConfig } from "./iran-playwright-client";
import { RANK_PROVIDER_PAYMENT_MESSAGE } from "@/shared/rank-tracking";
import { z } from "zod";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import {
  hold,
  release,
  assertUsageCreditsAvailable,
  getOrCreateOrganizationCustomer,
  trackUsageCreditSpend,
} from "@/server/billing/subscription";
import { AppError } from "@/server/lib/errors";
import { createDataforseoClient } from "@/server/lib/dataforseo/client";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import {
  getIsoCountryCode,
  IRAN_LOCATION_CODE,
  TEHRAN_LOCATION_NAME,
} from "@/shared/keyword-locations";
import { SERPAPI_SEARCH_COST_USD } from "@/shared/rank-tracking";
import {
  fetchIranPlaywrightResults,
  IranGoogleChallengeError,
} from "./iran-playwright-client";

const SERPAPI_SEARCH_URL = "https://serpapi.com/search.json";
const SCRAPINGDOG_SEARCH_URL = "https://api.scrapingdog.com/google";
const PAGE_SIZE = 10;
const REQUEST_TIMEOUT_MS = 45_000;
const TEHRAN_COORDINATES = { lat: "35.69439", lon: "51.42151" } as const;

const organicResultSchema = z
  .object({
    position: z.number().int().positive(),
    link: z.string().min(1),
    title: z.string().optional(),
  })
  .passthrough();

const responseSchema = z
  .object({
    search_metadata: z
      .object({ status: z.string().optional() })
      .passthrough()
      .optional(),
    search_parameters: z
      .object({
        gl: z.string().optional(),
        hl: z.string().optional(),
        device: z.string().optional(),
      })
      .optional(),
    search_information: z
      .object({ total_results: z.number().nonnegative().optional() })
      .passthrough()
      .optional(),
    organic_results: z.array(organicResultSchema).optional(),
    ads: z.array(z.unknown()).optional(),
    top_ads: z.array(z.unknown()).optional(),
    bottom_ads: z.array(z.unknown()).optional(),
    shopping_results: z.array(z.unknown()).optional(),
    serp_features: z.array(z.string()).optional(),
    serpapi_pagination: z
      .object({ next: z.string().nullish(), next_link: z.string().nullish() })
      .passthrough()
      .optional(),
    error: z.string().optional(),
  })
  .passthrough();

type SerpApiResponse = z.infer<typeof responseSchema>;

const scrapingDogResponseSchema = z
  .object({
    search_information: z
      .object({ total_results: z.number().nonnegative().optional() })
      .passthrough()
      .optional(),
    organic_results: z
      .array(
        z
          .object({
            rank: z.number().int().positive(),
            link: z.string().min(1),
            title: z.string().optional(),
          })
          .passthrough(),
      )
      .optional(),
    ads: z.array(z.unknown()).optional(),
    shopping_results: z.array(z.unknown()).optional(),
    peopleAlsoAskedFor: z.array(z.unknown()).optional(),
    relatedSearches: z.array(z.unknown()).optional(),
    scrapingdog_pagination: z
      .object({ page_no: z.record(z.string(), z.string()).optional() })
      .passthrough()
      .optional(),
    error: z.string().optional(),
  })
  .passthrough();

type ScrapingDogResponse = z.infer<typeof scrapingDogResponseSchema>;

export interface RankCheckResult {
  keywordId: string;
  keyword: string;
  position: number | null;
  url: string | null;
  serpFeatures: string[];
  organic?: OrganicHit[];
  provider?: string;
  estimatedSearchVolume?: number;
  estimatedKeywordDifficulty?: number;
  estimatedCpc?: number;
}

export interface RankCheckInput {
  runId?: string;
  keyword: string;
  keywordId: string;
  locationCode: number;
  languageCode: string;
  locationName?: string;
  device: "desktop" | "mobile";
  targetDomain: string;
  depth: number;
}

class RankProviderRequestError extends AppError {
  constructor(
    code: ConstructorParameters<typeof AppError>[0],
    message: string,
    readonly searchesUsed: number,
  ) {
    super(code, message);
    this.name = "RankProviderRequestError";
  }
}

function normalizedHostname(value: string): string | null {
  try {
    const url = new URL(
      /^https?:\/\//i.test(value) ? value : `https://${value}`,
    );
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function matchesDomain(link: string, targetDomain: string): boolean {
  const hostname = normalizedHostname(link);
  const target = normalizedHostname(targetDomain);
  if (!target) return false;
  return hostname === target || Boolean(hostname?.endsWith("." + target));
}

function canonicalResultUrl(link: string): string {
  try {
    const url = new URL(link);
    const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    if (hostname.endsWith("google.com") && url.pathname === "/url") {
      const destination =
        url.searchParams.get("url") ?? url.searchParams.get("q");
      if (destination && /^https?:\/\//i.test(destination)) return destination;
    }
    return url.toString();
  } catch {
    return link;
  }
}

const COMMERCIAL_TERMS = [
  "buy",
  "price",
  "cost",
  "hire",
  "service",
  "shop",
  "order",
  "quote",
  "خرید",
  "قیمت",
  "هزینه",
  "فروش",
  "سفارش",
  "اجرا",
  "نصب",
  "خدمات",
];

function roundVolume(value: number): number {
  const safe = Math.max(10, Math.min(100_000, value));
  const magnitude = 10 ** Math.floor(Math.log10(safe));
  const normalized = safe / magnitude;
  const bucket =
    normalized < 1.5 ? 1 : normalized < 3.5 ? 2 : normalized < 7.5 ? 5 : 10;
  return bucket * magnitude;
}

export function estimateSerpMetrics(
  response: SerpApiResponse,
  input: Pick<RankCheckInput, "keyword" | "locationCode" | "locationName">,
): { searchVolume: number; keywordDifficulty: number; cpc: number } {
  const totalResults = response.search_information?.total_results ?? 0;
  const organic = response.organic_results ?? [];
  const keyword = input.keyword.trim().toLocaleLowerCase();
  const exactTitleRatio = organic.length
    ? organic.filter((result) =>
        result.title?.toLocaleLowerCase().includes(keyword),
      ).length / organic.length
    : 0;
  const features = Math.max(0, collectSerpFeatures(response).length - 1);
  const adCount =
    (response.ads?.length ?? 0) +
    (response.top_ads?.length ?? 0) +
    (response.bottom_ads?.length ?? 0);
  const shoppingCount = response.shopping_results?.length ?? 0;
  const commercialMatches = COMMERCIAL_TERMS.filter((term) =>
    keyword.includes(term),
  ).length;
  const localFactor =
    input.locationCode === IRAN_LOCATION_CODE || input.locationName ? 0.35 : 1;
  const demandMultiplier =
    1 + Math.min(features, 5) * 0.08 + Math.min(adCount, 4) * 0.12;
  const searchVolume = roundVolume(
    Math.sqrt(Math.max(totalResults, 1)) * 10 * demandMultiplier * localFactor,
  );
  const resultCompetition =
    (Math.min(9, Math.log10(Math.max(totalResults, 1))) / 9) * 45;
  const keywordDifficulty = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        10 +
          resultCompetition +
          exactTitleRatio * 25 +
          Math.min(15, features * 3) +
          Math.min(15, adCount * 4),
      ),
    ),
  );
  const cpc = Number(
    Math.min(
      25,
      0.05 +
        adCount * 0.35 +
        Math.min(3, commercialMatches) * 0.4 +
        (shoppingCount > 0 ? 0.45 : 0),
    ).toFixed(2),
  );
  return { searchVolume, keywordDifficulty, cpc };
}

const IGNORED_RESULT_KEYS = new Set([
  "search_metadata",
  "search_parameters",
  "search_information",
  "organic_results",
  "pagination",
  "serpapi_pagination",
  "serp_features",
  "pages_used",
  "error",
]);

function collectSerpFeatures(response: SerpApiResponse): string[] {
  const features = new Set(response.serp_features ?? []);
  if ((response.organic_results?.length ?? 0) > 0) features.add("organic");

  for (const [key, value] of Object.entries(response)) {
    if (IGNORED_RESULT_KEYS.has(key) || value == null) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    if (
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).length === 0
    ) {
      continue;
    }
    features.add(key.replace(/_results$/, ""));
  }
  return [...features];
}

function classifyHttpError(
  status: number,
): ConstructorParameters<typeof AppError>[0] {
  if (status === 401 || status === 403) return "AUTH_CONFIG_MISSING";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "UPSTREAM_UNAVAILABLE";
  return "VALIDATION_ERROR";
}

async function fetchPage(
  apiKey: string,
  input: Pick<
    RankCheckInput,
    "keyword" | "device" | "locationCode" | "languageCode" | "locationName"
  >,
  start: number,
): Promise<SerpApiResponse> {
  const url = new URL(SERPAPI_SEARCH_URL);
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", input.keyword);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("device", input.device);
  url.searchParams.set("hl", input.languageCode);
  url.searchParams.set("gl", getIsoCountryCode(input.locationCode));
  url.searchParams.set("google_domain", "google.com");
  const isIran = getIsoCountryCode(input.locationCode) === "ir";
  if (!isIran) {
    url.searchParams.set("num", String(PAGE_SIZE));
    url.searchParams.set("nfpr", "1");
  }
  url.searchParams.set("no_cache", "true");
  const locationName = input.locationName?.trim();
  const city = locationName?.split(/[,،]/, 1)[0]?.trim().toLowerCase();
  const targetsTehran = city === "tehran" || city === "تهران";
  if (isIran && targetsTehran) {
    url.searchParams.set("lat", TEHRAN_COORDINATES.lat);
    url.searchParams.set("lon", TEHRAN_COORDINATES.lon);
  } else if (
    locationName &&
    !(isIran && /^(iran(?:, islamic republic of)?|ایران)$/i.test(locationName))
  ) {
    url.searchParams.set("location", locationName);
  }
  if (start > 0) url.searchParams.set("start", String(start));

  let response: Response;
  try {
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const request = (key: string) => {
      const endpoint = new URL(url);
      endpoint.searchParams.set("api_key", key);
      return fetch(endpoint, {
        headers: { Accept: "application/json" },
        signal,
      });
    };
    response = await request(apiKey);
    // Only an explicit empty account permits a backup. Never replay a timeout,
    // a generic rate limit, or a request made with a project-supplied key.
    if (
      response.status === 429 &&
      apiKey === (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim()
    ) {
      for (const key of await serpApiBackups(apiKey)) {
        if (response.status !== 429) break;
        const body = z
          .object({ error: z.string() })
          .safeParse(await response.json().catch(() => null)).data;
        if (
          typeof body?.error !== "string" ||
          !/^Your account has run out of searches\b/i.test(body.error)
        )
          break;
        response = await request(key);
      }
    }
  } catch {
    throw new AppError("UPSTREAM_UNAVAILABLE", "SerpApi request failed");
  }

  if (!response.ok) {
    throw new AppError(
      classifyHttpError(response.status),
      "SerpApi request failed with HTTP " + response.status,
    );
  }

  const parsed = responseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "SerpApi returned an invalid response",
    );
  }
  if (parsed.data.error) {
    const lower = parsed.data.error.toLowerCase();
    const code =
      lower.includes("rate") || lower.includes("limit")
        ? "RATE_LIMITED"
        : lower.includes("api key")
          ? "AUTH_CONFIG_MISSING"
          : "UPSTREAM_UNAVAILABLE";
    throw new AppError(code, parsed.data.error);
  }
  const params = parsed.data.search_parameters;
  if (
    (parsed.data.search_metadata?.status &&
      parsed.data.search_metadata.status !== "Success") ||
    (params?.gl &&
      params.gl.toLowerCase() !== getIsoCountryCode(input.locationCode)) ||
    (params?.hl &&
      params.hl.toLowerCase() !== input.languageCode.toLowerCase()) ||
    (params?.device && params.device !== input.device)
  ) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "نتایج طبیعی گوگل قابل تأیید نبود. رتبهٔ تازه‌ای ثبت نشد.",
    );
  }
  return parsed.data;
}

function readSerpApiOffset(link: string): number {
  try {
    const offset = new URL(link, SERPAPI_SEARCH_URL).searchParams.get("start");
    return offset && /^\d+$/.test(offset) ? Number(offset) : NaN;
  } catch {
    return NaN;
  }
}

export async function fetchSerpApiOrganicResults(
  key: string,
  input: Pick<
    RankCheckInput,
    "keyword" | "locationCode" | "languageCode" | "depth"
  > & { onRelated?: (entries: unknown) => void },
  recordSearch: () => Promise<void>,
) {
  const items = [];
  let start = 0;
  for (let page = 0; page < Math.ceil(input.depth / PAGE_SIZE); page++) {
    const response = await fetchPage(
      key,
      {
        ...input,
        device: "desktop",
        locationName:
          input.locationCode === IRAN_LOCATION_CODE
            ? TEHRAN_LOCATION_NAME
            : undefined,
      },
      start,
    );
    await recordSearch();
    if (page === 0) input.onRelated?.(response.related_searches);
    const organic = response.organic_results ?? [];
    for (const item of organic) {
      const rank = start + item.position;
      if (rank > input.depth || !/^https?:\/\//i.test(item.link)) continue;
      let domain: string;
      try {
        domain = new URL(item.link).hostname;
      } catch {
        continue;
      }
      items.push({
        rank,
        title: item.title ?? "",
        url: item.link,
        domain,
        description: typeof item.snippet === "string" ? item.snippet : "",
        etv: null,
        estimatedPaidTrafficCost: null,
        referringDomains: null,
        backlinks: null,
        isNew: false,
        rankChange: null,
      });
    }
    const next =
      response.serpapi_pagination?.next ||
      response.serpapi_pagination?.next_link;
    if (!next) break;
    const nextStart = readSerpApiOffset(next);
    if (
      !Number.isSafeInteger(nextStart) ||
      nextStart <= start ||
      nextStart >= input.depth
    )
      break;
    start = nextStart;
  }
  return items;
}

export async function fetchSerpApiRankCheck(
  apiKey: string,
  input: RankCheckInput,
): Promise<{ data: RankCheckResult; searchesUsed: number }> {
  const maxPages = Math.max(
    1,
    Math.min(10, Math.ceil(input.depth / PAGE_SIZE)),
  );
  const features = new Set<string>();
  const seenPages = new Set<string>();
  const observed: OrganicHit[] = [];
  let searchesUsed = 0;
  let start = 0;
  let estimatedMetrics = { searchVolume: 10, keywordDifficulty: 10, cpc: 0.05 };

  for (let page = 0; page < maxPages; page++) {
    let response: SerpApiResponse;
    try {
      response = await fetchPage(apiKey, input, start);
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

    // Missing or mismatched results cannot establish that the domain was absent.
    if (
      !response.organic_results?.length ||
      response.organic_results.some(
        ({ link }) => !/^https?:\/\//i.test(link) || !normalizedHostname(link),
      )
    ) {
      throw new RankProviderRequestError(
        "UPSTREAM_UNAVAILABLE",
        "نتایج طبیعی گوگل قابل تأیید نبود. رتبهٔ تازه‌ای ثبت نشد.",
        searchesUsed,
      );
    }
    searchesUsed += 1;
    for (const feature of collectSerpFeatures(response)) features.add(feature);
    if (page === 0) estimatedMetrics = estimateSerpMetrics(response, input);
    const organic = response.organic_results.map(
      ({ link, position, title }) => ({
        title,
        url: canonicalResultUrl(link),
        position: start + position,
      }),
    );
    const signature = JSON.stringify(organic.map(({ url }) => url));
    if (seenPages.has(signature)) {
      throw new RankProviderRequestError(
        "UPSTREAM_UNAVAILABLE",
        "سرویس رتبه‌یابی همان صفحهٔ نتایج را دوباره برگرداند. بررسی تا عمق انتخابی کامل نشد.",
        searchesUsed,
      );
    }
    seenPages.add(signature);
    observed.push(...organic);

    const match = organic.find(
      (item) =>
        item.position <= input.depth &&
        matchesDomain(item.url, input.targetDomain),
    );
    if (match) {
      return {
        data: {
          keywordId: input.keywordId,
          keyword: input.keyword,
          position: match.position,
          url: match.url,
          organic: observed,
          provider: "serpapi",
          serpFeatures: [...features],
          estimatedSearchVolume: estimatedMetrics.searchVolume,
          estimatedKeywordDifficulty: estimatedMetrics.keywordDifficulty,
          estimatedCpc: estimatedMetrics.cpc,
        },
        searchesUsed,
      };
    }

    const pagination = response.serpapi_pagination;
    const next = pagination?.next || pagination?.next_link;
    if (organic.some((item) => item.position >= input.depth)) break;
    if (!next && (pagination || organic.length < PAGE_SIZE)) {
      throw new RankProviderRequestError(
        "UPSTREAM_UNAVAILABLE",
        "نتایج گوگل تا عمق انتخابی در دسترس نبود. رتبهٔ تازه‌ای ثبت نشد.",
        searchesUsed,
      );
    }

    // Keep every search parameter and the fixed API host. The next link supplies only the offset.
    const nextStart = next ? readSerpApiOffset(next) : start + PAGE_SIZE;
    if (!Number.isSafeInteger(nextStart) || nextStart <= start) {
      throw new RankProviderRequestError(
        "UPSTREAM_UNAVAILABLE",
        "ادامهٔ نتایج گوگل از سرویس رتبه‌یابی دریافت نشد. بررسی تا عمق انتخابی کامل نشد.",
        searchesUsed,
      );
    }
    if (nextStart >= input.depth) break;
    if (page + 1 === maxPages) {
      throw new RankProviderRequestError(
        "UPSTREAM_UNAVAILABLE",
        "تعداد درخواست‌های این بررسی برای پوشش عمق انتخابی کافی نبود. رتبهٔ تازه‌ای ثبت نشد.",
        searchesUsed,
      );
    }
    start = nextStart;
  }

  return {
    data: {
      keywordId: input.keywordId,
      keyword: input.keyword,
      position: null,
      url: null,
      organic: observed,
      provider: "serpapi",
      serpFeatures: [...features],
      estimatedSearchVolume: estimatedMetrics.searchVolume,
      estimatedKeywordDifficulty: estimatedMetrics.keywordDifficulty,
      estimatedCpc: estimatedMetrics.cpc,
    },
    searchesUsed,
  };
}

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

async function trackRankUsage(input: {
  holdId?: string;
  customer: BillingCustomerContext;
  customerId: string;
  monthlyRemaining: number;
  searchesUsed: number;
  provider: "iran-playwright" | "scrapingdog" | "serpapi";
}) {
  if (input.searchesUsed <= 0) return;
  await trackUsageCreditSpend({
    customer: input.customer,
    customerId: input.customerId,
    ...(input.holdId ? { holdId: input.holdId } : {}),
    creditFeature: "rank_tracking",
    costUsd: input.searchesUsed * SERPAPI_SEARCH_COST_USD,
    monthlyRemaining: input.monthlyRemaining,
    properties: {
      provider: input.provider,
      searches: input.searchesUsed,
      fromCache: false,
    },
  });
}

export function createSerpApiRankClient(customer: BillingCustomerContext) {
  // Only for this client/run. A later manual check must try the primary again
  // after its billing is restored.
  let iranFallback: Awaited<ReturnType<typeof getIranSerpConfig>> | undefined;
  return {
    rankCheck: async (input: RankCheckInput): Promise<RankCheckResult> => {
      const isIran = getIsoCountryCode(input.locationCode) === "ir";
      let source =
        isIran && iranFallback
          ? { provider: "iran-playwright" as const, ...iranFallback }
          : await resolveVercelRankProvider(input.locationCode);
      if (source.provider === "dataforseo") {
        try {
          return await createDataforseoClient(customer).serp.rankCheck(input);
        } catch (error) {
          // A transport-level payment rejection, before a task/result. Never
          // replay ambiguous network, metered task, or OpenSEO wallet errors.
          if (error instanceof TypeError && error.message === "fetch failed") {
            throw new AppError(
              "UPSTREAM_UNAVAILABLE",
              "اتصال به DataForSEO برقرار نشد. برای جلوگیری از هزینهٔ تکراری، این درخواست به سرویس دیگری فرستاده نشد.",
            );
          }
          if (
            !(error instanceof AppError) ||
            error.details?.provider !== "dataforseo" ||
            error.details?.providerStatus !== "402"
          )
            throw error;
          if (!isIran)
            throw new AppError(
              "UPSTREAM_UNAVAILABLE",
              RANK_PROVIDER_PAYMENT_MESSAGE,
            );
          try {
            iranFallback = await getIranSerpConfig();
          } catch (setupError) {
            if (
              !(setupError instanceof AppError) ||
              setupError.code !== "AUTH_CONFIG_MISSING"
            )
              throw setupError;
            throw new AppError(
              "UPSTREAM_UNAVAILABLE",
              RANK_PROVIDER_PAYMENT_MESSAGE,
            );
          }
          source = { provider: "iran-playwright", ...iranFallback };
        }
      }
      const provider = source.provider;
      const fetchRank = () =>
        source.provider === "iran-playwright"
          ? fetchIranPlaywrightRankCheck(source.endpoint, source.secret, input)
          : source.provider === "scrapingdog"
            ? fetchScrapingDogRankCheck(source.key, input)
            : fetchSerpApiRankCheck(source.key, input);

      if (!(await isHostedServerAuthMode())) {
        return (await fetchRank()).data;
      }

      const billingCustomer = await getOrCreateOrganizationCustomer(customer);
      const { monthlyRemaining } = await assertUsageCreditsAvailable(
        billingCustomer.id,
        customer,
      );

      const { calculateUsageCharge } =
        await import("@/server/billing/usage-cost");
      const maxCost = calculateUsageCharge(
        Math.max(1, Math.min(10, Math.ceil(input.depth / PAGE_SIZE))) *
          SERPAPI_SEARCH_COST_USD,
      ).credits;
      const holdId =
        monthlyRemaining === Number.MAX_SAFE_INTEGER
          ? undefined
          : await hold(
              customer,
              maxCost,
              input.runId
                ? JSON.stringify([input.runId, input.keywordId, input.device])
                : crypto.randomUUID(),
            );
      try {
        const result = await fetchRank();
        await trackRankUsage({
          holdId,
          customer,
          customerId: billingCustomer.id,
          monthlyRemaining,
          searchesUsed: result.searchesUsed,
          provider,
        });
        return result.data;
      } catch (error) {
        if (error instanceof RankProviderRequestError) {
          await trackRankUsage({
            holdId,
            customer,
            customerId: billingCustomer.id,
            monthlyRemaining,
            searchesUsed: error.searchesUsed,
            provider,
          });
        }
        throw error;
      } finally {
        if (holdId)
          await release(holdId).catch(() =>
            console.warn("Credit hold will expire automatically"),
          );
      }
    },
  } as const;
}

export type SerpApiRankClient = ReturnType<typeof createSerpApiRankClient>;
