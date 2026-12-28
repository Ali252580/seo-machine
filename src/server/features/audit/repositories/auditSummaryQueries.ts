import { keepStoredIssue } from "@/server/lib/audit/issues/storedCanonical";
import { countDistinct, eq, and, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditIssues } from "@/db/schema";

/**
 * Distinct-page counts per issue type for one audit — link-level issues
 * write one row per occurrence, and consumers phrase this as "N pages".
 * Lives beside AuditRepository (same pattern as rank-tracking's
 * snapshotQueries) to keep the main repository under the file-size limit.
 */
export async function getIssueTypePageCountsForAudit(auditId: string) {
  const counts = await db
    .select({
      issueType: auditIssues.issueType,
      severity: auditIssues.severity,
      pages: countDistinct(auditIssues.pageUrl),
    })
    .from(auditIssues)
    .where(eq(auditIssues.auditId, auditId))
    .groupBy(auditIssues.issueType, auditIssues.severity);
  const types = counts
    .filter(
      (c) =>
        c.issueType === "canonicalized-page" ||
        c.issueType === "canonical-conflict",
    )
    .map((c) => c.issueType);
  if (!types.length) return counts;
  const rows = await db
    .select({
      pageUrl: auditIssues.pageUrl,
      issueType: auditIssues.issueType,
      severity: auditIssues.severity,
      detailsJson: auditIssues.detailsJson,
    })
    .from(auditIssues)
    .where(
      and(
        eq(auditIssues.auditId, auditId),
        inArray(auditIssues.issueType, types),
      ),
    );
  const valid = rows.filter(keepStoredIssue);
  for (const count of counts) {
    if (types.includes(count.issueType))
      count.pages = new Set(
        valid
          .filter(
            (row) =>
              row.issueType === count.issueType &&
              row.severity === count.severity,
          )
          .map((row) => row.pageUrl),
      ).size;
  }
  return counts.filter((c) => c.pages > 0);
}
