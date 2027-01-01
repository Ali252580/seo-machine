import {
  reservation,
  inReservation,
  withRunCredits,
  runCredits,
  markProviderRequest,
} from "@/server/billing/runCredits";
import { hold, release } from "@/server/billing/subscription";
import { waitUntil } from "cloudflare:workers";
import {
  SERP_ANALYSIS_DEPTH,
  type SerpLiveItem,
} from "@/server/lib/dataforseo";
import { buildCacheKey, getCached, setCached } from "@/server/lib/r2-cache";
import type { SerpResultItem } from "@/types/keywords";
import { z } from "zod";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { createDataforseoClient } from "@/server/lib/dataforseo";
import { AppError } from "@/server/lib/errors";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import { fetchSerpApiOrganicResults } from "@/server/lib/serpapi/rank-tracking";
import { calculateUsageCharge } from "@/server/billing/usage-cost";
import { SERPAPI_SEARCH_COST_USD } from "@/shared/rank-tracking";
import { IRAN_LOCATION_CODE } from "@/shared/keyword-locations";
import {
  assertUsageCreditsAvailable,
  getOrCreateOrganizationCustomer,
  trackUsageCreditSpend,
} from "@/server/billing/subscription";
import { relatedQueries } from "./related-queries";
import { normalizeKeyword } from "./helpers";

const SERP_CACHE_TTL_SECONDS = 12 * 60 * 60;

type SerpAnalysisReason = "no_organic_results";

type SerpAnalysisResult = {
  requestedKeyword: string;
  items: SerpResultItem[];
  relatedSearches?: string[];
  /** SERP depth this snapshot was crawled at — how deep the results go. */
  depth: number;
  reason?: SerpAnalysisReason;
};

const serpResultItemSchema = z.object({
  rank: z.number().int(),
  title: z.string(),
  url: z.string(),
  domain: z.string(),
  description: z.string(),
  etv: z.number().nullable(),
  estimatedPaidTrafficCost: z.number().nullable(),
  referringDomains: z.number().nullable(),
  backlinks: z.number().nullable(),
  isNew: z.boolean(),
  rankChange: z.number().nullable(),
});

const serpCacheSchema = z.object({
  requestedKeyword: z.string(),
  items: z.array(serpResultItemSchema),
  relatedSearches: z.array(z.string().max(100)).max(24).optional(),
  // Entries written before depth was tracked don't say how deep they went, so
  // they're treated as the shallow floor: worst case a user re-buys a deeper
  // crawl once, rather than being shown 20 results as if they were 100.
  depth: z.number().int().default(SERP_ANALYSIS_DEPTH),
  reason: z.enum(["no_organic_results"]).optional(),
});

function mapOrganicSerpItems(items: SerpLiveItem[]): SerpResultItem[] {
  return items
    .filter((item) => item.type === "organic")
    .map((item) => ({
      rank: item.rank_group ?? item.rank_absolute ?? 0,
      title: item.title ?? "",
      url: item.url ?? "",
      domain: item.domain ?? "",
      description: item.description ?? "",
      etv: item.etv ?? null,
      estimatedPaidTrafficCost: item.estimated_paid_traffic_cost ?? null,
      referringDomains: item.backlinks_info?.referring_domains ?? null,
      backlinks: item.backlinks_info?.backlinks ?? null,
      isNew: false,
      rankChange: null,
    }));
}

const activeSearches = new Map<string, Promise<SerpAnalysisResult>>();
function getSerpLiveAnalysis(...args: Parameters<typeof research>) {
  const [i, c] = args;
  const key = JSON.stringify([
    c.organizationId,
    c.userId,
    i.projectId,
    i.locationCode,
    i.languageCode,
    normalizeKeyword(i.keyword),
    i.depth,
    reservation(c)?.id,
  ]);
  const active = activeSearches.get(key);
  if (active) return active;
  const task = research(...args).finally(() => activeSearches.delete(key));
  activeSearches.set(key, task);
  return task;
}
async function research(
  input: {
    projectId: string;
    keyword: string;
    locationCode: number;
    languageCode: string;
    depth: number;
  },
  billingCustomer: BillingCustomerContext,
): Promise<SerpAnalysisResult> {
  const keyword = normalizeKeyword(input.keyword);
  const { depth } = input;

  const cacheKey = await buildCacheKey("serp:analysis:v2", {
    ...(input.locationCode === IRAN_LOCATION_CODE
      ? { routing: "iran-tehran-v3" }
      : {}),
    organizationId: billingCustomer.organizationId,
    projectId: input.projectId,
    keyword,
    locationCode: input.locationCode,
    languageCode: input.languageCode,
  });

  // Depth lives in the cached value, not the key: DataForSEO has no offset, so
  // a deeper crawl re-fetches the head too. A depth-100 snapshot therefore also
  // answers depth-20 requests, and a deeper request replaces the entry rather
  // than appending to it.
  const cachedRaw = await getCached(cacheKey);
  const cached = serpCacheSchema.safeParse(cachedRaw);
  if (cached.success && cached.data.depth >= depth) {
    return cached.data;
  }

  const search = { ...input, keyword };
  const related: unknown[] = [];
  const live = await getLiveGoogleResults(
    search,
    billingCustomer,
    (entries) => {
      if (isSearchList(entries)) related.push(...entries);
    },
  );
  for (const item of live) {
    if (
      item.type === "related_searches" &&
      (item.page == null || item.page === 1) &&
      isSearchList(item.items)
    )
      related.push(...item.items);
  }
  const items = mapOrganicSerpItems(live);
  const relatedSearches = relatedQueries(keyword, related);
  const result: SerpAnalysisResult = {
    requestedKeyword: keyword,
    relatedSearches,
    items,
    depth,
  };
  if (items.length === 0) result.reason = "no_organic_results";
  if (items.length === 0 && cached.success && cached.data.items.length > 0)
    return result;
  waitUntil(
    setCached(cacheKey, result, SERP_CACHE_TTL_SECONDS).catch((error) => {
      console.error("keywords.serp.cache-write failed:", error);
    }),
  );
  return result;
}

