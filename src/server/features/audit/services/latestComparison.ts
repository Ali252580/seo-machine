import { completedSnapshot } from "../repositories/completedSnapshot";
import { auditProgress } from "./auditProgress";
export async function latestComparison(projectId: string, id: string) {
  const current = await completedSnapshot(projectId);
  if (!current || current.id !== id) return null;
  const before = await completedSnapshot(projectId, current);
  if (!before) return null;
  const { counts, matchedPages, baselineStats } = auditProgress(
    current,
    before,
  );
  return { counts, matchedPages, baselineStats, before: before.startedAt };
}
