import { db } from "@/db";
import { accountRestrictions, liveRankGrants, user } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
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
        eq(accountRestrictions.scope, "account"),
      ),
    )
    .leftJoin(liveRankGrants, eq(liveRankGrants.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1);
  return (
    !!account &&
    ((!account.disabled && account.granted === userId) ||
      (await platformAdminCheck())(account))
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
  await auditedChange(
    {
      actor: admin.userId,
      action: "access:live-rank",
      target: id,
      reason,
      previous: sql`case when exists(select 1 from live_rank_grants where user_id=${id}) then 'on' else 'off' end`,
      result: enabled ? "on" : "off",
    },
    (tx) =>
      enabled
        ? tx
            .insert(liveRankGrants)
            .values({
              userId: id,
              grantedBy: admin.userId,
              grantedAt: new Date().toISOString(),
            })
            .onConflictDoNothing()
        : tx.delete(liveRankGrants).where(eq(liveRankGrants.userId, id)),
  );
  return { enabled };
}
