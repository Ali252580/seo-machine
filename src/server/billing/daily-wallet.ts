import { db } from "@/db";
import { walletChecks, organization } from "@/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { walletRows, compareWallet } from "./recovery";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { platformRole } from "./admin-actions";
import type { Actor } from "@/shared/teamAdmin";
import { AppError } from "@/server/lib/errors";

const issuesSchema = z.array(
  z.object({ id: z.string(), difference: z.number().int() }),
);
// Both daily schedulers and the panel fallback share one UTC reporting day.
export async function checkWalletsOnce(
  origin: "cron" | "panel",
  now = new Date(),
) {
  const day = now.toISOString().slice(0, 10);
  const [existing] = await db
    .select({ day: walletChecks.day })
    .from(walletChecks)
    .where(eq(walletChecks.day, day));
  if (existing) return;
  const rows = await walletRows();
  const issues: z.infer<typeof issuesSchema> = [];
  let unknown = 0;
  for (const row of rows) {
    const { difference } = compareWallet(row);
    if (difference === null) unknown++;
    else if (difference !== 0) issues.push({ id: row.id, difference });
  }
  // Publish only a complete snapshot. Concurrent retries cannot replace it.
  await db
    .insert(walletChecks)
    .values({
      day,
      origin,
      total: rows.length,
      unknown,
      checkedAt: now.toISOString(),
      issues: JSON.stringify(issues),
    })
    .onConflictDoNothing();
}

export async function scheduledWalletCheck() {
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
