import { sameSitePage } from "@/shared/contentClusters";
import { AuditRepository } from "../repositories/AuditRepository";
import { auditProgress, findingPriority } from "./auditProgress";

export async function collectAuditEvidence(
  projectId: string,
  now = Date.now(),
) {
  const snapshot = await AuditRepository.completedSnapshot(projectId);
  if (
    !snapshot ||
    !snapshot.domain ||
    !sameSitePage(snapshot.startUrl, snapshot.domain)
  )
    return { status: "empty" as const };
  const age = now - Date.parse(snapshot.startedAt);
  if (!Number.isFinite(age) || age < 0 || age > 30 * 86400000)
    return { status: "stale" as const };
  if (
    !snapshot.pages.some(
      (page) =>
        page.fetchClass === "ok" &&
        (page.statusCode ?? 0) >= 200 &&
        (page.statusCode ?? 0) < 300,
    )
  )
    return { status: "limited" as const };
  const previous = await AuditRepository.completedSnapshot(projectId, snapshot);
  const report = auditProgress(snapshot, previous ?? undefined);
  // Keep only actionable technical observations from this domain. No paid calls.
  const findings = report.active.filter((item) => findingPriority(item) < 200);
  return {
    status: "connected" as const,
    run: { id: snapshot.id, startedAt: snapshot.startedAt, findings },
  };
}
