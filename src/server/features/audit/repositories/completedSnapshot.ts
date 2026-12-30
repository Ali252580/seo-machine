import { keepStoredIssue } from "@/server/lib/audit/issues/storedCanonical";
import { and, desc, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { audits, auditIssues, auditPages, projects } from "@/db/schema";
// Select only the fields needed for comparison. Crawl configs can contain large URL queues.
export async function completedSnapshot(
  projectId: string,
  before?: { startUrl: string; startedAt: string },
) {
  const [run] = await db
    .select({
      id: audits.id,
      startUrl: audits.startUrl,
      startedAt: audits.startedAt,
      domain: projects.domain,
    })
    .from(audits)
    .innerJoin(projects, eq(audits.projectId, projects.id))
    .where(
      and(
        eq(audits.projectId, projectId),
        eq(audits.status, "completed"),
        before ? eq(audits.startUrl, before.startUrl) : undefined,
        before ? lt(audits.startedAt, before.startedAt) : undefined,
      ),
    )
    .orderBy(desc(audits.startedAt))
    .limit(1);
  if (!run) return null;
  const [pages, issues] = await Promise.all([
    db
      .select({
        url: auditPages.url,
        title: auditPages.title,
        statusCode: auditPages.statusCode,
        fetchClass: auditPages.fetchClass,
        wordCount: auditPages.wordCount,
      })
      .from(auditPages)
      .where(eq(auditPages.auditId, run.id)),
    db
      .select({
        id: auditIssues.id,
        pageUrl: auditIssues.pageUrl,
        issueType: auditIssues.issueType,
        detailsJson: auditIssues.detailsJson,
      })
      .from(auditIssues)
      .where(eq(auditIssues.auditId, run.id)),
  ]);
  return {
    ...run,
    pages,
    issueTotal: issues.length,
    issues: issues.filter(keepStoredIssue),
  };
}
