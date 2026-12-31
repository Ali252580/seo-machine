import { eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  user,
  adminEvents,
  adminLocks,
  adminStaff,
  accountRestrictions,
} from "@/db/schema";
import { platformAdminCheck } from "@/server/features/liveRankAccess";
import { AppError } from "@/server/lib/errors";
import { reasonSchema, type AdminRole } from "@/shared/adminActions";
type Actor = { userId?: string; userEmail: string; emailVerified: boolean };
export async function platformRole(actor: Actor): Promise<AdminRole> {
  if (!actor.emailVerified) return "user";
  if ((await platformAdminCheck())(actor)) return "owner";
  if (!actor.userId) return "user";
  const [staff] = await db
    .select({ role: adminStaff.role })
    .from(adminStaff)
    .where(eq(adminStaff.userId, actor.userId))
    .limit(1);
  if (!staff) return "user";
  const [blocked] = await db
    .select({ scope: accountRestrictions.scope })
    .from(accountRestrictions)
    .where(
      sql`${accountRestrictions.userId}=${actor.userId} AND ${accountRestrictions.scope}='account'`,
    )
    .limit(1);
  return blocked ? "user" : staff.role;
}
type Change = {
  actor: string;
  action: string;
  target: string;
  reason: string;
  previous: string | SQL;
  result: string | SQL;
  details?: string;
};
export function event(change: Change, id: string = crypto.randomUUID()) {
  return {
    ...change,
    reason: reasonSchema.parse(change.reason),
    id,
    createdAt: new Date().toISOString(),
  };
}
export async function auditedChange(
  change: Change,
  build?: (tx: typeof db) => Promise<unknown>,
  lock = change.target,
) {
  const { runBatch } = await import("@/db/runBatch");
  const record = event(change);
  // Serialize by account before reading previous state, including first-time grants.
  await runBatch((tx) => [
    tx
      .insert(adminLocks)
      .values({ target: lock, stamp: record.id })
      .onConflictDoUpdate({
        target: adminLocks.target,
        set: { stamp: record.id },
      }),
    tx.insert(adminEvents).values(record),
    ...(build ? [build(tx)] : []),
  ]);
}
export async function assignRole(
  actor: Actor & { userId: string },
  target: string,
  role: Exclude<AdminRole, "owner">,
  reason: string,
  expected?: Exclude<AdminRole, "owner">,
) {
  const owner = await platformAdminCheck();
  if (!owner(actor) || actor.userId === target) throw new AppError("FORBIDDEN");
  const [row] = await db
    .select({ userEmail: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, target))
    .limit(1);
  if (!row) throw new AppError("NOT_FOUND");
  if (owner(row) || (!row.emailVerified && role !== "user"))
    throw new AppError("FORBIDDEN");
  const current = sql`coalesce((select role from admin_staff where user_id=${target}), 'user')`;
  await auditedChange(
    {
      actor: actor.userId,
      action: "role",
      target,
      reason,
      previous: expected
        ? sql`case when ${current}=${expected} then ${current} end`
        : current,
      result: role,
    },
    (tx) =>
      role === "user"
        ? tx.delete(adminStaff).where(eq(adminStaff.userId, target))
        : tx
            .insert(adminStaff)
            .values({ userId: target, role })
            .onConflictDoUpdate({ target: adminStaff.userId, set: { role } }),
  );
}
