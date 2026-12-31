import { standardOpening } from "./opening";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  adminEvents,
  session,
  projects,
  user,
  member,
  billingCustomerStatus as wallet,
  billingUsage,
  billingPayments,
} from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { hasOrgPermission } from "@/lib/org-permissions";
import { platformAdminCheck } from "@/server/features/liveRankAccess";
import { recoverySchema, type Recovery } from "@/shared/recovery";
import { auditedChange, platformRole } from "./admin-actions";
import type { Actor } from "@/shared/teamAdmin";
import { z } from "zod";

export async function activeSessions(uid: string) {
  const rows = await db
    .select({
      id: session.id,
      created: session.createdAt,
      expires: session.expiresAt,
    })
    .from(session)
    .where(and(eq(session.userId, uid), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.createdAt), desc(session.id))
    .limit(11);
  return {
    more: rows.length > 10,
    rows: rows.slice(0, 10).map((row) => ({
      id: row.id,
      created: row.created.toISOString(),
      expires: row.expires.toISOString(),
    })),
  };
}
const week = 7 * 86400000;
export async function recover(actor: Actor, input: Recovery) {
  if ((await platformRole(actor)) !== "owner") throw new AppError("FORBIDDEN");
  const command = recoverySchema.parse(input);
  const { target, reason } = command;
  const [recipient] = await db
    .select({ userEmail: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, target));
  if (
    !recipient ||
    actor.userId === target ||
    (await platformAdminCheck())(recipient)
  )
    throw new AppError("FORBIDDEN");
  const base = { actor: actor.userId, target, reason };
  if (command.kind === "logout") {
    const match = and(
      eq(session.userId, target),
      gt(session.expiresAt, new Date()),
      inArray(session.id, command.ids),
    );
    const count = db
      .select({ count: sql<number>`count(*)` })
      .from(session)
      .where(match);
    // If a session is stale or belongs to someone else the NOT NULL audit
    // constraint cancels the entire operation, including the delete.
    await auditedChange(
      {
        ...base,
        action: "recovery:logout",
        previous: sql`case when ${count}=${command.ids.length} then 'active' end`,
        result: "signed_out",
        details: JSON.stringify({ count: command.ids.length }),
      },
      (tx) => tx.delete(session).where(match),
    );
    return;
  }
  const { org, project, domain } = command;
  const eligible = and(
    eq(projects.id, project),
    eq(projects.organizationId, org),
    eq(projects.domain, domain),
    isNull(projects.archivedAt),
    eq(member.userId, target),
  );
  const [who] = await db
    .select({ role: member.role })
    .from(projects)
    .innerJoin(member, eq(member.organizationId, projects.organizationId))
    .where(eligible);
  if (
    !who ||
    !recipient.emailVerified ||
    !hasOrgPermission(who.role, { integration: ["manage"] })
  )
    throw new AppError("FORBIDDEN");
  const details = JSON.stringify({ project, org, domain });
  const valid = db
    .select({ id: projects.id })
    .from(projects)
    .innerJoin(member, eq(member.organizationId, projects.organizationId))
    .where(and(eligible, eq(member.role, who.role)));
  const recent = db
    .select({ id: adminEvents.id })
    .from(adminEvents)
    .where(
      and(
        eq(adminEvents.action, "recovery:reconnect"),
        eq(adminEvents.target, target),
        eq(adminEvents.details, details),
        gt(adminEvents.createdAt, new Date(Date.now() - week).toISOString()),
      ),
    );
  await auditedChange({
    ...base,
    action: "recovery:reconnect",
    previous: sql`case when exists ${valid} and not exists ${recent} then 'none' end`,
    result: "requested",
    details,
  });
}
const notice = z.object({
  project: z.string(),
  org: z.string(),
  domain: z.string(),
});
export async function myNotices(
  context: Actor & { organizationId: string; role: string },
) {
  if (
    !context.emailVerified ||
    !hasOrgPermission(context.role, { integration: ["manage"] })
  )
    return [];
  const rows = await db
    .select({ details: adminEvents.details })
    .from(adminEvents)
    .where(
      and(
        eq(adminEvents.target, context.userId),
        eq(adminEvents.action, "recovery:reconnect"),
        gt(adminEvents.createdAt, new Date(Date.now() - week).toISOString()),
      ),
    )
    .orderBy(desc(adminEvents.createdAt));
  const wanted = new Map<string, string>();
  for (const row of rows) {
    try {
      const x = notice.parse(JSON.parse(row.details ?? ""));
      if (x.org === context.organizationId) wanted.set(x.project, x.domain);
    } catch {
      continue;
    }
  }
  if (!wanted.size) return [];
  const visible = await db
    .select({ id: projects.id, domain: projects.domain })
    .from(projects)
    .where(
      and(
        eq(projects.organizationId, context.organizationId),
        isNull(projects.archivedAt),
      ),
    );
  return visible.filter((p) => p.domain && wanted.get(p.id) === p.domain);
}

