import { sql, eq } from "drizzle-orm";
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
      reserved:
        sql<number>`(select coalesce(sum(amount),0) from spend_holds where org=${organizationId} and expires>${new Date().toISOString()})`.mapWith(
          Number,
        ),
      paid: sql<number>`(select count(*) from billing_payments where organization_id=${organizationId} and status='credited' and (provider!='admin_credit' or payment_kind='manual_cash_received'))`.mapWith(
        Number,
      ),
      name: sql<string>`(select name from organization where id=${organizationId})`,
      plan: billingCustomerStatus.paidPlanId,
      planStatus: billingCustomerStatus.paidPlanStatus,
    })
    .from(billingCustomerStatus)
    .where(eq(billingCustomerStatus.organizationId, organizationId))
    .limit(1);
  return {
    name: status?.name,
    reserved: status?.reserved ?? 0,
    hasEverPaid: Boolean(status?.paid),
    paidSubscriptionActive: Boolean(
      status?.plan &&
      status.plan !== "wallet" &&
      status.planStatus === "active",
    ),
    asOf: new Date().toISOString(),
    credits: status?.balance ?? 0,
    walletRialsPerDollar: quote.rials,
    walletQuote: quote,
    nextPayRate,
    balanceUsd: (status?.balance ?? 0) / AUTUMN_SEO_DATA_CREDITS_PER_USD,
    hasCreditAccess: (status?.balance ?? 0) > 0,
    zarinpalEnabled: Boolean(await getOptionalEnvValue("ZARINPAL_MERCHANT_ID")),
    nextPayEnabled:
      Boolean(await getOptionalEnvValue("NEXTPAY_API_KEY")) &&
      Boolean(nextPayRate),
  };
}
