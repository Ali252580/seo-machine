import {
  and,
  eq,
  sql,
  lte,
  or,
  isNull,
  isNotNull,
  inArray,
  lt,
  asc,
} from "drizzle-orm";
import { db } from "@/db";
import {
  billingCustomerStatus,
  billingPayments,
  billingSettlements,
} from "@/db/schema";
import { runBatch } from "@/db/runBatch";
import { lockWallet } from "./spend-controls";
export async function creditVerifiedPayment(
  paymentId: string,
  organizationId: string,
) {
  const now = new Date().toISOString();
  const claim = `crediting:${crypto.randomUUID()}`;
  await runBatch((tx) => [
    lockWallet(tx, organizationId),
    tx
      .update(billingPayments)
      .set({
        status: sql`${claim}`,
        balanceAfter: sql`(SELECT credit_balance FROM billing_customer_status WHERE organization_id=${organizationId}) + billing_payments.amount_credits`,
        updatedAt: now,
      })
      .where(
        and(
          eq(billingPayments.id, paymentId),
          eq(billingPayments.organizationId, organizationId),
          eq(billingPayments.status, "verified"),
          sql`provider IN ('nextpay','zarinpal') AND provider_ref IS NOT NULL AND amount_credits>0 AND amount_irt>0 AND EXISTS (SELECT 1 FROM billing_customer_status w WHERE w.organization_id=${organizationId} AND w.credit_balance BETWEEN 0 AND 2147483647 - billing_payments.amount_credits)`,
        ),
      ),
    tx
      .update(billingCustomerStatus)
      .set({
        creditBalance: sql`${billingCustomerStatus.creditBalance} + (SELECT amount_credits FROM billing_payments WHERE id = ${paymentId})`,
        isPaying: true,
        paidPlanId: "wallet",
        paidPlanStatus: "active",
        updatedAt: now,
      })
      .where(
        and(
          eq(billingCustomerStatus.organizationId, organizationId),
          sql`EXISTS (SELECT 1 FROM billing_payments WHERE id = ${paymentId} AND organization_id = ${organizationId} AND status = ${claim})`,
        ),
      ),
    tx.insert(billingSettlements).select(
      tx
        .select({
          paymentId: billingPayments.id,
          organizationId: billingPayments.organizationId,
          amountCredits: billingPayments.amountCredits,
          balanceAfter: sql<number>`${billingPayments.balanceAfter}`.as(
            "balance_after",
          ),
          settledAt: sql<string>`${now}`.as("settled_at"),
        })
        .from(billingPayments)
        .where(
          and(
            eq(billingPayments.id, paymentId),
            eq(billingPayments.organizationId, organizationId),
            sql`${billingPayments.status}=${claim}`,
          ),
        ),
    ),
    tx
      .update(billingPayments)
      .set({
        status: sql`(SELECT 'credited' FROM billing_customer_status WHERE organization_id=${organizationId} AND credit_balance=billing_payments.balance_after AND EXISTS (SELECT 1 FROM billing_settlements WHERE payment_id=billing_payments.id))`,
        settledAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(billingPayments.id, paymentId),
          eq(billingPayments.organizationId, organizationId),
          sql`${billingPayments.status} = ${claim}`,
        ),
      ),
  ]);
}

export async function hasSettlement(id: string, org: string) {
  const [row] = await db
    .select({ id: billingSettlements.paymentId })
    .from(billingSettlements)
    .innerJoin(
      billingPayments,
      eq(billingPayments.id, billingSettlements.paymentId),
    )
    .where(
      and(
        eq(billingPayments.id, id),
        eq(billingPayments.organizationId, org),
        eq(billingPayments.status, "credited"),
        eq(billingSettlements.organizationId, org),
        eq(billingSettlements.amountCredits, billingPayments.amountCredits),
        eq(billingSettlements.balanceAfter, billingPayments.balanceAfter),
      ),
    );
  return Boolean(row);
}
// The worker may only finish orders verified by the new bank checkout.
// Never infer success from an old callback, a hash, or a pending gateway request.
export async function resumeSettlements(now = new Date()) {
  const p = billingPayments;
  const rows = await db
    .select({ id: p.id, org: p.organizationId, attempts: p.settlementAttempts })
    .from(p)
    .where(
      and(
        eq(p.status, "verified"),
        eq(p.paymentKind, "purchase"),
        inArray(p.provider, ["nextpay", "zarinpal"]),
        isNotNull(p.providerRef),
        isNotNull(p.quotedAt),
        lte(p.verifiedAt, new Date(now.getTime() - 60000).toISOString()),
        or(isNull(p.retryAt), lte(p.retryAt, now.toISOString())),
        lt(p.settlementAttempts, 8),
      ),
    )
    .orderBy(asc(p.verifiedAt), asc(p.id))
    .limit(20);
  for (const row of rows) {
    const [claimed] = await db
      .update(p)
      .set({
        settlementAttempts: row.attempts + 1,
        retryAt: new Date(
          now.getTime() + 60000 * 2 ** row.attempts,
        ).toISOString(),
      })
      .where(
        and(
          eq(p.id, row.id),
          eq(p.organizationId, row.org),
          eq(p.status, "verified"),
          eq(p.settlementAttempts, row.attempts),
        ),
      )
      .returning({ id: p.id });
    if (claimed) await creditVerifiedPayment(row.id, row.org);
  }
}
