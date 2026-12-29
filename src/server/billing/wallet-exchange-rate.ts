import { z } from "zod";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

import { sql } from "drizzle-orm";
import { AppError } from "@/server/lib/errors";
import type { RateSource } from "@/shared/wallet";

type Quote = { rials: number | null; source: RateSource; asOf: string | null };
const missing: Quote = { rials: null, source: "unavailable", asOf: null };
function valid(n: number) {
  return Number.isSafeInteger(n) && n > 0 && n <= 1_000_000_000;
}
export function configuredRials(toman?: string) {
  const n = Number(toman);
  return Number.isSafeInteger(n) && valid(n * 10) ? n * 10 : null;
}
export async function readNobitex(timeout = 8000) {
  const response = await fetch(
    "https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls",
    {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeout),
    },
  );
  if (!response.ok) throw new AppError("UPSTREAM_UNAVAILABLE");
  const result = z
    .object({
      status: z.string().optional(),
      stats: z
        .object({
          "usdt-rls": z.object({
            latest: z.union([z.string(), z.number()]),
            isClosed: z.boolean(),
          }),
        })
        .optional(),
    })
    .catch({})
    .parse(await response.json());
  const market = result.stats?.["usdt-rls"];
  const rate = Number(market?.latest);
  if (result.status !== "ok" || market?.isClosed !== false || !valid(rate))
    throw new AppError("UPSTREAM_UNAVAILABLE");
  return rate;
}
async function readWallex() {
  const response = await fetch("https://api.wallex.ir/v1/markets", {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(2200),
  });
  if (!response.ok) throw new Error("Market unavailable");
  const body = z
    .object({
      success: z.boolean().optional(),
      result: z
        .object({
          symbols: z.object({
            USDTTMN: z.object({
              stats: z.object({ lastPrice: z.union([z.string(), z.number()]) }),
            }),
          }),
        })
        .optional(),
    })
    .catch({})
    .parse(await response.json());
  const rate = Math.round(
    Number(body.result?.symbols?.USDTTMN?.stats?.lastPrice) * 10,
  );
  if (body.success !== true || !valid(rate)) throw new Error("Invalid market");
  return rate;
}
// This is an indicative wallet value. Payment gateways still verify their own prices.
let cached: Quote | undefined;
let until = 0;
let loading: Promise<Quote> | undefined;
async function marketQuote(): Promise<Quote> {
  if (cached && until > Date.now()) return cached;
  if (loading) return loading;
  loading = (async () => {
    let source: RateSource = "nobitex";
    let rials = await readNobitex(2200).catch(() => null);
    if (!rials) {
      source = "wallex";
      rials = await readWallex().catch(() => null);
    }
    cached = rials
      ? { source, rials, asOf: new Date().toISOString() }
      : missing;
    until = Date.now() + (rials ? 300_000 : 15_000);
    return cached;
  })();
  try {
    return await loading;
  } finally {
    loading = undefined;
  }
}
export async function getWalletQuote(): Promise<Quote> {
  if (process.env.VERCEL === "1") {
    try {
      const { pgDb } = await import("@/db/pg/client");
      const [row] = await pgDb.execute(
        sql`SELECT rials FROM wallet_rate WHERE id=1`,
      );
      if (row?.rials != null && valid(Number(row.rials)))
        return { rials: Number(row.rials), source: "manual", asOf: null };
    } catch {
      return missing;
    }
  }
  const fixed = configuredRials(
    await getOptionalEnvValue("BILLING_IRT_PER_USD"),
  );
  return fixed
    ? { rials: fixed, source: "environment", asOf: null }
    : marketQuote();
}

export async function setWalletRate(
  rials: number | null,
  adminId: string,
  reason: string,
) {
  if (process.env.VERCEL !== "1" || (rials !== null && !valid(rials)))
    throw new AppError("VALIDATION_ERROR");
  const { pgDb } = await import("@/db/pg/client");
  const { adminEvents } = await import("@/db/pg/schema");
  const { event } = await import("./admin-actions");
  await pgDb.transaction(async (tx) => {
    await tx.execute(sql`LOCK TABLE wallet_rate IN SHARE ROW EXCLUSIVE MODE`);
    await tx.insert(adminEvents).values(
      event({
        action: "rate",
        actor: adminId,
        target: "IRR",
        reason,
        previous: sql`coalesce((select cast(rials as text) from wallet_rate where id=1),'auto')`,
        result: String(rials ?? "auto"),
      }),
    );
    await tx.execute(sql`INSERT INTO wallet_rate(id,rials,updated_by) VALUES(1,${rials},${adminId})
 ON CONFLICT(id) DO UPDATE SET rials=EXCLUDED.rials, updated_by=EXCLUDED.updated_by, updated_at=now()`);
  });
}
