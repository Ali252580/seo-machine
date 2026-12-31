import { and, desc, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  billingCustomerStatus as wallets,
  billingPayments as payments,
  billingSettlements as receipts,
  billingReversals as reversals,
  adminEvents as events,
  organization,
} from "@/db/schema";
import { event, auditedChange } from "./admin-actions";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { lockWallet } from "./spend-controls";
import { AppError } from "@/server/lib/errors";
import { reasonSchema } from "@/shared/adminActions";
const policy = "dual_approval";
export async function threshold() {
  const [latest] = await db
    .select({ value: events.result })
    .from(events)
    .where(eq(events.action, policy))
    .orderBy(desc(events.createdAt), desc(events.id))
    .limit(1);
  const env = Number(await getOptionalEnvValue("WALLET_DUAL_APPROVAL_CREDITS"));
  const value = Number(latest?.value);
  return Math.min(env > 0 ? env : Infinity, value > 0 ? value : Infinity);
}
export async function setThreshold(
  actor: string,
  value: number,
  reason: string,
) {
  const previous = await threshold();
  await auditedChange({
    actor,
    action: policy,
    target: "credits",
    reason,
    previous: Number.isFinite(previous) ? String(previous) : "default",
    result: String(value),
  });
}
const reversal = z.object({
  id: z.uuid(),
  paymentId: z.string().min(1).max(190),
  reference: z.string().regex(/^[A-Za-z0-9._-]{4,96}$/),
  reason: reasonSchema,
  before: z.number().int().min(0),
  amount: z.number().int().positive(),
  org: z.string(),
});
const cutoff = () => new Date(Date.now() - 86400000).toISOString();
export async function requestReversal(
  actor: string,
  args: {
    id: string;
    paymentId: string;
    reference: string;
    reason: string;
    org: string;
    before: number;
  },
) {
  const [row] = await db
    .select({
      amount: payments.amountCredits,
      balance: wallets.creditBalance,
      refund: reversals.paymentId,
    })
    .from(payments)
    .innerJoin(
      receipts,
      and(
        eq(receipts.paymentId, payments.id),
        eq(receipts.organizationId, payments.organizationId),
        eq(receipts.amountCredits, payments.amountCredits),
      ),
    )
    .innerJoin(wallets, eq(wallets.organizationId, payments.organizationId))
    .leftJoin(reversals, eq(reversals.paymentId, payments.id))
    .where(
      and(
        eq(payments.id, args.paymentId),
        eq(payments.organizationId, args.org),
        eq(payments.status, "credited"),
      ),
    );
  if (
    !row ||
    row.refund ||
    row.balance !== args.before ||
    row.balance < row.amount
  )
    throw new AppError("VALIDATION_ERROR", "موجودی یا رسید قابل برگشت نیست.");
  const data = reversal.parse({ ...args, amount: row.amount });
  const id = "reversal:" + args.id;
  const details = JSON.stringify(data);
  await db
    .insert(events)
    .values(
      event(
        {
          actor,
          target: data.org,
          action: "reversal_request",
          reason: data.reason,
          previous: String(row.balance),
          result: String(row.balance - row.amount),
          details,
        },
        id,
      ),
    )
    .onConflictDoNothing();
  const [saved] = await db.select().from(events).where(eq(events.id, id));
  if (saved?.actor !== actor || saved.details !== details)
    throw new AppError("VALIDATION_ERROR");
}
export async function reversalQueue() {
  const rows = await db
    .select({
      details: events.details,
      name: organization.name,
      actor: events.actor,
    })
    .from(events)
    .innerJoin(organization, eq(events.target, organization.id))
    .where(
      and(
        eq(events.action, "reversal_request"),
        gt(events.createdAt, cutoff()),
        sql`not exists(select 1 from admin_events d where 'reversal:'||d.id=${events.id})`,
      ),
    );
  return rows.map(({ details, ...r }) => ({
    ...r,
    ...reversal.parse(JSON.parse(details ?? "null")),
  }));
}
export async function decideReversal(
  actor: string,
  d: { id: string; approve: boolean; reason: string },
) {
  const [request] = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.id, "reversal:" + d.id),
        eq(events.action, "reversal_request"),
        gt(events.createdAt, cutoff()),
      ),
    );
  if (!request || request.actor === actor) throw new AppError("FORBIDDEN");
  const data = reversal.parse(JSON.parse(request.details ?? "null"));
  const { amount, org, paymentId, before, reference } = data;
  if (data.id !== d.id || org !== request.target)
    throw new AppError("FORBIDDEN");
  const record = event(
    {
      actor,
      target: org,
      reason: d.reason,
      action: d.approve ? "reversal" : "reversal_reject",
      previous: String(before),
      result: d.approve ? String(before - amount) : "rejected",
    },
    d.id,
  );
  const [done] = await db.select().from(events).where(eq(events.id, d.id));
  if (done) {
    if (
      done.actor === actor &&
      done.action === record.action &&
      done.target === org &&
      done.reason === record.reason
    )
      return;
    throw new AppError("VALIDATION_ERROR");
  }
  if (!d.approve) {
    await db.insert(events).values(record);
    return;
  }
  const now = new Date().toISOString();
  await runBatch((tx) => [
    lockWallet(tx, org),
    tx.insert(events).values({
      ...record,
      previous: sql`(select cast(credit_balance as text) from billing_customer_status where organization_id=${org} and credit_balance=${before} and credit_balance>=${amount}+(select coalesce(sum(amount),0) from spend_holds where org=${org} and expires>${now}) and exists(select 1 from billing_settlements where organization_id=${org} and payment_id=${paymentId} and amount_credits=${amount}))`,
    }),
    tx
      .update(wallets)
      .set({ creditBalance: before - amount, updatedAt: now })
      .where(
        and(eq(wallets.organizationId, org), eq(wallets.creditBalance, before)),
      ),
    tx.insert(reversals).values({
      paymentId,
      organizationId: org,
      amountCredits: amount,
      reference,
      eventId: d.id,
      createdAt: now,
      balanceAfter: sql`(select credit_balance from billing_customer_status where organization_id=${org} and credit_balance=${before - amount})`,
    }),
  ]);
}
