import { db } from "@/db";
import { adminEvents as events, organization } from "@/db/schema";
import { and, eq, gt, sql, desc } from "drizzle-orm";
import { event } from "./admin-actions";
import { type AdminRole } from "@/shared/adminActions";
import { creditInput, type CreditInput } from "@/shared/creditRequest";
import { creditAmount } from "@/shared/wallet";
import { AppError } from "@/server/lib/errors";
import { threshold as readThreshold } from "./finance-control";
import { grantAdminWalletCredit } from "./admin-credit";
const cutoff = () => new Date(Date.now() - 86400000).toISOString();
const requestId = (id: string) => "request:" + id;
export async function submitCredit(
  actor: string,
  role: AdminRole,
  data: CreditInput,
) {
  if (role !== "owner" && role !== "finance") throw new AppError("FORBIDDEN");
  const credits = creditAmount(
    data.amount,
    data.currency,
    data.expectedRate ?? null,
  );
  if (!credits) throw new AppError("VALIDATION_ERROR");
  const threshold = await readThreshold();
  if (role === "owner" && !(threshold > 0 && credits >= threshold)) {
    await grantAdminWalletCredit({ ...data, adminId: actor });
    return { queued: false };
  }
  const id = requestId(data.id),
    details = JSON.stringify(data);
  await db
    .insert(events)
    .values(
      event(
        {
          actor,
          target: data.organizationId,
          action: "credit_request",
          previous: String(data.expectedBalance),
          result: String(data.expectedBalance + credits),
          reason: data.reason,
          details,
        },
        id,
      ),
    )
    .onConflictDoNothing();
  const [saved] = await db.select().from(events).where(eq(events.id, id));
  if (saved?.actor !== actor || saved.details !== details)
    throw new AppError("VALIDATION_ERROR");
  return { queued: true };
}
export async function pending() {
  const rows = await db
    .select({
      name: organization.name,
      actor: events.actor,
      details: events.details,
      at: events.createdAt,
      result: events.result,
    })
    .from(events)
    .innerJoin(organization, eq(events.target, organization.id))
    .where(
      and(
        eq(events.action, "credit_request"),
        gt(events.createdAt, cutoff()),
        sql`not exists(select 1 from admin_events decision where ('request:' || decision.id)=${events.id})`,
      ),
    )
    .orderBy(desc(events.createdAt));
  return rows.map(({ details, ...r }) => ({
    ...r,
    ...creditInput.parse(JSON.parse(details ?? "null")),
  }));
}
export async function decideCredit(
  actor: string,
  decision: { id: string; approve: boolean; reason: string },
) {
  const [request] = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.action, "credit_request"),
        eq(events.id, requestId(decision.id)),
        gt(events.createdAt, cutoff()),
      ),
    );
  if (!request || actor === request.actor) throw new AppError("FORBIDDEN");
  const data = creditInput.parse(JSON.parse(request.details ?? "null"));
  if (data.id !== decision.id || data.organizationId !== request.target)
    throw new AppError("FORBIDDEN");
  // Both decisions compete for one event primary key. Credit and its event commit atomically.
  if (decision.approve)
    await grantAdminWalletCredit({
      ...data,
      adminId: actor,
      reason: decision.reason,
    });
  else
    await db.insert(events).values(
      event(
        {
          actor,
          target: request.target,
          action: "credit_rejected",
          reason: decision.reason,
          previous: "requested",
          result: "rejected",
        },
        decision.id,
      ),
    );
}
