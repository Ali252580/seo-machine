import { standardOpening } from "./opening";
import { available, lockWallet, remaining, clearHold } from "./spend-controls";
export { hold, release } from "./spend-controls";
import { recordDebit, reservation, runCredits } from "./runCredits";
import { isVerifiedPlatformAdmin } from "./platform-admin";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  billingCustomerStatus,
  billingUsage,
  user,
  spendHolds,
} from "@/db/schema";
import { runBatch } from "@/db/runBatch";
import { usageTariffVersion, calculateUsageCharge } from "./usage-cost";
import type { EnsuredUserContext } from "@/middleware/ensure-user/types";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD } from "@/shared/billing";
import type { CreditFeature } from "@/shared/billing-credit-features";
import { captureServerEvent } from "@/server/lib/posthog";
import { AppError } from "@/server/lib/errors";

export type BillingCustomerContext = Pick<
  EnsuredUserContext,
  "organizationId" | "userEmail" | "userId"
> & { projectId?: string };

export async function getOrCreateOrganizationCustomer(
  context: BillingCustomerContext,
): Promise<{ id: string }> {
  const now = new Date().toISOString();
  await db
    .insert(billingCustomerStatus)
    .values({
      organizationId: context.organizationId,
      ...standardOpening,
      customerJson: "{}",
      syncedAt: now,
    })
    .onConflictDoNothing();
  return { id: context.organizationId };
}

async function getStatus(customerId: string) {
  const [status] = await db
    .select({ creditBalance: billingCustomerStatus.creditBalance })
    .from(billingCustomerStatus)
    .where(eq(billingCustomerStatus.organizationId, customerId))
    .limit(1);
  return status;
}

export async function customerHasPaidPlan(
  customerId: string,
  _opts: { retryDenied?: boolean } = {},
) {
  return ((await getStatus(customerId))?.creditBalance ?? 0) > 0;
}

export async function customerHasManagedAccess(customerId: string) {
  return Boolean(await getStatus(customerId));
}

export async function getCreditBalance(customerId: string): Promise<number> {
  return (await getStatus(customerId))?.creditBalance ?? 0;
}

export async function hasUnlimitedAdminWallet(
  customer: BillingCustomerContext,
) {
  const [configured, designated] = await Promise.all([
    getOptionalEnvValue("PLATFORM_ADMIN_EMAILS"),
    getOptionalEnvValue("PLATFORM_ADMIN_ADDITIONAL_EMAILS"),
  ]);
  if (
    !isVerifiedPlatformAdmin(
      { userEmail: customer.userEmail, emailVerified: true },
      configured,
      designated,
    )
  )
    return false;
  const [actor] = await db
    .select({ userEmail: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, customer.userId))
    .limit(1);
  return (
    !!actor &&
    actor.userEmail.toLowerCase() === customer.userEmail.toLowerCase() &&
    isVerifiedPlatformAdmin(actor, configured, designated)
  );
}

export async function checkUsageCreditsDepleted(
  customer: BillingCustomerContext,
): Promise<{ depleted: boolean; monthlyRemaining: number }> {
  const r = reservation(customer);
  if (r) {
    const left = r.cap - (runCredits() ?? 0);
    return { depleted: left <= 0, monthlyRemaining: Math.max(left, 0) };
  }
  if (await hasUnlimitedAdminWallet(customer))
    return { depleted: false, monthlyRemaining: Number.MAX_SAFE_INTEGER };
  const balance = await available(customer);
  const depleted = balance <= 0;
  if (depleted) {
    await captureServerEvent({
      distinctId: customer.userId,
      event: "usage:credits_gate_refused",
      organizationId: customer.organizationId,
      properties: {
        project_id: customer.projectId,
        monthly_remaining: balance,
      },
    }).catch(() => {
      // Telemetry must not replace the wallet's depleted-credit response.
      console.warn("billing credit-gate analytics unavailable");
    });
  }
  return { depleted, monthlyRemaining: balance };
}

