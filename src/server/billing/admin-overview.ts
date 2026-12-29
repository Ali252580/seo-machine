import { platformAdminCheck } from "@/server/features/liveRankAccess";
import { openAIProjects } from "./openAIProjects";
import { getWalletQuote } from "./wallet-exchange-rate";
import { and, desc, eq, gte, lt, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  accountRestrictions,
  liveRankGrants,
  billingCustomerStatus,
  billingPayments,
  billingUsage,
  ga4Connections,
  gscConnections,
  member,
  organization,
  projects,
  rankTrackingConfigs,
  user,
} from "@/db/schema";
import { asAppError } from "@/server/lib/errors";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD } from "@/shared/billing";
import { requireHostedSession } from "@/middleware/ensure-user/hosted";
import { resolveUserContextFromHeaders } from "@/middleware/ensure-user/resolve";
import { isVerifiedPlatformAdmin } from "@/server/billing/platform-admin";
import { summarizeBilling } from "@/server/billing/usage-report";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) =>
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
  );
export const reportRange = z
  .object({ from: day, to: day })
  .refine(({ from, to }) => {
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    return days >= 0 && days <= 366;
  }, "بازهٔ گزارش باید بین صفر تا ۳۶۶ روز باشد.");

async function getAdminIdentity(headers: Headers) {
  if (await isHostedServerAuthMode()) {
    const { user: account } = await requireHostedSession(headers, {
      query: { disableRefresh: true },
    });
    return {
      userEmail: account.email,
      emailVerified: account.emailVerified === true,
    };
  }
  return resolveUserContextFromHeaders(headers);
}

