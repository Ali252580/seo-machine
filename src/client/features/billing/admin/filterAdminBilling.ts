import {
  projectQuery,
  matchesProject,
} from "@/client/features/projects/projectLabels";
import { matchesUsage } from "@/shared/adminUsage";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
export function filterAdminBilling(
  data: Pick<
    AdminBillingOverview,
    "workspaces" | "users" | "projects" | "usage" | "payments"
  >,
  search: string,
) {
  const searchTerm = search.trim().toLowerCase();
  const matches = (...values: (string | null)[]) =>
    values.join(" ").toLowerCase().includes(searchTerm);
  const workspaceById = new Map(data.workspaces.map((row) => [row.id, row]));
  const nameByEmail = new Map(data.users.map((row) => [row.email, row.name]));
  const needle = projectQuery(search);
  const projectMatches = new Set(
    data.projects
      .filter((p) => matchesProject(p, needle))
      .map((p) => p.organizationId),
  );
  const matchesWorkspaceIdentity = (id: string) => {
    const workspace = workspaceById.get(id);
    if (!workspace) return false;
    return (
      matches(workspace.name, workspace.ownerEmail) ||
      workspace.memberEmails.some((email) =>
        matches(email, nameByEmail.get(email) ?? null),
      )
    );
  };
  const matchesWorkspace = (id: string) =>
    projectMatches.has(id) || matchesWorkspaceIdentity(id);

  const visibleProjects = data.projects.filter((row) => {
    return (
      matchesProject(row, needle) ||
      matches(
        row.searchConsoleSite,
        row.analyticsProperty,
        row.analyticsPropertyId,
      ) ||
      matchesWorkspaceIdentity(row.organizationId)
    );
  });
  const visibleWorkspaces = data.workspaces.filter((row) =>
    matchesWorkspace(row.id),
  );
  const visibleUsers = data.users.filter(
    (row) =>
      matches(
        row.name,
        row.email,
        ...row.workspaces.map((workspace) => workspace.name),
      ) || row.workspaces.some((w) => projectMatches.has(w.id)),
  );
  const visiblePayments = data.payments.filter(
    (row) =>
      matchesWorkspace(row.organizationId) ||
      matches(row.id, row.organizationId, row.maskedRef ?? ""),
  );
  const usage = data.usage.filter((row) => matchesUsage(row, search));
  return {
    workspaceById,
    matchesWorkspace,
    visibleProjects,
    visibleWorkspaces,
    visibleUsers,
    visiblePayments,
    usage,
  };
}
export type AdminBillingRows = ReturnType<typeof filterAdminBilling>;