export async function assertUsageCreditsAvailable(
  customerId: string,
  customer?: BillingCustomerContext,
): Promise<{ monthlyRemaining: number }> {
  if (
    customer?.organizationId === customerId &&
    (await hasUnlimitedAdminWallet(customer))
  )
    return { monthlyRemaining: Number.MAX_SAFE_INTEGER };
  if (customer && customer.organizationId !== customerId)
    throw new AppError("FORBIDDEN");
  if (customer && reservation(customer)) {
    const active = await checkUsageCreditsDepleted(customer);
    if (active.depleted) throw new AppError("INSUFFICIENT_CREDITS");
    return { monthlyRemaining: active.monthlyRemaining };
  }
  const balance = await available(
    customer ?? { organizationId: customerId, userId: "system", userEmail: "" },
  );
  if (balance <= 0) throw new AppError("INSUFFICIENT_CREDITS");
  return { monthlyRemaining: balance };
}

export async function trackUsageCreditSpend(args: {
  customer: BillingCustomerContext;
  customerId: string;
  creditFeature: CreditFeature;
  costUsd: number;
  monthlyRemaining: number;
  holdId?: string;
  speedTest?: true;
  properties?: Record<string, unknown>;
}): Promise<{ monthlyCredits: number; topupCredits: number }> {
  if (args.customerId !== args.customer.organizationId)
    throw new AppError("FORBIDDEN");
  // A successful speed test has a flat application fee, with no third-party cost.
  if (
    args.speedTest &&
    (args.costUsd !== 0 ||
      !args.holdId ||
      args.creditFeature !== "site_audit" ||
      (args.properties?.provider !== "pagespeed" &&
        args.properties?.provider !== "direct_speed"))
  )
    throw new AppError("FORBIDDEN");
  const { credits, rawCostMicros } = args.speedTest
    ? { credits: 1, rawCostMicros: 0 }
    : calculateUsageCharge(args.costUsd);
  const tariff = args.speedTest
    ? "speed-1-v1"
    : args.creditFeature === "rank_tracking" &&
        ["serpapi", "iran-playwright", "scrapingdog"].includes(
          String(args.properties?.provider),
        )
      ? "rank-base-v1/vendor-unknown/" + usageTariffVersion
      : usageTariffVersion;
  const strategy = args.properties?.strategy;
  const device =
    strategy === "mobile" || strategy === "desktop" ? strategy : null;
  const estimate = args.properties?.estimatedCredits;
  const estimatedCredits = args.speedTest
    ? 1
    : typeof estimate === "number" &&
        Number.isSafeInteger(estimate) &&
        estimate >= 0 &&
        estimate <= 2147483647
      ? estimate
      : null;
  const totalCostUsd = credits / AUTUMN_SEO_DATA_CREDITS_PER_USD;
  if (credits <= 0 && rawCostMicros === 0) {
    recordDebit(0);
    return { monthlyCredits: 0, topupCredits: 0 };
  }

  const run = reservation(args.customer);
  if (run && args.holdId) throw new AppError("FORBIDDEN");
  const chargeId = run
    ? run.id + ":" + ++run.seq
    : (args.holdId ?? crypto.randomUUID());
  const now = new Date().toISOString();
  // Track base cost even when the actor has unlimited personal access.
  if (!run && (await hasUnlimitedAdminWallet(args.customer))) {
    await db.insert(billingUsage).values({
      id: chargeId,
      organizationId: args.customerId,
      userId: args.customer.userId,
      projectId: args.customer.projectId ?? null,
      feature: args.creditFeature,
      provider:
        typeof args.properties?.provider === "string"
          ? args.properties.provider
          : "unknown",
      tariff,
      device,
      estimatedCredits,
      rawCostMicros,
      chargedCredits: 0,
      balanceAfter: await getCreditBalance(args.customerId),
      createdAt: now,
    });
    recordDebit(0);
    return { monthlyCredits: 0, topupCredits: 0 };
  }
  // A private marker links the conditional debit to its ledger insert. All
  // statements are one transaction; the marker is never committed.
  // PostgreSQL holds the wallet row lock; D1 serializes the atomic batch.
  await runBatch((tx) => [
    lockWallet(tx, args.customerId),
    tx
      .update(billingCustomerStatus)
      .set({
        creditBalance: sql`${billingCustomerStatus.creditBalance} - ${credits}`,
        updatedAt: chargeId,
      })
      .where(
        and(
          eq(billingCustomerStatus.organizationId, args.customerId),
          gte(billingCustomerStatus.creditBalance, credits),
          sql`${remaining(args.customer, now, run?.id ?? chargeId)}>=${credits}`,
          run
            ? sql`not exists(select 1 from billing_usage where id=${chargeId})`
            : undefined,
          args.holdId || run
            ? sql`exists(select 1 from spend_holds where id=${run?.id ?? chargeId} and org=${args.customerId} and actor=${args.customer.userId} and coalesce(project,'')=${args.customer.projectId ?? ""} and expires>${now} and amount>=${credits})`
            : undefined,
        ),
      ),
    tx.insert(billingUsage).select(
      tx
        .select({
          id: sql<string>`${chargeId}`.as("id"),
          organizationId: billingCustomerStatus.organizationId,
          userId: sql<string>`${args.customer.userId}`.as("user_id"),
          projectId: sql<string | null>`${args.customer.projectId ?? null}`.as(
            "project_id",
          ),
          feature: sql<string>`${args.creditFeature}`.as("feature"),
          provider:
            sql<string>`${typeof args.properties?.provider === "string" ? args.properties.provider : "unknown"}`.as(
              "provider",
            ),
          tariff: sql<string>`${tariff}`.as("tariff"),
          device: sql<string | null>`${device}`.as("device"),
          estimatedCredits: sql<number | null>`${estimatedCredits}`.as(
            "estimated_credits",
          ),
          rawCostMicros: sql<number>`${rawCostMicros}`.as("raw_cost_micros"),
          chargedCredits: sql<number>`${credits}`.as("charged_credits"),
          balanceAfter: billingCustomerStatus.creditBalance,
          createdAt: sql<string>`${now}`.as("created_at"),
        })
        .from(billingCustomerStatus)
        .where(
          and(
            eq(billingCustomerStatus.organizationId, args.customerId),
            eq(billingCustomerStatus.updatedAt, chargeId),
          ),
        ),
    ),
    ...(run
      ? [
          tx
            .update(spendHolds)
            .set({
              amount: sql`${spendHolds.amount}-${credits}`,
              expires: new Date(Date.now() + 120 * 60000).toISOString(),
            })
            .where(
              and(
                eq(spendHolds.id, run.id),
                eq(spendHolds.org, args.customerId),
                sql`exists(select 1 from billing_customer_status where organization_id=${args.customerId} and updated_at=${chargeId})`,
              ),
            ),
        ]
      : []),
    tx
      .update(billingCustomerStatus)
      .set({ updatedAt: now })
      .where(
        and(
          eq(billingCustomerStatus.organizationId, args.customerId),
          eq(billingCustomerStatus.updatedAt, chargeId),
        ),
      ),
    ...(args.holdId ? [clearHold(tx, chargeId, args.customer)] : []),
  ]);
  const charged = await db
    .select({ id: billingUsage.id })
    .from(billingUsage)
    .where(
      and(
        eq(billingUsage.id, chargeId),
        eq(billingUsage.organizationId, args.customerId),
        eq(billingUsage.userId, args.customer.userId),
        eq(billingUsage.chargedCredits, credits),
        eq(billingUsage.rawCostMicros, rawCostMicros),
        eq(billingUsage.feature, args.creditFeature),
        sql`coalesce(project_id,'')=${args.customer.projectId ?? ""}`,
      ),
    )
    .limit(1);
  if (charged.length === 0) throw new AppError("INSUFFICIENT_CREDITS");
  recordDebit(credits);

  await captureServerEvent({
    distinctId: args.customer.userId,
    event: "usage:credits_consume",
    organizationId: args.customer.organizationId,
    properties: {
      project_id: args.customer.projectId,
      tariff_version: tariff,
      credit_feature: args.creditFeature,
      monthly_credits: credits,
      topup_credits: 0,
      total_credits: credits,
      cost_usd: totalCostUsd,
      ...args.properties,
    },
  }).catch(() => {
    // The committed ledger is authoritative. An analytics outage must not
    // turn a successful debit into a failed request that users repeat.
    console.warn("billing usage analytics unavailable");
  });
  return { monthlyCredits: credits, topupCredits: 0 };
}
