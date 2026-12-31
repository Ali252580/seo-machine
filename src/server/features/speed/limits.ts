import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { adminLocks } from "@/db/schema";
import { auditedChange } from "@/server/billing/admin-actions";

const key = "system:speed:limits";
export const limitsInput = z
  .object({
    psiMinute: z.number().int().min(1).max(30),
    project: z.number().int().min(0).max(25000),
    psi: z.number().int().min(0).max(25000),
  })
  .strict()
  .refine((v) => v.project <= v.psi);

export async function storedLimits() {
  const [row] = await db
    .select({ stamp: adminLocks.stamp })
    .from(adminLocks)
    .where(eq(adminLocks.target, key));
  return row ? limitsInput.parse(JSON.parse(row.stamp)) : null;
}
export async function saveLimits(
  actor: string,
  input: z.infer<typeof limitsInput>,
) {
  const limits = limitsInput.parse(input);
  const stamp = JSON.stringify(limits);
  await auditedChange(
    {
      action: "speed-quota",
      target: key,
      actor,
      reason: "تنظیم سقف درخواست‌های PageSpeed",
      previous: sql`coalesce((select stamp from admin_locks where target=${key}), 'default')`,
      result: stamp,
    },
    (tx) =>
      tx
        .insert(adminLocks)
        .values({ target: key, stamp })
        .onConflictDoUpdate({ target: adminLocks.target, set: { stamp } }),
    key + ":edit",
  );
}
