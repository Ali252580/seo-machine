import {
  projectDetails,
  directoryProjects,
  applyDirectoryProjects,
} from "./directory-projects";
import { manualCash, readCash, paymentEvents } from "./payment-report";
import { groupRestrictions, creditedTotal } from "./admin-http";
import {
  projectStages,
  customerHealth,
  paidOrganizations,
} from "./customer-health";
import { platformRole } from "./admin-actions";
import { staffView } from "./staff-view";
import { usageIdentity } from "@/shared/adminActions";
import { platformAdminCheck } from "@/server/features/liveRankAccess";
import { openAIProjects } from "./openAIProjects";
import { getWalletQuote } from "./wallet-exchange-rate";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/db";
import {
  adminStaff,
  adminEvents,
  accountRestrictions,
  liveRankGrants,
  billingCustomerStatus,
  member,
  organization,
  user,
} from "@/db/schema";
import { asAppError } from "@/server/lib/errors";

import { AUTUMN_SEO_DATA_CREDITS_PER_USD } from "@/shared/billing";

import { groupedUsage } from "./group-usage";
import { financeBounds } from "@/shared/financeRange";
import { summarizeBilling } from "@/server/billing/usage-report";

import { reportRange, adminResponse, getAdminIdentity } from "./admin-http";
export { reportRange, canAccessAdminBilling } from "./admin-http";
export async function handleAdminBillingRequest(request: Request) {
  try {
    const identity = await getAdminIdentity(request.headers);
    const role = await platformRole(identity);
    const allowed = role !== "user";
    const search = new URL(request.url).searchParams;
    if (!search.has("from") && !search.has("to"))
      return adminResponse({ allowed });
    if (!allowed) return adminResponse({ error: "FORBIDDEN" }, 403);

    const range = reportRange.safeParse({
      zone: search.get("zone") ?? undefined,
      from: search.get("from"),
      to: search.get("to"),
    });
    if (!range.success)
      return adminResponse({ error: "VALIDATION_ERROR" }, 400);

    if (search.get("view") === "reconciliation") {
      if (role !== "owner") return adminResponse({ error: "FORBIDDEN" }, 403);
      const { walletReview } = await import("./wallet-review");
      return adminResponse(await walletReview());
    }
    if (role === "owner" && search.has("view")) {
      const { directoryInput, buildDirectory } =
        await import("./admin-directory");
      const options = directoryInput.safeParse(Object.fromEntries(search));
      if (!options.success)
        return adminResponse({ error: "VALIDATION_ERROR" }, 400);
      return adminResponse(
        await buildDirectory(
          await getAdminBillingOverview(
            range.data,
            !!options.data.id,
            options.data.id
              ? {
                  id: options.data.id,
                  org: options.data.view === "organizations",
                }
              : undefined,
            options.data.id ? undefined : options.data.q,
          ),
          options.data,
        ),
      );
    }
    return adminResponse(
      role === "owner"
        ? await getAdminBillingOverview(range.data)
        : await staffView(role, range.data, identity.userId),
    );
  } catch (error) {
    if (asAppError(error)?.code === "UNAUTHENTICATED") {
      return adminResponse({ error: "UNAUTHENTICATED" }, 401);
    }
    console.error("Admin billing request failed:", error);
    return adminResponse({ error: "UPSTREAM_UNAVAILABLE" }, 503);
  }
}

export type AdminBillingOverview = Awaited<
  ReturnType<typeof getAdminBillingOverview>
>;

