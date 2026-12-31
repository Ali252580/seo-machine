import { and, eq, desc, max, inArray, isNull } from "drizzle-orm";
import {
  ga4Connections,
  gscConnections,
  rankTrackingConfigs,
  projects,
} from "@/db/schema";
import { db } from "@/db";
import { projects as p } from "@/db/schema";
import { sql } from "drizzle-orm";

export function directoryProjects(search: string) {
  const term = search
    .toLowerCase()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .trim()
    .replaceAll("!", "!!")
    .replaceAll("%", "!%")
    .replaceAll("_", "!_");
  const match = term
    ? sql<number>`max(case when lower(replace(replace(${p.id} || ' ' || ${p.name} || ' ' || coalesce(${p.domain},''),'ي','ی'),'ك','ک')) like ${"%" + term + "%"} escape '!' then 1 else 0 end)`.mapWith(
        Number,
      )
    : sql<number>`0`;
  return db
    .select({
      org: p.organizationId,
      active:
        sql<number>`sum(case when ${p.archivedAt} is null then 1 else 0 end)`.mapWith(
          Number,
        ),
      domain:
        sql<number>`max(case when ${p.archivedAt} is null and length(trim(${p.domain}))>0 then 1 else 0 end)`.mapWith(
          Number,
        ),
      match,
    })
    .from(p)
    .groupBy(p.organizationId);
}
export function applyDirectoryProjects(
  rows: Awaited<ReturnType<typeof directoryProjects>>,
  stages: Map<string, Set<string>>,
  counts: Map<string, number>,
) {
  const matched = new Set<string>();
  for (const r of rows) {
    if (r.domain) {
      const steps = stages.get(r.org) ?? new Set<string>();
      steps.add("domain");
      stages.set(r.org, steps);
    }
    counts.set(r.org, r.active);
    if (r.match) matched.add(r.org);
  }
  return matched;
}

export function projectDetails(listing: boolean) {
  return [
    listing
      ? []
      : projectQuery().orderBy(desc(projects.createdAt), projects.id),

    listing
      ? []
      : db
          .select({
            projectId: rankTrackingConfigs.projectId,
            lastCheckedAt: max(rankTrackingConfigs.lastCheckedAt),
          })
          .from(rankTrackingConfigs)
          .where(eq(rankTrackingConfigs.isActive, true))
          .groupBy(rankTrackingConfigs.projectId),
  ] as const;
}

function projectQuery() {
  return db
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
    );
}
export async function previewProjects(orgs: string[]) {
  const rows = await projectQuery()
    .where(
      and(
        inArray(projects.organizationId, orgs.slice(0, 75)),
        isNull(projects.archivedAt),
      ),
    )
    .orderBy(desc(projects.createdAt), projects.id)
    .limit(75);
  return rows.map((row) => ({ ...row, health: undefined, rankTracking: null }));
}
