import { and, desc, eq, gte, lt, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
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
  range: { from: string; to: string },
) {
  if (role === "support") {
    const customers = await db
      .select({
        name: user.name,
        email: user.email,
        verified: user.emailVerified,
        workspace: organization.name,
        domain: projects.domain,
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
      customers: customers.map((r) => ({ ...r, connected: !!r.connected })),
    };
  }
  const to = new Date(Date.parse(range.to) + 86400000)
    .toISOString()
    .slice(0, 10);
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
        and(
          gte(billingUsage.createdAt, range.from),
          lt(billingUsage.createdAt, to),
        ),
      )
      .groupBy(billingUsage.organizationId),
    getWalletQuote(),
    db
      .select()
      .from(adminEvents)
      .where(
        and(
          eq(adminEvents.action, "credit"),
          gte(adminEvents.createdAt, range.from),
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
