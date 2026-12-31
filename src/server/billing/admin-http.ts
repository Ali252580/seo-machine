import { AUTUMN_SEO_DATA_CREDITS_PER_USD } from "@/shared/billing";
import { z } from "zod";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import { requireHostedSession } from "@/middleware/ensure-user/hosted";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import { isVerifiedPlatformAdmin } from "@/server/billing/platform-admin";
import { ruleActive, type AccessWindow } from "@/shared/accessWindow";

export function creditedTotal(
  payments: { status: string; provider: string; amountCredits: number }[],
  manual: boolean,
) {
  return (
    payments
      .filter(
        (p) =>
          p.status === "credited" && (p.provider === "admin_credit") === manual,
      )
      .reduce((sum, p) => sum + p.amountCredits, 0) /
    AUTUMN_SEO_DATA_CREDITS_PER_USD
  );
}

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) =>
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
  );
export const reportRange = z
  .object({
    from: day,
    to: day,
    zone: z.enum(["UTC", "Asia/Tehran"]).optional(),
  })
  .refine(({ from, to }) => {
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    return days >= 0 && days <= 366;
  }, "بازهٔ گزارش باید بین صفر تا ۳۶۶ روز باشد.");

export async function getAdminIdentity(headers: Headers) {
  if (await isHostedServerAuthMode()) {
    const { user: account } = await requireHostedSession(headers, {
      query: { disableRefresh: true },
    });
    return {
      userId: account.id,
      userEmail: account.email,
      emailVerified: account.emailVerified,
    };
  }
  return resolveUserContextFromHeaders(headers);
}

export function adminResponse(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function canAccessAdminBilling(
  identity: Parameters<typeof isVerifiedPlatformAdmin>[0],
) {
  const [configured, designated] = await Promise.all([
    getOptionalEnvValue("PLATFORM_ADMIN_EMAILS"),
    getOptionalEnvValue("PLATFORM_ADMIN_ADDITIONAL_EMAILS"),
  ]);
  return isVerifiedPlatformAdmin(identity, configured, designated);
}

export function groupRestrictions(
  rows: (AccessWindow & { userId: string; scope: string })[],
) {
  const now = new Date().toISOString();
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const items = groups.get(row.userId) ?? [];
    items.push(row);
    groups.set(row.userId, items);
  }
  return (user: {
    id: string;
    grant: string | null;
    expiresAt: string | null;
    resumeAt: string | null;
  }) => {
    const rules = groups.get(user.id) ?? [];
    const blocked = rules
      .filter((row) => ruleActive(row, now))
      .map((row) => row.scope);
    const windows: Record<string, string> = {};
    for (const row of rules) {
      const until = row.expiresAt ?? row.resumeAt;
      if (until && until > now) windows[row.scope] = until;
    }
    const until = user.expiresAt ?? user.resumeAt;
    if (user.grant && until && until > now) windows["live-rank"] = until;
    return {
      blocked,
      accessWindows: windows,
      liveRankEnabled: !!user.grant && ruleActive(user, now),
    };
  };
}
