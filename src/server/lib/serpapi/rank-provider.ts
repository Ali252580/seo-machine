import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { AppError } from "@/server/lib/errors";
import { available, backupSlot } from "./availability";
import { serpApiBackups } from "./backup-keys";
import {
  isSupportedLocationCode,
  getIsoCountryCode,
} from "@/shared/keyword-locations";
import { resolveIranRankProvider } from "./iran-playwright-client";

/** Server-only. Callers reporting setup to the client must return only the provider name. */
export async function resolveVercelRankProvider(locationCode: number) {
  if (!isSupportedLocationCode(locationCode))
    throw new AppError("VALIDATION_ERROR", "کشور انتخاب‌شده پشتیبانی نمی‌شود.");
  async function serpKey() {
    const primary = (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim();
    if (!primary || available("SERPAPI_API_KEY")) return primary;
    return (await serpApiBackups(primary)).some((_, i) =>
      available(backupSlot(i)),
    )
      ? primary
      : undefined;
  }
  if (getIsoCountryCode(locationCode) === "ir") {
    const key = await serpKey();
    return key
      ? ({ provider: "serpapi", key } as const)
      : resolveIranRankProvider();
  }
  const dog = (await getOptionalEnvValue("SCRAPINGDOG_API_KEY"))?.trim();
  if (dog && available("SCRAPINGDOG_API_KEY"))
    return { provider: "scrapingdog", key: dog } as const;
  const serp = await serpKey();
  if (serp) return { provider: "serpapi", key: serp } as const;
  if (
    available("DATAFORSEO_API_KEY") &&
    (await getOptionalEnvValue("DATAFORSEO_API_KEY"))?.trim()
  )
    return { provider: "dataforseo" } as const;
  throw new AppError(
    "AUTH_CONFIG_MISSING",
    "برای دریافت رتبه، دسترسی یکی از سرویس‌های DataForSEO، SerpApi یا Scrapingdog را در سرور تنظیم کنید.",
  );
}
