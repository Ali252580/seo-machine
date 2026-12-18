import type { EnrichedKeyword } from "./helpers";
import {
  buildCacheKey,
  CACHE_TTL,
  getCached,
  setCached,
} from "@/server/lib/r2-cache";
import { phraseKey, matchesIranTopic } from "@/shared/iranKeywordResearch";
import {
  getIsoCountryCode,
  getLanguageCode,
  isSupportedLocationCode,
  DEFAULT_LOCATION_CODE,
} from "@/shared/keyword-locations";
import { fetchGoogleSuggestRows } from "./google-suggest";

type Market = {
  projectId: string;
  locationCode?: number | null;
  languageCode?: string | null;
};

// Only public search phrases are cached. Page matches and editorial decisions
// depend on the current project's inventory and are always recomputed.
export async function projectSuggestions(
  input: Market,
  keyword: string,
): Promise<string[]> {
  const seed = phraseKey(keyword);
  if (!input.projectId || !safePhrase(seed)) return [];
  const code = input.locationCode ?? DEFAULT_LOCATION_CODE;
  if (!isSupportedLocationCode(code)) return [];
  const market = {
    gl: getIsoCountryCode(code),
    hl: input.languageCode?.trim() || getLanguageCode(code),
  };
  const key = await buildCacheKey("project-google-suggest-v1", {
    projectId: input.projectId,
    ...market,
    seed,
  });
  let cached: unknown;
  try {
    cached = await getCached(key);
  } catch {
    /* Continue with a live lookup. */
  }
  const valid = (value: unknown): value is string =>
    typeof value === "string" &&
    safePhrase(value) &&
    matchesIranTopic(seed, value);
  if (
    Array.isArray(cached) &&
    cached.length &&
    cached.length <= 80 &&
    cached.every(valid)
  )
    return cached;
  const rows = await fetchGoogleSuggestRows(seed, 80, fetch, market);
  const phrases = rows
    .filter((row) => row.fromGoogleSuggest)
    .map((row) => row.keyword)
    .filter(valid);
  if (phrases.length) {
    try {
      await setCached(key, phrases, CACHE_TTL.researchResult);
    } catch {
      /* Optional cache. */
    }
  }
  return phrases;
}

function safePhrase(value: string) {
  return (
    value.length >= 2 &&
    value.length <= 100 &&
    !/[<>{}@\r\n]|https?:|www\.|(?:\d[\s-]*){9}/iu.test(value)
  );
}
export async function researchSuggestions(
  input: Market & { resultLimit: number },
  seed: string,
): Promise<EnrichedKeyword[]> {
  const phrases = await projectSuggestions(input, seed);
  return phrases.slice(0, input.resultLimit).map((keyword) => ({
    keyword,
    fromGoogleSuggest: true,
    searchVolume: null,
    trend: [],
    cpc: null,
    competition: null,
    keywordDifficulty: null,
    intent: "unknown",
  }));
}
