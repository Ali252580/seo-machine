import { db } from "@/db";
import {
  billingReversals,
  billingSettlements,
  billingPayments,
} from "@/db/schema";
import { eq, or, ne, and, gte, lt, desc } from "drizzle-orm";
export function paymentEvents(from: string, to: string) {
  return db
    .select({
      id: billingPayments.id,
      organizationId: billingPayments.organizationId,
      provider: billingPayments.provider,
      status: billingPayments.status,
      amountCredits: billingPayments.amountCredits,
      verifiedAt: billingPayments.verifiedAt,
      settledAt: billingPayments.settledAt,
      refundedAt: billingReversals.createdAt,
      entryId: billingSettlements.paymentId,
      retryAt: billingPayments.retryAt,
      attempts: billingPayments.settlementAttempts,
      rateRials: billingPayments.rateRials,
      rateSource: billingPayments.rateSource,
      balanceAfter: billingPayments.balanceAfter,
      paymentKind: billingPayments.paymentKind,
      ref: billingPayments.providerRef,
      receipt: billingPayments.receipt,
      amountIrt: billingPayments.amountIrt,
      amountUsdtMicros: billingPayments.amountUsdtMicros,
      createdAt: billingPayments.createdAt,
    })
    .from(billingPayments)
    .leftJoin(
      billingReversals,
      eq(billingReversals.paymentId, billingPayments.id),
    )
    .leftJoin(
      billingSettlements,
      eq(billingSettlements.paymentId, billingPayments.id),
    )
    .where(
      and(
        ne(billingPayments.status, "quoted"),
        or(
          ...[
            billingPayments.createdAt,
            billingPayments.verifiedAt,
            billingPayments.settledAt,
            billingReversals.createdAt,
          ].map((col) => and(gte(col, from), lt(col, to))),
        ),
      ),
    )
    .orderBy(desc(billingPayments.createdAt), desc(billingPayments.id));
}

export function manualCash(
  payments: Awaited<ReturnType<typeof paymentEvents>>,
) {
  const totals = { IRR: 0, USD: 0, grants: 0, adjustments: 0, unknown: 0 };
  for (const p of payments) {
    if (p.provider !== "admin_credit" || p.status !== "credited") continue;
    if (p.paymentKind === "manual_grant") totals.grants += p.amountCredits;
    else if (p.paymentKind === "adjustment")
      totals.adjustments += p.amountCredits;
    else if (p.paymentKind === "manual_cash_received") {
      const receipt = readCash(p.receipt);
      if (receipt) totals[receipt.currency] += receipt.amount;
      else totals.unknown++;
    } else totals.unknown++;
  }
  return totals;
}
export function readCash(raw: string | null) {
  try {
    const r: unknown = JSON.parse(raw ?? "null");
    if (
      r &&
      typeof r === "object" &&
      "currency" in r &&
      "amount" in r &&
      typeof r.amount === "number" &&
      Number.isFinite(r.amount) &&
      r.amount > 0 &&
      (r.currency === "IRR" || r.currency === "USD")
    )
      return {
        amount: r.amount,
        currency: r.currency === "IRR" ? ("IRR" as const) : ("USD" as const),
      };
  } catch {
    return null;
  }
  return null;
}
