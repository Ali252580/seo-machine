import { activeRule, priorAccess } from "./accessRules";
import { changeWindow, type AccessDays } from "@/shared/accessWindow";
import { db } from "@/db";
import { accountRestrictions, liveRankGrants, user } from "@/db/schema";
import { and, eq, isNull, gt, or, inArray } from "drizzle-orm";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { isVerifiedPlatformAdmin } from "@/server/billing/platform-admin";
import { AppError } from "@/server/lib/errors";

export async function platformAdminCheck() {
  const [configured, designated] = await Promise.all([
    getOptionalEnvValue("PLATFORM_ADMIN_EMAILS"),
    getOptionalEnvValue("PLATFORM_ADMIN_ADDITIONAL_EMAILS"),
  ]);
  return (identity: Parameters<typeof isVerifiedPlatformAdmin>[0]) =>
    isVerifiedPlatformAdmin(identity, configured, designated);
}

export async function liveAllowed(userId: string) {
  const [account] = await db
    .select({
      userEmail: user.email,
      emailVerified: user.emailVerified,
      granted: liveRankGrants.userId,
      disabled: accountRestrictions.scope,
    })
    .from(user)
    .leftJoin(
      accountRestrictions,
      and(
        eq(accountRestrictions.userId, user.id),
        inArray(accountRestrictions.scope, ["account", "rank-tracking"]),
        activeRule(accountRestrictions),
      ),
    )
    .leftJoin(
      liveRankGrants,
      and(eq(liveRankGrants.userId, user.id), activeRule(liveRankGrants)),
    )
    .where(eq(user.id, userId))
    .limit(1);
  return (
    !!account &&
    !account.disabled &&
    (account.granted === userId || (await platformAdminCheck())(account))
  );
}

export async function requireLive(userId: string) {
  if (!(await liveAllowed(userId))) throw new AppError("FORBIDDEN");
}

export async function grantLive(
  admin: { userId: string; userEmail: string; emailVerified: boolean },
  id: string,
  enabled: boolean,
  reason: string,
  days?: AccessDays,
) {
  const isAdmin = await platformAdminCheck();
  if (!isAdmin(admin)) throw new AppError("FORBIDDEN");
  const [account] = await db
    .select({ userEmail: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, id))
    .limit(1);
  if (!account) throw new AppError("NOT_FOUND");
  if (isAdmin(account)) throw new AppError("VALIDATION_ERROR");
  const { auditedChange } = await import("@/server/billing/admin-actions");

  const { stamp, expiresAt, resumeAt, details } = changeWindow(days, !enabled);
  const match = eq(liveRankGrants.userId, id);
  const current = and(match, activeRule(liveRankGrants, stamp));
  const rule = db
    .select({ id: liveRankGrants.userId })
    .from(liveRankGrants)
    .where(
      expiresAt
        ? and(
            match,
            or(
              isNull(liveRankGrants.expiresAt),
              gt(liveRankGrants.expiresAt, stamp),
            ),
          )
        : current,
    );
  const pause = resumeAt
    ? db
        .select({ id: liveRankGrants.userId })
        .from(liveRankGrants)
        .where(and(current, isNull(liveRankGrants.expiresAt)))
    : undefined;
  const fields = {
    grantedBy: admin.userId,
    grantedAt: stamp,
    expiresAt,
    resumeAt,
  };
  await auditedChange(
    {
      actor: admin.userId,
      action: "access:live-rank",
      target: id,
      reason,
      previous: priorAccess(rule, false, pause, !!expiresAt),
      details,
      result: enabled ? "on" : "off",
    },
    (tx) =>
      resumeAt
        ? tx.update(liveRankGrants).set(fields).where(match)
        : !enabled
          ? tx.delete(liveRankGrants).where(match)
          : tx
              .insert(liveRankGrants)
              .values({ userId: id, ...fields })
              .onConflictDoUpdate({
                target: liveRankGrants.userId,
                set: fields,
              }),
  );
  return { enabled };
}