function adminResponse(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function canAccessAdminBilling(
  identity: Parameters<typeof isVerifiedPlatformAdmin>[0],
) {
  const [configured, designated] = await Promise.all([
    getOptionalEnvValue("PLATFORM_ADMIN_EMAILS"),
    getOptionalEnvValue("PLATFORM_ADMIN_ADDITIONAL_EMAILS"),
  ]);
  return isVerifiedPlatformAdmin(identity, configured, designated);
}

export async function handleAdminBillingRequest(request: Request) {
  try {
    const identity = await getAdminIdentity(request.headers);
    const allowed = await canAccessAdminBilling(identity);
    const search = new URL(request.url).searchParams;
    if (!search.has("from") && !search.has("to"))
      return adminResponse({ allowed });
    if (!allowed) return adminResponse({ error: "FORBIDDEN" }, 403);

    const range = reportRange.safeParse({
      from: search.get("from"),
      to: search.get("to"),
    });
    if (!range.success)
      return adminResponse({ error: "VALIDATION_ERROR" }, 400);

    return adminResponse(await getAdminBillingOverview(range.data));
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
) {
  // ponytail: in-memory joins are sufficient for the current small admin
  // dataset; add database pagination when this reaches thousands of rows.
  // Date-only boundaries cover both D1's space-separated and PG's ISO dates.
  const adminCheck = await platformAdminCheck();
  const from = data.from;
  const to = new Date(Date.parse(data.to) + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const [
    users,
    organizations,
    memberships,
    statuses,
    payments,
    usage,
    projectRows,
    rankRows,
    restrictions,
    walletQuote,
  ] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        grant: liveRankGrants.userId,
        createdAt: user.createdAt,
      })
      .from(user)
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
      })
      .from(billingCustomerStatus),
    db
      .select({
        id: billingPayments.id,
        organizationId: billingPayments.organizationId,
        provider: billingPayments.provider,
        status: billingPayments.status,
        amountCredits: billingPayments.amountCredits,
        amountIrt: billingPayments.amountIrt,
        amountUsdtMicros: billingPayments.amountUsdtMicros,
        createdAt: billingPayments.createdAt,
      })
      .from(billingPayments)
      .where(
        and(
          gte(billingPayments.createdAt, from),
          lt(billingPayments.createdAt, to),
        ),
      )
      .orderBy(desc(billingPayments.createdAt)),
    db
      .select()
      .from(billingUsage)
      .where(
        and(gte(billingUsage.createdAt, from), lt(billingUsage.createdAt, to)),
      )
      .orderBy(desc(billingUsage.createdAt)),
    db
      .select({
        id: projects.id,
        organizationId: projects.organizationId,
        name: projects.name,
        domain: projects.domain,
        createdAt: projects.createdAt,
        archivedAt: projects.archivedAt,
        searchConsoleSite: gscConnections.siteUrl,
        analyticsProperty: ga4Connections.propertyDisplayName,
        analyticsPropertyId: ga4Connections.propertyId,
      })
      .from(projects)
      .leftJoin(
        gscConnections,
        and(
          eq(gscConnections.projectId, projects.id),
          eq(gscConnections.organizationId, projects.organizationId),
        ),
      )
      .leftJoin(
        ga4Connections,
        and(
          eq(ga4Connections.projectId, projects.id),
          eq(ga4Connections.organizationId, projects.organizationId),
        ),
      )
      .orderBy(desc(projects.createdAt)),
    db
      .select({
        projectId: rankTrackingConfigs.projectId,
        lastCheckedAt: max(rankTrackingConfigs.lastCheckedAt),
      })
      .from(rankTrackingConfigs)
      .where(eq(rankTrackingConfigs.isActive, true))
      .groupBy(rankTrackingConfigs.projectId),
    db
      .select({
        userId: accountRestrictions.userId,
        scope: accountRestrictions.scope,
      })
      .from(accountRestrictions),
    getWalletQuote(),
  ]);

  const blockedByUser = new Map<string, string[]>();
  for (const r of restrictions) {
    const list = blockedByUser.get(r.userId) ?? [];
    list.push(r.scope);
    blockedByUser.set(r.userId, list);
  }
  const userById = new Map(users.map((row) => [row.id, row]));
  const organizationById = new Map(organizations.map((row) => [row.id, row]));
  const trackingByProject = new Map(
    rankRows.map((row) => [row.projectId, row]),
  );
  const report = summarizeBilling(usage, payments);
  const usageByOrganization = new Map(
    report.byOrganization.map((row) => [row.id, row]),
  );
  const usageByUser = new Map(report.byUser.map((row) => [row.id, row]));
  const membersByOrganization = new Map<string, typeof memberships>();
  const latestUsage = new Map<string, (typeof usage)[number]>();
  for (const entry of usage)
    if (!latestUsage.has(entry.userId)) latestUsage.set(entry.userId, entry);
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

  const projectCountByOrganization = new Map<string, number>();
  for (const project of projectRows) {
    if (project.archivedAt) continue;
    const count = projectCountByOrganization.get(project.organizationId) ?? 0;
    projectCountByOrganization.set(project.organizationId, count + 1);
  }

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
      ownerEmail: owner ? (userById.get(owner.userId)?.email ?? null) : null,
      memberEmails: orgMembers.flatMap(
        (item) => userById.get(item.userId)?.email ?? [],
      ),
      memberCount: orgMembers.length,
      projectCount: projectCountByOrganization.get(row.id) ?? 0,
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
    walletRialsPerDollar: walletQuote.rials,
    walletQuote,
    canSetRate: process.env.VERCEL === "1",
    summary: {
      users: users.length,
      organizations: organizations.length,
      activeProjects: activeProjects.length,
      connectedProjects: activeProjects.filter(
        (row) => row.searchConsoleSite || row.analyticsPropertyId,
      ).length,
      totalBalanceUsd,
      totalTopupsUsd,
      salesUsd:
        payments
          .filter(
            (p) => p.status === "credited" && p.provider !== "admin_credit",
          )
          .reduce((n, p) => n + p.amountCredits, 0) /
        AUTUMN_SEO_DATA_CREDITS_PER_USD,
      manualCreditsUsd:
        payments
          .filter(
            (p) => p.status === "credited" && p.provider === "admin_credit",
          )
          .reduce((n, p) => n + p.amountCredits, 0) /
        AUTUMN_SEO_DATA_CREDITS_PER_USD,
      successfulPayments: payments.filter(
        (row) => row.status === "credited" && row.provider !== "admin_credit",
      ).length,
    },
    report,
    range: data,
    // Return only a bounded detail feed. Totals above cover the full range.
    openAIProjects: openAIProjects(usage, projectRows),
    usageCount: usage.length,
    usage: usage.slice(0, 500).map((row) => ({
      ...row,
      userEmail: userById.get(row.userId)?.email ?? "کاربر حذف‌شده",
      organizationName: organizationById.get(row.organizationId)?.name ?? "—",
      projectName: row.projectId
        ? (projectById.get(row.projectId)?.name ?? null)
        : null,
    })),
    users: users.map((row) => ({
      emailVerified: row.emailVerified,
      lastUsageAt: latestUsage.get(row.id)?.createdAt ?? null,
      lastFeature: latestUsage.get(row.id)?.feature ?? null,
      blocked: blockedByUser.get(row.id) ?? [],
      liveRankEnabled: !!row.grant,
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
      rankTracking: trackingByProject.get(row.id) ?? null,
    })),
    payments: payments.map((row) => ({
      ...row,
      organizationName: organizationById.get(row.organizationId)?.name ?? "—",
      amountUsd: row.amountCredits / AUTUMN_SEO_DATA_CREDITS_PER_USD,
    })),
  };
}
