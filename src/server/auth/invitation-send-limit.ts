import { lt, sql } from "drizzle-orm";
import { runBatch } from "@/db/runBatch";
import { inviteBudget } from "@/db/schema";
import { AppError } from "@/server/lib/errors";

// Same daily budget for support and self-service. Conditional failure rolls both increments back.
export async function consumeInvitationSendBudget(org: string, email: string) {
  const day = new Date().toISOString().slice(0, 10);
  const recipient = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(email.trim().toLowerCase()),
      ),
    ),
  ).join(".");
  const limits = [
    { id: JSON.stringify([org, day]), cap: 50 },
    { id: JSON.stringify([org, day, recipient]), cap: 5 },
  ];
  try {
    await runBatch((tx) => [
      tx.delete(inviteBudget).where(lt(inviteBudget.day, day)),
      ...limits.map((l) =>
        tx
          .insert(inviteBudget)
          .values({ ...l, day, used: 1 })
          .onConflictDoUpdate({
            target: inviteBudget.id,
            set: { used: sql`${inviteBudget.used}+1` },
          }),
      ),
    ]);
  } catch (error) {
    if (
      /invite_daily_cap/i.test(
        String(error instanceof Error ? (error.cause ?? error) : error),
      )
    )
      throw new AppError("RATE_LIMITED");
    throw error;
  }
}
