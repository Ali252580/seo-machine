import { fetchUserData } from "@/server/lib/dataforseo/appendix";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

type Usage = { used?: number; remaining?: number };

async function readAccount<T>(
  url: URL,
  signal: AbortSignal,
  headers?: HeadersInit,
): Promise<T> {
  const response = await fetch(url, { signal, headers, redirect: "error" });
  if (!response.ok) throw new Error("Provider account request failed");
  return (await response.json()) as T;
}

function accountUrl(base: string, key: string) {
  const url = new URL(base);
  url.searchParams.set("api_key", key);
  return url;
}

export async function getProviderBalances() {
  const providers: {
    name: string;
    env: string;
    unit: "usd" | "search" | "credit";
    scope: string;
    read?: (key: string, signal: AbortSignal) => Promise<Usage>;
  }[] = [
    {
      name: "DataForSEO",
      env: "DATAFORSEO_API_KEY",
      unit: "usd",
      scope: "کل حساب",
      read: async (_key, signal) => {
        const money = (await fetchUserData(signal))?.money;
        const remaining = money?.balance ?? undefined;
        const used =
          money?.total != null && remaining != null
            ? money.total - remaining
            : undefined;
        return { used, remaining };
      },
    },
    {
      name: "SerpApi",
      env: "SERPAPI_API_KEY",
      unit: "search",
      scope: "مصرف این ماه",
      read: async (key, signal) => {
        const data = await readAccount<{
          this_month_usage?: number;
          total_searches_left?: number;
        }>(accountUrl("https://serpapi.com/account.json", key), signal);
        return {
          used: data.this_month_usage,
          remaining: data.total_searches_left,
        };
      },
    },
    {
      name: "Scrapingdog",
      env: "SCRAPINGDOG_API_KEY",
      unit: "credit",
      scope: "دورهٔ اشتراک",
      read: async (key, signal) => {
        const data = await readAccount<{
          requestUsed?: number;
          requestLimit?: number;
          remainingApiCredits?: number;
        }>(accountUrl("https://api.scrapingdog.com/account", key), signal);
        return {
          used: data.requestUsed,
          remaining:
            data.remainingApiCredits ??
            (typeof data.requestLimit === "number" &&
            typeof data.requestUsed === "number"
              ? data.requestLimit - data.requestUsed
              : undefined),
        };
      },
    },
    {
      name: "OpenRouter",
      env: "OPENROUTER_API_KEY",
      unit: "usd",
      scope: "مصرف کلید / ماندهٔ سقف کلید",
      read: async (key, signal) => {
        const { data } = await readAccount<{
          data?: { usage?: number; limit_remaining?: number | null };
        }>(new URL("https://openrouter.ai/api/v1/key"), signal, {
          Authorization: `Bearer ${key}`,
        });
        return {
          used: data?.usage,
          remaining: data?.limit_remaining ?? undefined,
        };
      },
    },
    {
      name: "APINEX",
      env: "APINEX_API_KEY",
      unit: "usd",
      scope: "ماندهٔ حساب در دسترس نیست",
    },
    {
      name: "سرویس ایران",
      env: "IRAN_SERP_API_URL",
      unit: "credit",
      scope: "هزینهٔ زیرساخت در صورتحساب سرور",
    },
  ];

  return Promise.all(
    providers.map(async ({ name, env, unit, scope, read }) => {
      const row = { name, unit, scope };
      try {
        const key = (await getOptionalEnvValue(env))?.trim();
        if (!key) return { ...row, status: "unconfigured" as const };
        if (!read) return { ...row, status: "unsupported" as const };
        const { used, remaining } = await read(key, AbortSignal.timeout(6000));
        return {
          ...row,
          status: "available" as const,
          used:
            typeof used === "number" && Number.isFinite(used)
              ? used
              : undefined,
          remaining:
            typeof remaining === "number" && Number.isFinite(remaining)
              ? remaining
              : undefined,
        };
      } catch {
        return { ...row, status: "unavailable" as const };
      }
    }),
  );
}
