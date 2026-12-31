import { resolveVercelRankProvider } from "./rank-provider";
import { getIranSerpConfig } from "./iran-playwright-client";
import {
  RANK_PROVIDER_PAYMENT_MESSAGE,
  SERPAPI_SEARCH_COST_USD,
} from "@/shared/rank-tracking";
import {
  type BillingCustomerContext,
  hold,
  release,
  assertUsageCreditsAvailable,
  getOrCreateOrganizationCustomer,
  trackUsageCreditSpend,
} from "@/server/billing/subscription";
import { AppError } from "@/server/lib/errors";
import { createDataforseoClient } from "@/server/lib/dataforseo/client";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import {
  PAGE_SIZE,
  type RankCheckResult,
  type RankCheckInput,
  RankProviderRequestError,
} from "./rank-results";
import { fetchSerpApiRankCheck } from "./serpapi-search";
import {
  fetchScrapingDogRankCheck,
  fetchIranPlaywrightRankCheck,
} from "./alternate-ranks";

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
          await release(holdId, customer).catch(() =>
            console.warn("Credit hold will expire automatically"),
          );
      }
    },
  } as const;
}

export { estimateSerpMetrics } from "./rank-results";
export {
  fetchSerpApiRankCheck,
  fetchSerpApiOrganicResults,
} from "./serpapi-search";
export {
  fetchIranPlaywrightRankCheck,
  fetchScrapingDogRankCheck,
} from "./alternate-ranks";
