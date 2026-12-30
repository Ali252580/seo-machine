import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { audits, auditIssues } from "@/db/schema";
import { reviewTechnical, pageIdentity } from "./auditValidity";
import type { PeriodicRecommendations } from "./recommendationSnapshot";
export async function validateSnapshot(
  projectId: string,
  snapshot: PeriodicRecommendations,
): Promise<PeriodicRecommendations> {
  const ids = [
    ...new Set(snapshot.items.flatMap((i) => (i.auditId ? [i.auditId] : []))),
  ];
  if (!ids.length) return snapshot;
  const [latest] = await db
    .select({ id: audits.id })
    .from(audits)
    .where(and(eq(audits.projectId, projectId), eq(audits.status, "completed")))
    .orderBy(desc(audits.startedAt))
    .limit(1);
  const rows = await db
    .select({
      id: auditIssues.id,
      auditId: audits.id,
      startedAt: audits.startedAt,
      pageUrl: auditIssues.pageUrl,
      issueType: auditIssues.issueType,
      detailsJson: auditIssues.detailsJson,
    })
    .from(auditIssues)
    .innerJoin(audits, eq(auditIssues.auditId, audits.id))
    .where(
      and(
        eq(audits.projectId, projectId),
        eq(audits.status, "completed"),
        inArray(audits.id, ids),
      ),
    );
  const now = new Date().toISOString();
  return {
    ...snapshot,
    items: snapshot.items.map((item) => {
      if (!item.auditId) return item;
      const origin = item.origin;
      const group = rows.filter((r) => r.auditId === item.auditId);
      const validity =
        origin &&
        origin.auditId === item.auditId &&
        origin.normalizedUrl === pageIdentity(item.page ?? "")
          ? reviewTechnical(
              origin,
              group,
              latest?.id,
              group[0]?.startedAt ?? "",
              now,
            )
          : ("needs_recheck" as const);
      return {
        ...item,
        validity,
        lastValidatedAt: now,
        ...(validity !== "valid" ? { plan: undefined } : {}),
      };
    }),
  };
}
