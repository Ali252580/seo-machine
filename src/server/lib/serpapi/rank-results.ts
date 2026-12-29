import { type OrganicHit } from "@/server/features/rank-tracking/services/competitionSnapshot";
import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { IRAN_LOCATION_CODE } from "@/shared/keyword-locations";

export const SERPAPI_SEARCH_URL = "https://serpapi.com/search.json";
export const SCRAPINGDOG_SEARCH_URL = "https://api.scrapingdog.com/google";
export const PAGE_SIZE = 10;
export const REQUEST_TIMEOUT_MS = 45_000;
export const TEHRAN_COORDINATES = { lat: "35.69439", lon: "51.42151" } as const;

const organicResultSchema = z
  .object({
    position: z.number().int().positive(),
    link: z.string().min(1),
    title: z.string().optional(),
  })
  .passthrough();

export const responseSchema = z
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

export type SerpApiResponse = z.infer<typeof responseSchema>;

export const scrapingDogResponseSchema = z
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

export type ScrapingDogResponse = z.infer<typeof scrapingDogResponseSchema>;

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

export class RankProviderRequestError extends AppError {
  constructor(
    code: ConstructorParameters<typeof AppError>[0],
    message: string,
    readonly searchesUsed: number,
  ) {
    super(code, message);
    this.name = "RankProviderRequestError";
  }
}

export function normalizedHostname(value: string): string | null {
  try {
    const url = new URL(
      /^https?:\/\//i.test(value) ? value : `https://${value}`,
    );
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function matchesDomain(link: string, targetDomain: string): boolean {
  const hostname = normalizedHostname(link);
  const target = normalizedHostname(targetDomain);
  if (!target) return false;
  return hostname === target || Boolean(hostname?.endsWith("." + target));
}

export function canonicalResultUrl(link: string): string {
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

export function collectSerpFeatures(response: SerpApiResponse): string[] {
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

export function classifyHttpError(
  status: number,
): ConstructorParameters<typeof AppError>[0] {
  if (status === 401 || status === 403) return "AUTH_CONFIG_MISSING";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "UPSTREAM_UNAVAILABLE";
  return "VALIDATION_ERROR";
}
