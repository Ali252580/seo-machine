import { noteBalance, backupSlot } from "@/server/lib/serpapi/availability";
import { serpApiBackups } from "@/server/lib/serpapi/backup-keys";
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
    requires?: string;
    slot?: string;
    backupKey?: string;
    uses: string;
    unit: "usd" | "search" | "credit";
    scope: string;
    read?: (key: string, signal: AbortSignal) => Promise<Usage>;
  }[] = [
    {
      name: "DataForSEO",
      env: "DATAFORSEO_API_KEY",
      uses: "تحقیق کلمات، نتایج گوگل، بک‌لینک و تحلیل دامنه",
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
      uses: "ردیابی رتبه و مسیر جایگزین تحلیل نتایج گوگل",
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
      uses: "ردیابی رتبه در بازارهای پشتیبانی‌شده",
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
      uses: "ابزارهای جانبی خارج از نگارش مقاله",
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
      uses: "نگارش و دستیار سئو",
      unit: "usd",
      scope: "ماندهٔ حساب در دسترس نیست",
    },
    {
      name: "سرویس ایران",
      env: "IRAN_SERP_API_URL",
      uses: "ردیابی رتبهٔ گوگل ایران",
      requires: "IRAN_SERP_API_SECRET",
      unit: "credit",
      scope: "هزینهٔ زیرساخت در صورتحساب سرور",
    },
  ];

  providers.push(
    {
      name: "OpenAI",
      env: "OPENAI_API_KEY",
      uses: "حافظهٔ معنایی پروژه، نگارش، جست‌وجوی منابع، تصویر، طرح مقاله و دستیار سئو",
      unit: "usd",
      scope: "هزینهٔ ثبت‌شده در دفتر مصرف",
    },
    {
      name: "Google OAuth",
      env: "GOOGLE_CLIENT_ID",
      requires: "GOOGLE_CLIENT_SECRET",
      uses: "ورود و اتصال سرچ کنسول و آنالیتیکس",
      unit: "credit",
      scope: "اتصال حساب گوگل",
    },
    {
      name: "Zarinpal",
      env: "ZARINPAL_MERCHANT_ID",
      uses: "پرداخت ریالی",
      unit: "credit",
      scope: "گزارش پرداخت‌ها",
    },
    {
      name: "NextPay",
      env: "NEXTPAY_API_KEY",
      requires: "BILLING_IRT_PER_USD",
      uses: "پرداخت ریالی",
      unit: "credit",
      scope: "گزارش پرداخت‌ها",
    },
    {
      name: "TronGrid",
      env: "TRONGRID_API_KEY",
      uses: "تأیید پرداخت تتر",
      unit: "credit",
      scope: "گزارش پرداخت‌ها",
    },
    {
      name: "Loops",
      env: "LOOPS_API_KEY",
      uses: "ایمیل و همگام‌سازی مخاطبان",
      unit: "credit",
      scope: "حساب سرویس",
    },
    {
      name: "Dub",
      env: "DUB_API_KEY",
      uses: "لینک‌های ارجاع",
      unit: "credit",
      scope: "حساب سرویس",
    },
  );

  const primary = (await getOptionalEnvValue("SERPAPI_API_KEY"))?.trim() ?? "";
  const backups = await serpApiBackups(primary);
  const index = providers.findIndex((row) => row.env === "SERPAPI_API_KEY");
  const serp = providers[index];
  providers.splice(
    index + 1,
    0,
    ...backups.map((backupKey, i) => ({
      ...serp,
      slot: backupSlot(i),
      backupKey,
      name: "SerpApi · پشتیبان " + (i + 1).toLocaleString("fa-IR"),
      env: "SERPAPI_FALLBACK_KEYS",
      uses: "فقط پس از پایان سهمیهٔ جست‌وجوی کلید قبلی",
    })),
  );
  return Promise.all(
    providers.map(
      async ({
        name,
        env,
        slot,
        requires,
        uses,
        unit,
        scope,
        read,
        backupKey,
      }) => {
        const row = {
          name,
          uses,
          keys: requires ? [env, requires] : [env],
          unit,
          scope,
        };
        try {
          const key = backupKey ?? (await getOptionalEnvValue(env))?.trim();
          if (
            !key ||
            (requires && !(await getOptionalEnvValue(requires))?.trim())
          )
            return { ...row, status: "unconfigured" as const };
          if (!read) return { ...row, status: "unsupported" as const };
          const { used, remaining } = await read(
            key,
            AbortSignal.timeout(6000),
          );
          noteBalance(slot ?? env, remaining);
          if (!Number.isFinite(used) && !Number.isFinite(remaining))
            return { ...row, status: "unavailable" as const };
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
      },
    ),
  );
}
