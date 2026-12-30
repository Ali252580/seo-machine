import { population, savedCrawl } from "../audit/services/auditCoverage";
import { completedSnapshot } from "../audit/repositories/completedSnapshot";
import { auditProgress } from "../audit/services/auditProgress";
import { and, eq, desc } from "drizzle-orm";
import { db } from "@/db";
import {
  audits,
  auditPages,
  auditIssues,
  gscConnections,
  projectKeyPages,
} from "@/db/schema";
import { readDiscoveredPages } from "../content/contentClusters";
import { pageIdentity } from "./auditValidity";
import { z } from "zod";
const monitor = z.object({
  checkedAt: z.string(),
  status: z.string(),
  snapshot: z.object({ end: z.string() }).nullable(),
});
const columns = {
  id: audits.id,
  at: audits.startedAt,
  read: audits.pagesCrawled,
  total: audits.pagesTotal,
  psi: audits.lighthouseCompleted,
  config: audits.config,
};
const info = (
  r:
    | {
        id: string;
        at: string;
        read: number;
        total: number;
        psi: number;
        config: string;
      }
    | undefined,
) => {
  if (!r) return null;
  const { config, ...rest } = r;
  let limit: number | null = null;
  try {
    limit = z.number().safeParse(JSON.parse(config).maxPages).data ?? null;
  } catch {
    /* legacy */
  }
  return { ...rest, limit, ...population(config) };
};
export async function sources(projectId: string) {
  const audit = () =>
    db
      .select(columns)
      .from(audits)
      .where(
        and(eq(audits.projectId, projectId), eq(audits.status, "completed")),
      );
  const [[latest], [largest], [gsc], inventory, curated] = await Promise.all([
    audit().orderBy(desc(audits.startedAt)).limit(1),
    audit().orderBy(desc(audits.pagesCrawled), desc(audits.startedAt)).limit(1),
    db
      .select({
        state: gscConnections.monitorState,
        next: gscConnections.monitorNextAt,
      })
      .from(gscConnections)
      .where(eq(gscConnections.projectId, projectId)),
    readDiscoveredPages(projectId),
    db
      .select({ url: projectKeyPages.url })
      .from(projectKeyPages)
      .where(eq(projectKeyPages.projectId, projectId)),
  ]);
  const [pages, issues, comparison] = latest
    ? await Promise.all([
        db
          .select({ url: auditPages.url })
          .from(auditPages)
          .where(eq(auditPages.auditId, latest.id)),
        db
          .select({ url: auditIssues.pageUrl, severity: auditIssues.severity })
          .from(auditIssues)
          .where(eq(auditIssues.auditId, latest.id)),
        latestComparison(projectId, latest.id).catch(() => null),
      ])
    : [[], [], null];
  let state: z.infer<typeof monitor> | undefined;
  try {
    state = monitor.safeParse(JSON.parse(gsc?.state ?? "null")).data;
  } catch {
    /* unknown */
  }
  const distinct = (rows: { url: string }[]) =>
    new Set(rows.map((r) => pageIdentity(r.url)).filter(Boolean));
  return {
    comparison,
    latest: info(latest),
    largest: info(largest),
    monitor: gsc ? { ...state, next: gsc.next } : null,
    critical: [
      ...distinct(issues.filter((i) => i.severity === "critical")),
    ].slice(0, 200),
    issueCount: issues.length,
    affected: distinct(issues).size,
    inventory: distinct([
      ...pages,
      ...inventory,
      ...curated,
      ...(latest ? (savedCrawl(latest.config)?.seen ?? []) : []).map((url) => ({
        url,
      })),
    ]).size,
    curated: curated.length,
    wordpress: inventory.filter((p) => p.sources?.includes("wordpress")).length,
    sitemap: inventory.filter((p) => p.sources?.includes("sitemap")).length,
    search: inventory.filter((p) => p.sources?.includes("gsc")).length,
  };
}

async function latestComparison(projectId: string, id: string) {
  const current = await completedSnapshot(projectId);
  if (!current || current.id !== id) return null;
  const before = await completedSnapshot(projectId, current);
  if (!before) return null;
  const { counts, matchedPages } = auditProgress(current, before);
  return { counts, matchedPages, before: before.startedAt };
}
