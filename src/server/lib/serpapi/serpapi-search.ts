import {
  normalizedHostname,
  SERPAPI_SEARCH_URL,
  PAGE_SIZE,
  REQUEST_TIMEOUT_MS,
  TEHRAN_COORDINATES,
  responseSchema,
  type SerpApiResponse,
  type RankCheckResult,
  type RankCheckInput,
  RankProviderRequestError,
  matchesDomain,
  canonicalResultUrl,
  estimateSerpMetrics,
  collectSerpFeatures,
  classifyHttpError,
} from "./rank-results";
import { available, backupSlot, noteBalance } from "./availability";
import { serpApiBackups } from "./backup-keys";
import { type OrganicHit } from "@/server/features/rank-tracking/services/competitionSnapshot";
import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import {
  getIsoCountryCode,
  IRAN_LOCATION_CODE,
  TEHRAN_LOCATION_NAME,
} from "@/shared/keyword-locations";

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
    // Only an explicit empty account permits a backup. Never replay ambiguous failures.
    const managed =
      apiKey === (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim();
    if (!managed) response = await request(apiKey);
    else {
      const keys = [apiKey, ...(await serpApiBackups(apiKey))];
      let last: Response | undefined;
      for (const [i, key] of keys.entries()) {
        const slot = i === 0 ? "SERPAPI_API_KEY" : backupSlot(i - 1);
        if (!available(slot)) continue;
        last = await request(key);
        if (last.status !== 429) break;
        const body = z
          .object({ error: z.string() })
          .safeParse(await last.json().catch(() => null)).data;
        if (
          !body ||
          !/^Your account has run out of searches\b/i.test(body.error)
        )
          break;
        noteBalance(slot, 0);
      }
      if (!last) throw new Error("Search quota exhausted");
      response = last;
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
