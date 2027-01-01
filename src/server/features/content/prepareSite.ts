import { db } from "@/db";
import { projectContextSections as table } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import type { z } from "zod";
import type { consent } from "./startProjectBrain";
import { AppError } from "@/server/lib/errors";
import {
  hold,
  release,
  assertUsageCreditsAvailable,
  type BillingCustomerContext,
} from "@/server/billing/subscription";
import {
  withRunCredits,
  inReservation,
  runCredits,
  awaitingReceipt,
} from "@/server/billing/runCredits";
import { analyzeSite } from "./siteIntake";
import { initializeBrain, brainSetupStatus, lock } from "./projectBrain";
import { INITIAL_BRAIN_BATCHES } from "@/shared/brainSetup";
export async function prepareSite(
  c: BillingCustomerContext & { projectId: string },
  a: z.infer<typeof consent>,
) {
  const { projectId } = c;
  const key = "system:semantic-index-consent:" + a.requestId;
  const guard = await lock(
    projectId,
    a.requestId,
    "system:semantic-index-consent-lock",
  );
  const id = crypto.randomUUID();
  const cap = a.cap + (a.memory ? INITIAL_BRAIN_BATCHES : 0);
  const where = and(eq(table.projectId, projectId), eq(table.key, key));
  const record = (status: string) => ({
    updatedAt: new Date().toISOString(),
    content: JSON.stringify({ id, cap, status, charged: runCredits() ?? 0 }),
  });
  try {
    const { monthlyRemaining } = await assertUsageCreditsAvailable(
      c.organizationId,
      c,
    );
    const limited = monthlyRemaining !== Number.MAX_SAFE_INTEGER;
    const inserted = await db
      .insert(table)
      .values({ projectId, key, updatedBy: "user", ...record("started") })
      .onConflictDoNothing()
      .returning({ key: table.key });
    if (!inserted.length) throw new AppError("CONFLICT");
    let reserved = false;
    const run = async () => {
      try {
        if (limited) {
          await hold(c, cap, id);
          reserved = true;
        }
        const execute = async () => {
          await analyzeSite(c, a.domain, !!a.version, a.version, a.cap);
          if (a.memory) {
            const jobs: Promise<void>[] = [];
            await initializeBrain(c, a.domain, (job) => jobs.push(job));
            await Promise.all(jobs);
          }
          const partial =
            a.memory && !!(await brainSetupStatus(projectId, a.domain));
          await db
            .update(table)
            .set(record(partial ? "partial" : "completed"))
            .where(where);
          return { partial, charged: runCredits() ?? 0 };
        };
        return limited
          ? await inReservation({ id, customer: c, cap, seq: 0 }, execute)
          : await execute();
      } catch (error) {
        await db
          .update(table)
          .set(record(awaitingReceipt() ? "review" : "failed"))
          .where(where);
        throw error;
      } finally {
        if (reserved && !awaitingReceipt()) await release(id, c);
      }
    };
    return await withRunCredits(run);
  } finally {
    await db.delete(table).where(guard);
  }
}
