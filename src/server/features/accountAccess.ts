import { and, eq } from "drizzle-orm";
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
    .where(eq(restrictions.userId, userId));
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
  enabled: boolean,
) {
  const isAdmin = await platformAdminCheck();
  if (!isAdmin(admin) || id === admin.userId) throw new AppError("FORBIDDEN");
  const [account] = await db
    .select({ userEmail: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, id))
    .limit(1);
  if (!account) throw new AppError("NOT_FOUND");
  if (isAdmin(account)) throw new AppError("FORBIDDEN");
  if (enabled)
    await db
      .delete(restrictions)
      .where(and(eq(restrictions.userId, id), eq(restrictions.scope, scope)));
  else
    await db
      .insert(restrictions)
      .values({
        userId: id,
        scope,
        changedBy: admin.userId,
        changedAt: new Date().toISOString(),
      })
      .onConflictDoNothing();
  return { scope, enabled };
}
