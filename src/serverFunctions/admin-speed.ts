import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireAuthenticatedContext } from "./middleware";
import { canAccessAdminBilling } from "@/server/billing/admin-http";
import { AppError } from "@/server/lib/errors";
import { limitsInput, saveLimits } from "@/server/features/speed/limits";
import { config } from "@/server/features/speed/provider";
import { speedUsage } from "@/server/features/speed/storage";
async function successful(day: string) {
  const { db } = await import("@/db");
  const { billingUsage: u } = await import("@/db/schema");
  const { sql, and, inArray, gte, lt, count } = await import("drizzle-orm");
  const to = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
  const rows = await db
    .select({
      device: u.device,
      provider: u.provider,
      runs: count(),
      credits: sql<number>`coalesce(sum(${u.chargedCredits}),0)`.mapWith(
        Number,
      ),
      today:
        sql<number>`sum(case when ${u.createdAt}>=${day} then 1 else 0 end)`.mapWith(
          Number,
        ),
      todayCredits:
        sql<number>`sum(case when ${u.createdAt}>=${day} then ${u.chargedCredits} else 0 end)`.mapWith(
          Number,
        ),
    })
    .from(u)
    .where(
      and(
        inArray(u.provider, ["pagespeed", "direct_speed"]),
        gte(u.createdAt, day.slice(0, 7) + "-01"),
        lt(u.createdAt, to),
      ),
    )
    .groupBy(u.provider, u.device)
    .orderBy(u.provider, u.device);
  const psi = rows.filter((r) => r.provider === "pagespeed");
  return {
    runs: psi.reduce((n, r) => n + r.today, 0),
    credits: psi.reduce((n, r) => n + r.todayCredits, 0),
    rows,
  };
}
async function settings() {
  const [state, usage] = await Promise.all([config(), speedUsage()]);
  return {
    psiMinute: state.caps.psiMinute,
    project: state.caps.project,
    psi: state.caps.psi,
    hasKey: !!state.psi,
    fromAdmin: state.fromAdmin,
    enabled: state.enabled,
    ...usage,
    receipts: await successful(usage.day),
  };
}
export const getPageSpeedLimits = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    return settings();
  });
export const setPageSpeedLimits = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(limitsInput)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    await saveLimits(context.userId, data);
    return settings();
  });
