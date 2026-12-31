import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  billingPayments as payments,
  billingCustomerStatus,
} from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { configuredRials, getWalletQuote } from "./wallet-exchange-rate";
import { getRequiredEnvValue } from "@/server/lib/runtime-env";
import {
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
  CREDIT_PACKAGES_USD,
} from "@/shared/billing";
type Gateway = "zarinpal" | "nextpay";
async function pricing(provider: Gateway) {
  if (provider === "nextpay")
    return {
      rials: configuredRials(await getRequiredEnvValue("BILLING_IRT_PER_USD")),
      source: "environment" as const,
    };
  return getWalletQuote();
}
export async function quotePayment(
  organizationId: string,
  amountUsd: number,
  provider: Gateway,
) {
  if (!CREDIT_PACKAGES_USD.some((v) => v === amountUsd))
    throw new AppError("VALIDATION_ERROR");
  const [wallet] = await db
    .select({ id: billingCustomerStatus.organizationId })
    .from(billingCustomerStatus)
    .where(eq(billingCustomerStatus.organizationId, organizationId));
  if (!wallet)
    throw new AppError("VALIDATION_ERROR", "کیف پول نیاز به بررسی دارد.");
  const { rials, source } = await pricing(provider);
  if (!rials) throw new AppError("UPSTREAM_UNAVAILABLE");
  const amountIrt = Math.round((amountUsd * rials) / 10);
  if (
    !Number.isSafeInteger(amountIrt) ||
    amountIrt < 1 ||
    amountIrt > 2147483647
  )
    throw new AppError("VALIDATION_ERROR");
  const row = {
    id: crypto.randomUUID(),
    organizationId,
    provider,
    amountCredits: amountUsd * AUTUMN_SEO_DATA_CREDITS_PER_USD,
    amountIrt,
    rateRials: rials,
    rateSource: source,
    quotedAt: new Date().toISOString(),
    quoteExpiresAt: new Date(Date.now() + 300000).toISOString(),
  };
  await db
    .insert(payments)
    .values({ ...row, status: "quoted", paymentKind: "purchase" });
  return row;
}
export async function claimQuote(
  args: { organizationId: string; amountUsd: number; quoteId: string },
  provider: Gateway,
) {
  const { rials, source } = await pricing(provider);
  if (!rials) throw new AppError("UPSTREAM_UNAVAILABLE");
  const now = new Date().toISOString();
  const [row] = await db
    .update(payments)
    .set({ status: "pending", updatedAt: now })
    .where(
      and(
        eq(payments.id, args.quoteId),
        eq(payments.organizationId, args.organizationId),
        eq(payments.status, "quoted"),
        eq(payments.provider, provider),
        eq(payments.rateRials, rials),
        eq(payments.rateSource, source),
        eq(
          payments.amountCredits,
          args.amountUsd * AUTUMN_SEO_DATA_CREDITS_PER_USD,
        ),
        eq(payments.amountIrt, Math.round((args.amountUsd * rials) / 10)),
        gt(payments.quoteExpiresAt, now),
      ),
    )
    .returning({ id: payments.id, amountIrt: payments.amountIrt });
  if (!row?.amountIrt)
    throw new AppError("VALIDATION_ERROR", "مبلغ را دوباره تأیید کنید.");
  return { id: row.id, amountIrt: row.amountIrt };
}
