import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  adminLocks,
  billingCustomerStatus as wallets,
  spendHolds,
} from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import type { BillingCustomerContext as Customer } from "./subscription";
export function lockWallet(tx: typeof db, org: string) {
  const stamp = crypto.randomUUID();
  return tx
    .insert(adminLocks)
    .values({ target: "wallet:" + org, stamp })
    .onConflictDoUpdate({ target: adminLocks.target, set: { stamp } });
}
// The statement following the lock gets a fresh PostgreSQL snapshot.
export function remaining(c: Customer, now: string, except = "") {
  const org = c.organizationId,
    p = c.projectId ?? null;
  const month = now.slice(0, 7) + "-01";
  const next = new Date(
    Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)), 1),
  )
    .toISOString()
    .slice(0, 10);
  return sql<number>`(select min(available) from (
select credit_balance - coalesce((select sum(amount) from spend_holds where org=${org} and expires>${now} and id<>${except}),0) as available from billing_customer_status where organization_id=${org}
union all
select cap.amount - coalesce((select sum(charged_credits) from billing_usage where organization_id=${org} and created_at>=${month} and created_at<${next} and (cap.scope='org' or cap.scope='user' and user_id=cap.subject or cap.scope='project' and project_id=cap.subject)),0)
- coalesce((select sum(amount) from spend_holds where org=${org} and expires>${now} and id<>${except} and (cap.scope='org' or cap.scope='user' and actor=cap.subject or cap.scope='project' and project=cap.subject)),0)
from spend_caps cap where cap.org=${org} and (cap.scope='org' or cap.scope='user' and cap.subject=${c.userId} or cap.scope='project' and cap.subject=${p})
) as available_limits)`;
}
export async function available(c: Customer) {
  const [row] = await db
    .select({ amount: remaining(c, new Date().toISOString()).mapWith(Number) })
    .from(wallets)
    .where(eq(wallets.organizationId, c.organizationId));
  return Math.max(0, row?.amount ?? 0);
}
type Limits = { daily: number; monthly: number; organization: number };
function guard(c: Customer, now: string, limits: Limits, amount: number) {
  const period = (start: string, cap: number, org = false) =>
    sql`(coalesce((select sum(charged_credits) from billing_usage where organization_id=${c.organizationId} and created_at>=${start} and ${org ? sql`1=1` : sql`project_id=${c.projectId ?? ""}`}),0)+coalesce((select sum(amount) from spend_holds where org=${c.organizationId} and expires>${now} and ${org ? sql`1=1` : sql`project=${c.projectId ?? ""}`}),0)+${amount}<=${cap})`;
  return and(
    period(now.slice(0, 10), limits.daily),
    period(now.slice(0, 7) + "-01", limits.monthly),
    period(now.slice(0, 7) + "-01", limits.organization, true),
  );
}
export async function hold(
  c: Customer,
  amount: number,
  id: string,
  limits?: Limits,
) {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new Error("Invalid hold");
  const org = c.organizationId,
    now = new Date().toISOString();
  const expires = new Date(
    Date.now() + (limits ? 120 : 15) * 60000,
  ).toISOString();
  await runBatch((tx) => [
    lockWallet(tx, org),
    tx
      .delete(spendHolds)
      .where(and(eq(spendHolds.org, org), lt(spendHolds.expires, now))),
    tx.insert(spendHolds).select(
      tx
        .select({
          id: sql<string>`${id}`.as("id"),
          org: wallets.organizationId,
          actor: sql<string>`${c.userId}`.as("actor"),
          project: sql<string | null>`${c.projectId ?? null}`.as("project"),
          amount: sql<number>`${amount}`.as("amount"),
          expires: sql<string>`${expires}`.as("expires"),
        })
        .from(wallets)
        .where(
          and(
            eq(wallets.organizationId, org),
            limits ? guard(c, now, limits, amount) : undefined,
            sql`${remaining(c, now)}>=${amount} and not exists(select 1 from billing_usage where id=${id})`,
          ),
        ),
    ),
  ]);
  const [row] = await db
    .select({ id: spendHolds.id })
    .from(spendHolds)
    .where(
      and(
        eq(spendHolds.id, id),
        eq(spendHolds.org, org),
        eq(spendHolds.actor, c.userId),
        eq(spendHolds.amount, amount),
        sql`coalesce(project,'')=${c.projectId ?? ""} and expires>${now}`,
      ),
    );
  if (!row) throw new AppError("INSUFFICIENT_CREDITS");
  return id;
}
export async function release(id: string, customer: Customer) {
  await clearHold(db, id, customer);
}
export function clearHold(tx: typeof db, id: string, c: Customer) {
  return tx
    .delete(spendHolds)
    .where(
      and(
        eq(spendHolds.id, id),
        eq(spendHolds.actor, c.userId),
        eq(spendHolds.org, c.organizationId),
        sql`coalesce(project,'')=${c.projectId ?? ""}`,
      ),
    );
}

export async function renewHold(id: string, c: Customer, now = new Date()) {
  const [row] = await db
    .update(spendHolds)
    .set({ expires: new Date(now.getTime() + 120 * 60000).toISOString() })
    .where(
      and(
        eq(spendHolds.id, id),
        eq(spendHolds.org, c.organizationId),
        eq(spendHolds.actor, c.userId),
        sql`coalesce(project,'')=${c.projectId ?? ""} and expires>${now.toISOString()}`,
      ),
    )
    .returning({ id: spendHolds.id });
  return Boolean(row);
}
export async function withLease<T>(
  id: string,
  c: Customer,
  task: () => Promise<T>,
) {
  const timer = setInterval(() => {
    void renewHold(id, c).catch(() =>
      console.warn("Reservation renewal unavailable"),
    );
  }, 5 * 60000);
  try {
    return await task();
  } finally {
    clearInterval(timer);
  }
}
