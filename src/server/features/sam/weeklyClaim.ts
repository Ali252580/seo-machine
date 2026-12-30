import { empty, type PeriodicRecommendations } from "./recommendationSnapshot";
import { db } from "@/db";
import { projectContextSections } from "@/db/schema";
import { and, eq, lt } from "drizzle-orm";
export const SECTION_KEY = "custom:periodic-seo-recommendations";
// Claim with a conditional write so overlapping cron calls cannot bill twice.
export async function claim(
  projectId: string,
  cutoff: string,
): Promise<string | null> {
  const now = new Date().toISOString();
  const inserted = await db
    .insert(projectContextSections)
    .values({
      projectId,
      key: SECTION_KEY,
      title: "Periodic SEO recommendations",
      content: JSON.stringify({ ...empty, status: "running" }),
      updatedAt: now,
      updatedBy: "sam",
    })
    .onConflictDoNothing()
    .returning({ projectId: projectContextSections.projectId });
  if (inserted.length) return now;
  const updated = await db
    .update(projectContextSections)
    .set({ updatedAt: now, updatedBy: "sam" })
    .where(
      and(
        eq(projectContextSections.projectId, projectId),
        eq(projectContextSections.key, SECTION_KEY),
        lt(projectContextSections.updatedAt, cutoff),
      ),
    )
    .returning({ projectId: projectContextSections.projectId });
  return updated.length ? now : null;
}

export async function finish(
  projectId: string,
  claimedAt: string,
  snapshot: PeriodicRecommendations,
) {
  return db
    .update(projectContextSections)
    .set({ content: JSON.stringify(snapshot), updatedBy: "sam" })
    .where(
      and(
        eq(projectContextSections.projectId, projectId),
        eq(projectContextSections.key, SECTION_KEY),
        eq(projectContextSections.updatedAt, claimedAt),
      ),
    )
    .returning({ key: projectContextSections.key });
}
