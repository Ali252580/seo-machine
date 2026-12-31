import { and, eq, inArray, sql, desc, like, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  supportCases as cases,
  adminEvents,
  organization,
  member,
  user,
  projects,
  spendCaps,
  billingUsage,
} from "@/db/schema";
import { platformRole, auditedChange } from "./admin-actions";
import { AppError } from "@/server/lib/errors";
import {
  capKey,
  capSchema,
  ticketSchema,
  type Cap,
  type Ticket,
} from "@/shared/customerOps";
type Actor = { userId: string; userEmail: string; emailVerified: boolean };
async function requireOwner(actor: Actor) {
  if ((await platformRole(actor)) !== "owner") throw new AppError("FORBIDDEN");
}
export async function saveTicket(actor: Actor, input: Ticket) {
  const role = await platformRole(actor);
  const {
    id,
    customer,
    priority,
    dueDate,
    category,
    status,
    assigned,
    reference,
    reason,
    version,
  } = ticketSchema.parse(input);
  if (role !== "owner") {
    if (role !== "support" || version === 0 || assigned !== actor.userId)
      throw new AppError("FORBIDDEN");
    const [existing] = await db
      .select()
      .from(cases)
      .where(
        and(
          eq(cases.id, id),
          eq(cases.assigned, actor.userId),
          eq(cases.customer, customer),
          eq(cases.version, version),
        ),
      );
    if (
      !existing ||
      existing.category !== category ||
      (existing.priority ?? "normal") !== (priority ?? "normal") ||
      (existing.dueDate ?? "") !== (dueDate ?? "") ||
      existing.reference !== reference
    )
      throw new AppError("FORBIDDEN");
  }
  const [agent] = await db
    .select({
      userId: user.id,
      userEmail: user.email,
      emailVerified: user.emailVerified,
    })
    .from(user)
    .where(eq(user.id, assigned));
  if (!agent || !["owner", "support"].includes(await platformRole(agent)))
    throw new AppError("FORBIDDEN");
  const change = {
    priority: priority ?? "normal",
    dueDate: dueDate || null,
    category,
    status,
    assigned,
    reference,
    updated: new Date().toISOString(),
    version: version + 1,
  };
  await auditedChange(
    {
      actor: actor.userId,
      target: customer,
      action: "case:" + id,
      reason,
      details: JSON.stringify(change),
      previous:
        version === 0
          ? "new"
          : sql`(select status from support_cases where id=${id} and customer=${customer} and version=${version})`,
      result: status,
    },
    (tx) =>
      version === 0
        ? tx.insert(cases).values({ ...change, id, customer })
        : tx
            .update(cases)
            .set(change)
            .where(
              and(
                eq(cases.id, id),
                eq(cases.customer, customer),
                eq(cases.version, version),
              ),
            ),
  );
}
export async function saveCap(actor: Actor, input: Cap) {
  await requireOwner(actor);
  const data = capSchema.parse(input);
  const { org, scope, subject, amount, reason } = data;
  const [found] =
    scope === "user"
      ? await db
          .select({ id: member.id })
          .from(member)
          .where(
            and(eq(member.organizationId, org), eq(member.userId, subject)),
          )
      : scope === "project"
        ? await db
            .select({ id: projects.id })
            .from(projects)
            .where(
              and(eq(projects.organizationId, org), eq(projects.id, subject)),
            )
        : await db
            .select({ id: organization.id })
            .from(organization)
            .where(and(eq(organization.id, subject), eq(organization.id, org)));
  if (!found) throw new AppError("NOT_FOUND");
  const id = capKey(data);
  await auditedChange(
    {
      actor: actor.userId,
      target: org,
      action: "limit:" + scope,
      details: id,
      reason,
      previous: sql`coalesce((select cast(amount as text) from spend_caps where id=${id}),'unlimited')`,
      result: String(amount ?? "unlimited"),
    },
    (tx) =>
      amount === null
        ? tx.delete(spendCaps).where(eq(spendCaps.id, id))
        : tx
            .insert(spendCaps)
            .values({ id, scope, org, subject, amount })
            .onConflictDoUpdate({ target: spendCaps.id, set: { amount } }),
    "wallet:" + org,
  );
}
export async function customerOps(
  customer: string | undefined,
  orgs: string[],
) {
  const start = new Date().toISOString().slice(0, 7) + "-01";
  const end = new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7), 1))
    .toISOString()
    .slice(0, 10);
  const [tickets, notes, caps, spent] = await Promise.all([
    customer
      ? db
          .select()
          .from(cases)
          .where(eq(cases.customer, customer))
          .orderBy(desc(cases.updated))
      : [],
    customer
      ? db
          .select({
            action: adminEvents.action,
            reason: adminEvents.reason,
            at: adminEvents.createdAt,
            status: adminEvents.result,
            actor: adminEvents.actor,
          })
          .from(adminEvents)
          .where(
            and(
              eq(adminEvents.target, customer),
              like(adminEvents.action, "case:%"),
            ),
          )
          .orderBy(desc(adminEvents.createdAt))
      : [],
    orgs.length
      ? db.select().from(spendCaps).where(inArray(spendCaps.org, orgs))
      : [],
    orgs.length
      ? db
          .select({
            org: billingUsage.organizationId,
            actor: billingUsage.userId,
            project: billingUsage.projectId,
            amount: sql<number>`sum(${billingUsage.chargedCredits})`.mapWith(
              Number,
            ),
          })
          .from(billingUsage)
          .where(
            and(
              inArray(billingUsage.organizationId, orgs),
              gte(billingUsage.createdAt, start),
              lt(billingUsage.createdAt, end),
            ),
          )
          .groupBy(
            billingUsage.organizationId,
            billingUsage.userId,
            billingUsage.projectId,
          )
      : [],
  ]);
  return { tickets, notes, caps, spent, start };
}
