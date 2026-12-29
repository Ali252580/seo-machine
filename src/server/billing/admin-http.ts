import { z } from "zod";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import { requireHostedSession } from "@/middleware/ensure-user/hosted";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import { isVerifiedPlatformAdmin } from "@/server/billing/platform-admin";
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) =>
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
  );
export const reportRange = z
  .object({ from: day, to: day })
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
      emailVerified: account.emailVerified === true,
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

export function groupRestrictions(rows: { userId: string; scope: string }[]) {
  const result = new Map<string, string[]>();
  for (const r of rows) {
    const list = result.get(r.userId) ?? [];
    list.push(r.scope);
    result.set(r.userId, list);
  }
  return result;
}