// Keep the pre-snapshot grant independent of future pricing changes.
const legacyStandardGrant = 1000;
export function walletRows(id?: string) {
  // Explicit outer reference keeps every subquery scoped to the same wallet.
  const org = sql`billing_customer_status.organization_id`;
  return db
    .select({
      id: wallet.organizationId,
      balance: wallet.creditBalance,
      recorded: wallet.openingCredits,
      // Old admin-created wallets could start at zero even if a top-up
      // never settled. A zero total alone cannot identify a standard wallet.
      hasFunding: sql<number>`case when exists (
        select 1 from billing_payments where organization_id=${org}
        and (status='credited' or provider='admin_credit')
      ) then 1 else 0 end`.mapWith(Number),
      // Legacy wallets predate the usage ledger. Reconstruct the carry-in
      // independently of today's balance. Payments settle at updated_at, not
      // necessarily when the payment intent was created. Ignore free admin use.
      inferred: sql<
        number | string | null
      >`case when opening_credits is null then (
      select u.balance_after + u.charged_credits - coalesce((
        select sum(p.amount_credits) from billing_payments p
        where p.organization_id=u.organization_id and p.status='credited'
        and replace(p.updated_at,' ','T') < replace(u.created_at,' ','T')
      ),0)
      from billing_usage u where u.organization_id=${org} and u.charged_credits>0
      order by u.created_at, u.balance_after + u.charged_credits desc, u.id limit 1
    ) end`,
      firstDebit: sql<
        string | null
      >`(select min(created_at) from billing_usage where organization_id=${org} and charged_credits>0)`,
      // An audited first admin top-up also records the exact pre-credit balance.
      beforeCredit: sql<
        string | null
      >`(select e.previous from billing_payments p
      left join admin_events e on e.id=p.id and e.target=p.organization_id and e.action='credit'
      where p.organization_id=${org} and p.status='credited' order by p.updated_at,p.id limit 1)`,
      credits:
        sql<number>`(select coalesce(sum(${billingPayments.amountCredits}),0) from ${billingPayments} where ${billingPayments.organizationId}=${org} and ${billingPayments.status}='credited') - (select coalesce(sum(amount_credits),0) from billing_reversals where organization_id=${org})`.mapWith(
          Number,
        ),
      debits:
        sql<number>`(select coalesce(sum(${billingUsage.chargedCredits}),0) from ${billingUsage} where ${billingUsage.organizationId}=${org})`.mapWith(
          Number,
        ),
    })
    .from(wallet)
    .where(id === undefined ? undefined : eq(wallet.organizationId, id));
}
export async function reconcile(org: string) {
  const [row] = await walletRows(org);
  return row ? compareWallet(row) : null;
}
export function compareWallet(
  row: Awaited<ReturnType<typeof walletRows>>[number],
) {
  const {
    recorded,
    inferred,
    beforeCredit,
    firstDebit,
    balance,
    credits,
    debits,
  } = row;
  const legacy = inferred === null ? beforeCredit : inferred;
  // Compare against the historical grant, never against the observed balance.
  const baseline =
    firstDebit === null && !row.hasFunding && debits === 0 && credits === 0
      ? legacyStandardGrant
      : null;
  const opening = recorded ?? (legacy === null ? baseline : Number(legacy));
  const source =
    recorded !== null
      ? "recorded"
      : inferred !== null
        ? "debit"
        : beforeCredit !== null
          ? "credit"
          : "standard";
  if (
    opening === null ||
    !Number.isSafeInteger(opening) ||
    opening < 0 ||
    opening > Math.max(legacyStandardGrant, standardOpening.openingCredits)
  )
    return {
      balance,
      credits,
      debits,
      opening: null,
      expected: null,
      difference: null,
      firstDebit,
      source,
    };
  const expected = opening + credits - debits;
  return {
    balance,
    credits,
    debits,
    opening,
    expected,
    difference: balance - expected,
    firstDebit,
    source,
  };
}
