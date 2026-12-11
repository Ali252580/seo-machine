import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { AppError } from "@/server/lib/errors";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import { resolveIranRankProvider } from "./iran-playwright-client";

/** Server-only. Callers reporting setup to the client must return only the provider name. */
export async function resolveVercelRankProvider(locationCode: number) {
  if (getIsoCountryCode(locationCode) === "ir") {
    const key = (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim();
    return key
      ? ({ provider: "serpapi", key } as const)
      : resolveIranRankProvider();
  }
  const dog = (await getOptionalEnvValue("SCRAPINGDOG_API_KEY"))?.trim();
  if (dog) return { provider: "scrapingdog", key: dog } as const;
  const serp = (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim();
  if (serp) return { provider: "serpapi", key: serp } as const;
  if ((await getOptionalEnvValue("DATAFORSEO_API_KEY"))?.trim())
    return { provider: "dataforseo" } as const;
  throw new AppError(
    "AUTH_CONFIG_MISSING",
    "برای دریافت رتبه، دسترسی یکی از سرویس‌های DataForSEO، SerpApi یا Scrapingdog را در سرور تنظیم کنید.",
  );
}