export async function getAdminBillingOverview(
  data: z.infer<typeof reportRange>,
  fullUsage = false,
  detail?: { id: string; org: boolean },
  listQuery?: string,
) {
  const listing = listQuery !== undefined;
  const adminCheck = await platformAdminCheck();
  const { from, to } = financeBounds(data);
  const [
    users,
    organizations,
    memberships,
    statuses,
    eventsInRange,
    grouped,
    projectRows,
    rankRows,
    restrictions,
    events,
    walletQuote,
    health,
    paid,
    projectTotals,
  ] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        staffRole: adminStaff.role,
        grant: liveRankGrants.userId,
        expiresAt: liveRankGrants.expiresAt,
        resumeAt: liveRankGrants.resumeAt,
        createdAt: user.createdAt,
      })
      .from(user)
      .leftJoin(adminStaff, eq(adminStaff.userId, user.id))
      .leftJoin(liveRankGrants, eq(liveRankGrants.userId, user.id))
      .orderBy(desc(user.createdAt)),
    db
      .select({
        id: organization.id,
        name: organization.name,
        createdAt: organization.createdAt,
      })
      .from(organization)
      .orderBy(desc(organization.createdAt)),
    db
      .select({
        userId: member.userId,
        organizationId: member.organizationId,
        role: member.role,
      })
      .from(member),
    db
      .select({
        organizationId: billingCustomerStatus.organizationId,
        creditBalance: billingCustomerStatus.creditBalance,
        plan: billingCustomerStatus.paidPlanId,
      })
      .from(billingCustomerStatus),
    paymentEvents(from, to),
    groupedUsage(from, to, fullUsage, detail),
    ...projectDetails(listing),
    db
      .select({
        userId: accountRestrictions.userId,
        scope: accountRestrictions.scope,
        expiresAt: accountRestrictions.expiresAt,
        resumeAt: accountRestrictions.resumeAt,
      })
      .from(accountRestrictions),
    listing
      ? []
      : db
          .select()
          .from(adminEvents)
          .where(
            and(
              gte(adminEvents.createdAt, from),
              lt(adminEvents.createdAt, to),
            ),
          )
          .orderBy(desc(adminEvents.createdAt), desc(adminEvents.id)),
    getWalletQuote(),
    customerHealth(listing),
    paidOrganizations(),
    listing ? directoryProjects(listQuery) : [],
  ]);

  const accountAccess = groupRestrictions(restrictions);
  const userById = new Map(users.map((row) => [row.id, row]));
  const organizationById = new Map(organizations.map((row) => [row.id, row]));
  const trackingByProject = new Map(
    rankRows.map((row) => [row.projectId, row]),
  );
  const payments = eventsInRange.filter(
    (p) => p.settledAt && p.settledAt >= from && p.settledAt < to,
  );
  const refunds = eventsInRange.filter(
    (p) => p.refundedAt && p.refundedAt >= from && p.refundedAt < to,
  );
  const report = { ...summarizeBilling([], payments), ...grouped.report };
  const usageByOrganization = new Map(
    report.byOrganization.map((row) => [row.id, row]),
  );
  const usageByUser = new Map(report.byUser.map((row) => [row.id, row]));
  const membersByOrganization = new Map<string, typeof memberships>();
  const latestUsage = new Map(grouped.latest.map((r) => [r.userId, r]));
  const workspacesByUser = new Map<
    string,
    { id: string; name: string; role: string }[]
  >();
  for (const membership of memberships) {
    const rows = membersByOrganization.get(membership.organizationId) ?? [];
    rows.push(membership);
    membersByOrganization.set(membership.organizationId, rows);
    const workspace = organizationById.get(membership.organizationId);
    if (!workspace) continue;
    const userWorkspaces = workspacesByUser.get(membership.userId) ?? [];
    userWorkspaces.push({
      id: workspace.id,
      name: workspace.name,
      role: membership.role,
    });
    workspacesByUser.set(membership.userId, userWorkspaces);
  }
  const statusByOrganization = new Map(
    statuses.map((row) => [row.organizationId, row]),
  );
  const paymentsByOrganization = new Map<string, typeof payments>();
  for (const payment of payments) {
    const rows = paymentsByOrganization.get(payment.organizationId) ?? [];
    rows.push(payment);
    paymentsByOrganization.set(payment.organizationId, rows);
  }

  const { stages, projectCountByOrganization } = projectStages(
    listing
      ? Array.from(health, ([id, h]) => ({
          id,
          organizationId: h.org,
          archivedAt: null,
        }))
      : projectRows,
    health,
  );
  const matchedProjects = applyDirectoryProjects(
    projectTotals,
    stages,
    projectCountByOrganization,
  );
  const workspaces = organizations.map((row) => {
    const orgMembers = membersByOrganization.get(row.id) ?? [];
    const owner = orgMembers.find((item) =>
      item.role.split(",").includes("owner"),
    );
    const orgPayments = paymentsByOrganization.get(row.id) ?? [];
    const credited = orgPayments.filter((item) => item.status === "credited");
    const balanceCredits = statusByOrganization.get(row.id)?.creditBalance ?? 0;
    const topupCredits = credited.reduce(
      (total, item) => total + item.amountCredits,
      0,
    );
    return {
      id: row.id,
      name: row.name,
      plan: statusByOrganization.get(row.id)?.plan ?? null,
      ownerEmail: owner ? (userById.get(owner.userId)?.email ?? null) : null,
      memberEmails: orgMembers.flatMap(
        (item) => userById.get(item.userId)?.email ?? [],
      ),
      memberCount: orgMembers.length,
      projectCount: projectCountByOrganization.get(row.id) ?? 0,
      projectMatch: matchedProjects.has(row.id),
      walletExists: statusByOrganization.has(row.id),
      balanceUsd: balanceCredits / AUTUMN_SEO_DATA_CREDITS_PER_USD,
      topupsUsd: topupCredits / AUTUMN_SEO_DATA_CREDITS_PER_USD,
      successfulPayments: credited.filter(
        ({ provider }) => provider !== "admin_credit",
      ).length,
      usageUsd: usageByOrganization.get(row.id)?.chargedUsd ?? 0,
      createdAt: row.createdAt.toISOString(),
    };
  });

  const totalBalanceUsd = workspaces.reduce(
    (total, row) => total + row.balanceUsd,
    0,
  );
  const totalTopupsUsd = workspaces.reduce(
    (total, row) => total + row.topupsUsd,
    0,
  );
  const projectById = new Map(projectRows.map((row) => [row.id, row]));
  const activeProjects = projectRows.filter((row) => !row.archivedAt);

  return {
    events,
    actorCounts: report.byUser.reduce(
      (counts, row) => {
        counts[usageIdentity(row.id, userById.get(row.id)?.email).actorType] +=
          row.calls;
        return counts;
      },
      { system: 0, user: 0, unknown: 0 },
    ),
    walletRialsPerDollar: walletQuote.rials,
    walletQuote,
    canSetRate: process.env.VERCEL === "1",
    summary: {
      refunded: refunds.reduce((n, r) => n + r.amountCredits, 0),
      refundedIrt: refunds.reduce((n, r) => n + (r.amountIrt ?? 0), 0),
      manualRefund: manualCash(refunds),
      manual: manualCash(payments),
      undatedCredits: eventsInRange
        .filter((p) => p.status === "credited" && !p.settledAt)
        .reduce((sum, p) => sum + p.amountCredits, 0),
      undated: eventsInRange.filter(
        (p) => p.status === "credited" && !p.settledAt,
      ).length,
      missingWallets: workspaces.filter((w) => !w.walletExists).length,
      users: users.length,
      organizations: organizations.length,
      activeProjects: activeProjects.length,
      connectedProjects: activeProjects.filter(
        (row) => row.searchConsoleSite || row.analyticsPropertyId,
      ).length,
      totalBalanceUsd,
      totalTopupsUsd,
      salesUsd: creditedTotal(payments, false),
      manualCreditsUsd: creditedTotal(payments, true),
      successfulPayments: payments.filter(
        (row) => row.status === "credited" && row.provider !== "admin_credit",
      ).length,
    },
    report,
    range: data,
    // Return only a bounded detail feed. Totals above cover the full range.
    openAIProjects: openAIProjects(grouped.openAI, projectRows),
    usageCount: report.calls,
    usage: grouped.rows.map((row) => ({
      ...row,
      ...usageIdentity(row.userId, userById.get(row.userId)?.email),
      organizationName: organizationById.get(row.organizationId)?.name ?? "—",
      projectName: row.projectId
        ? (projectById.get(row.projectId)?.name ?? null)
        : null,
    })),
    users: users.map((row) => ({
      milestones: (workspacesByUser.get(row.id) ?? []).flatMap((w) => [
        ...Array.from(stages.get(w.id) ?? []),
        ...(paid.has(w.id) ? ["paid"] : []),
      ]),
      emailVerified: row.emailVerified,
      lastUsageAt: latestUsage.get(row.id)?.createdAt ?? null,
      lastFeature: latestUsage.get(row.id)?.feature ?? null,
      ...accountAccess(row),
      staffRole: row.staffRole ?? ("user" as const),

      liveRankAdmin: adminCheck({
        userEmail: row.email,
        emailVerified: row.emailVerified,
      }),
      id: row.id,
      name: row.name,
      email: row.email,
      usageUsd: usageByUser.get(row.id)?.chargedUsd ?? 0,
      calls: usageByUser.get(row.id)?.calls ?? 0,
      workspaces: workspacesByUser.get(row.id) ?? [],
      createdAt: row.createdAt.toISOString(),
    })),
    workspaces,
    projects: projectRows.map((row) => ({
      ...row,
      health: health.get(row.id),
      rankTracking: trackingByProject.get(row.id) ?? null,
    })),
    payments: eventsInRange.map(({ ref, receipt, ...row }) => ({
      cash:
        row.paymentKind === "manual_cash_received" ? readCash(receipt) : null,
      ...row,
      maskedRef: ref ? "••••" + ref.slice(-4) : null,
      organizationName: organizationById.get(row.organizationId)?.name ?? "—",
      amountUsd: row.amountCredits / AUTUMN_SEO_DATA_CREDITS_PER_USD,
    })),
  };
}
