import { creditAmount } from "@/shared/wallet";
import { getWalletQuote } from "./wallet-exchange-rate";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  adminEvents,
  billingCustomerStatus,
  billingPayments,
  billingSettlements,
} from "@/db/schema";
import { runBatch } from "@/db/runBatch";
import { AppError } from "@/server/lib/errors";
export async function grantAdminWalletCredit(args: {
  id: string;
  organizationId: string;
  adminId: string;
  reason: string;
  expectedBalance: number;
  amount: number;
  currency: "USD" | "IRR";
  expectedRate?: number;
  kind?: "manual_grant" | "manual_cash_received" | "adjustment";
  reference?: string;
}) {
  const { event } = await import("./admin-actions");
  const { id, organizationId, adminId, expectedBalance } = args;
  const details = JSON.stringify([
    args.amount,
    args.currency,
    args.expectedRate ?? null,
    expectedBalance,
    ...(args.kind ? [args.kind, args.reference ?? ""] : []),
  ]);
  const replay = async () => {
    const [entry] = await db
      .select()
      .from(adminEvents)
      .where(eq(adminEvents.id, id))
      .limit(1);
    if (!entry) return false;
    if (
      entry.actor !== adminId ||
      entry.target !== organizationId ||
      entry.action !== "credit" ||
      entry.details !== details ||
      entry.reason !== args.reason.trim()
    )
      throw new AppError(
        "VALIDATION_ERROR",
        "شناسهٔ عملیات قبلاً استفاده شده است.",
      );
    return true;
  };
  if (await replay()) return;
  const rate = args.currency === "IRR" ? (await getWalletQuote()).rials : null;
  if (args.currency === "IRR" && (!rate || args.expectedRate !== rate))
    throw new AppError(
      "VALIDATION_ERROR",
      "نرخ تغییر کرده یا در دسترس نیست. گزارش را تازه کنید.",
    );
  const amountCredits = creditAmount(args.amount, args.currency, rate);
  if (!amountCredits)
    throw new AppError("VALIDATION_ERROR", "مبلغ شارژ خارج از محدوده است.");
  const now = new Date().toISOString();
  if (expectedBalance + amountCredits > 2147483647)
    throw new AppError("VALIDATION_ERROR");
  const record = event(
    {
      actor: adminId,
      action: "credit",
      target: organizationId,
      reason: args.reason,
      previous: String(expectedBalance),
      result: String(expectedBalance + amountCredits),
    },
    id,
  );
  try {
    await runBatch((tx) => [
      tx.insert(billingPayments).values({
        id,
        organizationId,
        provider: "admin_credit",
        providerRef:
          args.kind === "manual_cash_received"
            ? "cash:" + args.reference
            : adminId + ":" + id,
        status: "credited",
        paymentKind: args.kind ?? "manual_grant",
        verifiedAt: now,
        settledAt: now,
        balanceAfter: expectedBalance + amountCredits,
        rateRials: rate,
        receipt: JSON.stringify({
          amount: args.amount,
          currency: args.currency,
        }),
        amountCredits,
      }),
      tx
        .update(billingCustomerStatus)
        .set({
          creditBalance: sql`${billingCustomerStatus.creditBalance} + ${amountCredits}`,

          updatedAt: now,
        })
        .where(eq(billingCustomerStatus.organizationId, organizationId)),
      tx.insert(billingSettlements).values({
        paymentId: id,
        organizationId,
        amountCredits,
        balanceAfter: expectedBalance + amountCredits,
        settledAt: now,
      }),
      // NULL violates the history constraint if the balance moved since preview. The entire batch rolls back.
      tx.insert(adminEvents).values({
        ...record,
        details,
        previous: sql`(SELECT CAST(${String(expectedBalance)} AS TEXT) FROM billing_customer_status WHERE organization_id=${organizationId} AND credit_balance=${expectedBalance + amountCredits})`,
      }),
    ]);
  } catch (error) {
    if (await replay()) return;
    const [balance] = await db
      .select({ credits: billingCustomerStatus.creditBalance })
      .from(billingCustomerStatus)
      .where(eq(billingCustomerStatus.organizationId, organizationId));
    if (balance?.credits !== expectedBalance)
      throw new AppError(
        "VALIDATION_ERROR",
        "موجودی تغییر کرده است. گزارش را تازه کنید.",
      );
    throw error;
  }
}