export async function getLiveGoogleResults(
  ...args: Parameters<typeof requestLive>
) {
  const [input, c] = args;
  const cap =
    Math.max(1, Math.ceil(input.depth / 10)) *
    calculateUsageCharge(SERPAPI_SEARCH_COST_USD).credits;
  const existing = reservation(c);
  if (existing) {
    if (existing.cap - (runCredits() ?? 0) < cap)
      throw new AppError("INSUFFICIENT_CREDITS");
    return requestLive(...args);
  }
  if (!(await isHostedServerAuthMode())) return requestLive(...args);
  const { monthlyRemaining } = await assertUsageCreditsAvailable(
    c.organizationId,
    c,
  );
  if (monthlyRemaining === Number.MAX_SAFE_INTEGER) return requestLive(...args);
  if (monthlyRemaining < cap) throw new AppError("INSUFFICIENT_CREDITS");
  const id = crypto.randomUUID();
  await hold(c, cap, id);
  let ambiguous = false;
  try {
    return await withRunCredits(() =>
      inReservation({ id, customer: c, cap, seq: 0 }, () =>
        requestLive(...args),
      ),
    );
  } catch (e) {
    ambiguous =
      e instanceof TypeError ||
      !(e instanceof AppError) ||
      (["UPSTREAM_UNAVAILABLE", "INTERNAL_ERROR", "RATE_LIMITED"].includes(
        e.code,
      ) &&
        !definitelyRejected(e));
    if (ambiguous) console.warn("[research] receipt needs review", id);
    throw e;
  } finally {
    if (!ambiguous) await release(id, c);
  }
}
function definitelyRejected(error: unknown) {
  return (
    (error instanceof AppError &&
      (["401", "402", "403", "429"].includes(
        String(error.details?.providerStatus),
      ) ||
        ["AUTH_CONFIG_MISSING", "DATAFORSEO_AUTH_FAILED"].includes(
          error.code,
        ))) ||
    (error instanceof Error &&
      error.message ===
        "Missing required environment variable: DATAFORSEO_API_KEY")
  );
}
async function requestLive(
  search: {
    keyword: string;
    locationCode: number;
    languageCode: string;
    depth: number;
  },
  billingCustomer: BillingCustomerContext,
  onRelated?: (entries: unknown) => void,
): Promise<SerpLiveItem[]> {
  if (search.locationCode === IRAN_LOCATION_CODE) {
    const key = (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim();
    if (key) return getSerpApiResults(key, search, billingCustomer, onRelated);
  }
  try {
    markProviderRequest();
    return await createDataforseoClient(billingCustomer).serp.live(search);
  } catch (error) {
    const canRetry = definitelyRejected(error);
    if (!canRetry) throw error;
    const key = (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim();
    if (!key) throw error;
    return getSerpApiResults(key, search, billingCustomer, onRelated);
  }
}

async function getSerpApiResults(
  key: string,
  search: Parameters<typeof getLiveGoogleResults>[0],
  billingCustomer: BillingCustomerContext,
  onRelated?: (entries: unknown) => void,
): Promise<SerpLiveItem[]> {
  const customer = (await isHostedServerAuthMode())
    ? await getOrCreateOrganizationCustomer(billingCustomer)
    : null;
  let monthlyRemaining = 0;
  if (customer) {
    ({ monthlyRemaining } = await assertUsageCreditsAvailable(
      customer.id,
      billingCustomer,
    ));
  }
  // Charging after a successful response is too late to protect the provider quota.
  // Cache hits return before this check, so they remain usable at low balance.
  if (
    customer &&
    monthlyRemaining < calculateUsageCharge(SERPAPI_SEARCH_COST_USD).credits
  )
    throw new AppError("INSUFFICIENT_CREDITS");
  markProviderRequest();
  const items = await fetchSerpApiOrganicResults(
    key,
    { ...search, onRelated },
    async () => {
      if (!customer) return;
      const charged = await trackUsageCreditSpend({
        customer: billingCustomer,
        customerId: customer.id,
        creditFeature: "keyword_research",
        costUsd: SERPAPI_SEARCH_COST_USD,
        monthlyRemaining,
        properties: { provider: "serpapi", searches: 1 },
      });
      monthlyRemaining -= charged.monthlyCredits + charged.topupCredits;
    },
  );
  return items.map(({ rank, title, url, domain, description }) => ({
    type: "organic",
    rank_group: rank,
    rank_absolute: rank,
    title,
    url,
    domain,
    description,
  }));
}

export const getSerpAnalysis = getSerpLiveAnalysis;

function isSearchList(value: unknown): value is unknown[] {
  return Array.isArray(value);
}
