import { db } from "@/db";
import {
  walletChecks,
  organization,
  billingPayments,
  spendHolds,
  adminEvents,
} from "@/db/schema";
import { desc, eq, inArray, count, lt } from "drizzle-orm";
import { z } from "zod";
import { walletRows, compareWallet } from "./recovery";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { platformRole } from "./admin-actions";
import type { Actor } from "@/shared/teamAdmin";
import { AppError } from "@/server/lib/errors";

const statsSchema = z.object({
  missing: z.number(),
  negative: z.number(),
  verified: z.number(),
  expired: z.number(),
  legacy: z.number(),
});
const issuesSchema = z.array(
  z.object({ id: z.string(), difference: z.number().int() }),
);
// Both daily schedulers and the panel fallback share one UTC reporting day.
export async function checkWalletsOnce(
  origin: "cron" | "panel",
  now = new Date(),
) {
  try {
    await snapshot(origin, now);
  } catch (error) {
    await db
      .insert(adminEvents)
      .values({
        id: crypto.randomUUID(),
        action: "wallet_check_failed",
        actor: "system",
        target: origin,
        previous: "pending",
        result: "failed",
        reason: "بررسی کیف پول کامل نشد",
        createdAt: now.toISOString(),
      })
      .catch(() => console.error("Wallet check log unavailable"));
    throw error;
  }
}
async function snapshot(origin: "cron" | "panel", now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const [existing] = await db
    .select({ day: walletChecks.day })
    .from(walletChecks)
    .where(eq(walletChecks.day, day));
  if (existing) return;
  const [rows, accounts, [verified], [expired]] = await Promise.all([
    walletRows(),
    db.select({ id: organization.id }).from(organization),
    db
      .select({ n: count() })
      .from(billingPayments)
      .where(eq(billingPayments.status, "verified")),
    db
      .select({ n: count() })
      .from(spendHolds)
      .where(lt(spendHolds.expires, now.toISOString())),
  ]);
  const known = new Set(rows.map((w) => w.id));
  const missing = accounts.filter((a) => !known.has(a.id)).length;
  const issues: z.infer<typeof issuesSchema> = [];
  let unknown = missing,
    legacy = 0;
  for (const row of rows) {
    const { difference, source } = compareWallet(row);
    if (source === "standard" && difference !== null) legacy++;
    if (difference === null) unknown++;
    else if (difference !== 0) issues.push({ id: row.id, difference });
  }
  // Publish only a complete snapshot. Concurrent retries cannot replace it.
  await db
    .insert(walletChecks)
    .values({
      day,
      origin,
      total: rows.length + missing,
      unknown,
      stats: JSON.stringify({
        missing,
        legacy,
        negative: rows.filter((r) => r.balance < 0).length,
        verified: verified?.n ?? 0,
        expired: expired?.n ?? 0,
      }),
      checkedAt: now.toISOString(),
      issues: JSON.stringify(issues),
    })
    .onConflictDoNothing();
}

export async function scheduledWalletCheck() {
  try {
    await (await import("./settlement")).resumeSettlements();
  } catch {
    console.error("Bank settlement retry failed");
  }

  try {
    await checkWalletsOnce("cron");
  } catch {
    console.error("Daily wallet check failed; leaving the day open for retry");
  }
}

export async function walletAlerts(actor: Actor, now = new Date()) {
  if ((await platformRole(actor)) !== "owner") throw new AppError("FORBIDDEN");
  const configured =
    process.env.VERCEL !== "1" ||
    Boolean(await getOptionalEnvValue("CRON_SECRET"));
  const latest = () =>
    db.select().from(walletChecks).orderBy(desc(walletChecks.day)).limit(7);
  let history = await latest();
  const due = now.toISOString().slice(0, 10);
  let failed = false;
  // Bootstrap the production dashboard, or catch up after a missed schedule.
  if (!history.length || (history[0]?.day !== due && now.getUTCHours() >= 6)) {
    try {
      await checkWalletsOnce("panel", now);
      history = await latest();
    } catch {
      failed = true;
    }
  }
  const runs = history.map((row) => ({
    ...row,
    stats: row.stats
      ? (statsSchema.safeParse(JSON.parse(row.stats)).data ?? null)
      : null,
    issues: issuesSchema.parse(JSON.parse(row.issues)),
  }));
  const ids = [...new Set(runs.flatMap((row) => row.issues.map((i) => i.id)))];
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 75) {
    const orgs = await db
      .select({ id: organization.id, name: organization.name })
      .from(organization)
      .where(inArray(organization.id, ids.slice(i, i + 75)));
    for (const org of orgs) names.set(org.id, org.name);
  }
  return {
    configured,
    failed,
    runs: runs.map((run) => ({
      ...run,
      issues: run.issues.map((item) => ({
        ...item,
        name: names.get(item.id) ?? null,
      })),
    })),
  };
}
