import { eq } from "drizzle-orm";
import { db } from "@/db";
import { billingCustomerStatus } from "@/db/schema";
import { configuredRials, getWalletQuote } from "./wallet-exchange-rate";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD } from "@/shared/billing";
export async function getBillingSummary(organizationId: string) {
  const [quote, configuredRate] = await Promise.all([
    getWalletQuote(),
    getOptionalEnvValue("BILLING_IRT_PER_USD"),
  ]);
  const nextPayRate = configuredRials(configuredRate);
  const [status] = await db
    .select({
      balance: billingCustomerStatus.creditBalance,
      isPaying: billingCustomerStatus.isPaying,
    })
    .from(billingCustomerStatus)
    .where(eq(billingCustomerStatus.organizationId, organizationId))
    .limit(1);
  return {
    credits: status?.balance ?? 0,
    walletRialsPerDollar: quote.rials,
    walletQuote: quote,
    nextPayRate,
    balanceUsd: (status?.balance ?? 0) / AUTUMN_SEO_DATA_CREDITS_PER_USD,
    isPaying: (status?.balance ?? 0) > 0,
    zarinpalEnabled: Boolean(await getOptionalEnvValue("ZARINPAL_MERCHANT_ID")),
    nextPayEnabled:
      Boolean(await getOptionalEnvValue("NEXTPAY_API_KEY")) &&
      Boolean(nextPayRate),
    usdtEnabled: Boolean(
      await getOptionalEnvValue("USDT_TRC20_WALLET_ADDRESS"),
    ),
    usdtWallet:
      (await getOptionalEnvValue("USDT_TRC20_WALLET_ADDRESS")) ?? null,
  };
}
