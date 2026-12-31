import { financeBounds, type FinanceRange } from "@/shared/financeRange";
import { customerHealth } from "./customer-health";
import { max, and, desc, eq, gte, lt, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  session,
  supportCases,
  adminEvents,
  organization,
  billingCustomerStatus,
  member,
  user,
  projects,
  gscConnections,
  billingUsage,
} from "@/db/schema";
import { getWalletQuote } from "./wallet-exchange-rate";
export type StaffView = Awaited<ReturnType<typeof staffView>>;
export async function staffView(
  role: "support" | "finance",
  range: FinanceRange,
  viewer: string,
) {
  if (role === "support") {
    const [health, recent] = await Promise.all([
      customerHealth(),
      db
        .select({ uid: session.userId, at: max(session.createdAt) })
        .from(session)
        .groupBy(session.userId),
    ]);
    const last = new Map(recent.map((row) => [row.uid, row.at?.toISOString()]));
    const assigned = await db
      .select({
        id: supportCases.id,
        version: supportCases.version,
        assigned: supportCases.assigned,
        reference: supportCases.reference,
        customer: supportCases.customer,
        status: supportCases.status,
        priority: supportCases.priority,
        dueDate: supportCases.dueDate,
        category: supportCases.category,
        updated: supportCases.updated,
      })
      .from(supportCases)
      .where(eq(supportCases.assigned, viewer));
    const customers = await db
      .select({
        uid: user.id,
        name: user.name,
        email: user.email,
        verified: user.emailVerified,
        workspace: organization.name,
        domain: projects.domain,
        projectId: projects.id,
        connected: gscConnections.projectId,
      })
      .from(user)
      .leftJoin(member, eq(member.userId, user.id))
      .leftJoin(organization, eq(organization.id, member.organizationId))
      .leftJoin(
        projects,
        and(
          eq(projects.organizationId, organization.id),
          isNull(projects.archivedAt),
        ),
      )
      .leftJoin(
        gscConnections,
        and(
          eq(gscConnections.projectId, projects.id),
          eq(gscConnections.organizationId, organization.id),
        ),
      )
      .orderBy(desc(user.createdAt));
    return {
      staff: "support" as const,
      customers: customers.map(({ uid, ...r }) => ({
        ...r,
        lastSession: last.get(uid) ?? null,
        cases: assigned.filter((c) => c.customer === uid),
        health: r.projectId ? health.get(r.projectId) : undefined,
        connected: !!r.connected,
      })),
    };
  }
  const { from, to } = financeBounds(range);
  const [wallets, usage, quote, events] = await Promise.all([
    db
      .select({
        id: organization.id,
        name: organization.name,
        balance: billingCustomerStatus.creditBalance,
      })
      .from(organization)
      .leftJoin(
        billingCustomerStatus,
        eq(billingCustomerStatus.organizationId, organization.id),
      ),
    db
      .select({
        org: billingUsage.organizationId,
        credits: sql<number>`sum(${billingUsage.chargedCredits})`.mapWith(
          Number,
        ),
      })
      .from(billingUsage)
      .where(
        and(gte(billingUsage.createdAt, from), lt(billingUsage.createdAt, to)),
      )
      .groupBy(billingUsage.organizationId),
    getWalletQuote(),
    db
      .select()
      .from(adminEvents)
      .where(
        and(
          eq(adminEvents.action, "credit"),
          gte(adminEvents.createdAt, from),
          lt(adminEvents.createdAt, to),
        ),
      )
      .orderBy(desc(adminEvents.createdAt))
      .limit(200),
  ]);
  const spent = new Map(usage.map((r) => [r.org, r.credits]));
  return {
    staff: "finance" as const,
    wallets: wallets.map((w) => ({ ...w, usage: spent.get(w.id) ?? 0 })),
    rate: quote.rials,
    events,
    range,
  };
}
