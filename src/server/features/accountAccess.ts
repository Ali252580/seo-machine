import { activeRule, priorAccess } from "./accessRules";
import { changeWindow, type AccessDays } from "@/shared/accessWindow";
import { and, eq, isNull, gt, or } from "drizzle-orm";
import { db } from "@/db";
import { accountRestrictions as restrictions, user } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import type { Scope } from "@/shared/accountAccess";
import { platformAdminCheck } from "./liveRankAccess";
type Identity = { userId: string; userEmail: string; emailVerified: boolean };
export async function readRestrictions(userId: string) {
  const rows = await db
    .select({ scope: restrictions.scope })
    .from(restrictions)
    .where(and(eq(restrictions.userId, userId), activeRule(restrictions)));
  if (!rows.length) return [];
  const [account] = await db
    .select({ userEmail: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (account && (await platformAdminCheck())(account)) return [];
  return rows.map((r) => r.scope);
}
export async function changeAccess(
  admin: Identity,
  id: string,
  scope: Scope,
  {
    enabled,
    reason,
    days,
  }: { enabled: boolean; reason: string; days?: AccessDays },
) {
  if (scope === "account" && days !== undefined)
    throw new AppError("VALIDATION_ERROR");
  const isAdmin = await platformAdminCheck();
  if (!isAdmin(admin) || id === admin.userId) throw new AppError("FORBIDDEN");
  const [account] = await db
    .select({ userEmail: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, id))
    .limit(1);
  if (!account) throw new AppError("NOT_FOUND");
  if (isAdmin(account)) throw new AppError("FORBIDDEN");
  const { auditedChange } = await import("@/server/billing/admin-actions");

  const { stamp, expiresAt, resumeAt, details } = changeWindow(days, enabled);
  const match = and(eq(restrictions.userId, id), eq(restrictions.scope, scope));
  const current = and(match, activeRule(restrictions, stamp));
  const rule = db
    .select({ id: restrictions.userId })
    .from(restrictions)
    .where(
      expiresAt
        ? and(
            match,
            or(
              isNull(restrictions.expiresAt),
              gt(restrictions.expiresAt, stamp),
            ),
          )
        : current,
    );
  const pause = resumeAt
    ? db
        .select({ id: restrictions.userId })
        .from(restrictions)
        .where(and(current, isNull(restrictions.expiresAt)))
    : undefined;
  const fields = {
    changedBy: admin.userId,
    changedAt: stamp,
    expiresAt,
    resumeAt,
  };
  await auditedChange(
    {
      actor: admin.userId,
      action: "access:" + scope,
      target: id,
      reason,
      previous: priorAccess(rule, true, pause, !!expiresAt),
      details,
      result: enabled ? "on" : "off",
    },
    (tx) =>
      resumeAt
        ? tx.update(restrictions).set(fields).where(match)
        : enabled
          ? tx.delete(restrictions).where(match)
          : tx
              .insert(restrictions)
              .values({ userId: id, scope, ...fields })
              .onConflictDoUpdate({
                target: [restrictions.userId, restrictions.scope],
                set: fields,
              }),
  );
  return { scope, enabled };
}
