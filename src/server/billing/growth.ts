import type { z } from "zod";
import { and, eq, inArray, ne, sql, min } from "drizzle-orm";
import { db } from "@/db";
import {
  session,
  productDays,
  growthExclusions,
  directoryViews,
  billingPayments,
  billingUsage,
  audits,
  gscConnections,
} from "@/db/schema";
import { exclusionChange, viewChange, viewFilters } from "@/shared/growth";
import { AppError } from "@/server/lib/errors";
import { platformRole, auditedChange } from "./admin-actions";
type Actor = { userId: string; userEmail: string; emailVerified: boolean };
async function authorize(actor: Actor) {
  if ((await platformRole(actor)) !== "owner") throw new AppError("FORBIDDEN");
}
export async function savedViews(actor: Actor) {
  await authorize(actor);
  const rows = await db
    .select()
    .from(directoryViews)
    .where(eq(directoryViews.owner, actor.userId))
    .orderBy(directoryViews.name);
  return rows.map(({ id, name, filters }) => ({
    id,
    name,
    filters: viewFilters.parse(JSON.parse(filters)),
  }));
}
export async function modifyView(
  actor: Actor,
  data: z.infer<typeof viewChange>,
) {
  await authorize(actor);
  const command = viewChange.parse(data);
  if (command.op === "remove") {
    await db
      .delete(directoryViews)
      .where(
        and(
          eq(directoryViews.owner, actor.userId),
          eq(directoryViews.id, command.id),
        ),
      );
    return;
  }
  await db.insert(directoryViews).values({
    id: crypto.randomUUID(),
    owner: actor.userId,
    name: command.name,
    filters: JSON.stringify(command.filters),
  });
}
export async function excludeAccount(
  actor: Actor,
  data: z.infer<typeof exclusionChange>,
) {
  await authorize(actor);
  const { uid, reason, exclude } = exclusionChange.parse(data);
  await auditedChange(
    {
      actor: actor.userId,
      target: uid,
      reason,
      action: "internal",
      previous: sql`case when exists(select 1 from growth_exclusions where uid=${uid}) then 'on' else 'off' end`,
      result: exclude ? "on" : "off",
    },
    (tx) =>
      exclude
        ? tx.insert(growthExclusions).values({ uid }).onConflictDoNothing()
        : tx.delete(growthExclusions).where(eq(growthExclusions.uid, uid)),
  );
}
export async function growthFacts(actor: Actor) {
  await authorize(actor);
  const [excluded, days, logins, usage, reports, links, payments] =
    await Promise.all([
      db.select().from(growthExclusions),
      db
        .select({
          uid: productDays.uid,
          at: productDays.at,
          kind: productDays.kind,
        })
        .from(productDays),
      db.select({ uid: session.userId, at: session.createdAt }).from(session),
      db
        .selectDistinct({
          uid: billingUsage.userId,
          at: sql<string>`substr(${billingUsage.createdAt},1,10)`,
        })
        .from(billingUsage)
        .where(ne(billingUsage.userId, "system")),
      db
        .select({
          uid: audits.startedByUserId,
          at: audits.completedAt,
          status: audits.status,
          count: audits.pagesCrawled,
        })
        .from(audits),
      db
        .select({
          uid: gscConnections.connectedByUserId,
          at: gscConnections.createdAt,
        })
        .from(gscConnections),
      db
        .select({
          org: billingPayments.organizationId,
          at: min(billingPayments.settledAt),
        })
        .from(billingPayments)
        .where(
          and(
            eq(billingPayments.status, "credited"),
            inArray(billingPayments.provider, [
              "nextpay",
              "zarinpal",
              "usdt_trc20",
            ]),
          ),
        )
        .groupBy(billingPayments.organizationId),
    ]);
  return {
    excluded: excluded.map((e) => e.uid),
    payments,
    events: [
      ...days,
      ...logins.map((e) => ({
        uid: e.uid,
        at: e.at.toISOString(),
        kind: "sign_in_success",
      })),
      ...usage.map((e) => ({ ...e, kind: "usage" })),
      ...links.map((e) => ({ ...e, kind: "google_connected" })),
      ...reports.flatMap((e) =>
        e.at &&
        (e.status === "failed" || (e.status === "completed" && e.count > 0))
          ? [
              {
                uid: e.uid,
                at: e.at,
                kind: e.status === "failed" ? "job_failed" : "report_completed",
              },
            ]
          : [],
      ),
    ].filter((e) => e.uid !== "system"),
  };
}
