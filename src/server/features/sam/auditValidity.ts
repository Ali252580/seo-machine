import { createHash } from "node:crypto";
import { keepStoredIssue } from "@/server/lib/audit/issues/storedCanonical";
import { normalizeEscapes } from "@/shared/urlEscapes";
import { z } from "zod";
export const originSchema = z.object({
  issueId: z.string(),
  auditId: z.string(),
  ruleVersion: z.string(),
  normalizedUrl: z.string(),
  auditType: z.string(),
  evidenceRevision: z.string(),
});
export type Origin = z.infer<typeof originSchema>;
type Issue = {
  id: string;
  pageUrl: string;
  issueType: string;
  detailsJson: string | null;
};
export const digest = (x: unknown) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
export function pageIdentity(raw: string) {
  try {
    const u = new URL(raw);
    u.hash = "";
    return normalizeEscapes(u.href);
  } catch {
    return "";
  }
}
export function evidenceFor(auditId: string, issue: Issue): Origin {
  const fields = {
    issueId: issue.id,
    auditId,
    normalizedUrl: pageIdentity(issue.pageUrl),
    auditType: issue.issueType,
    ruleVersion: "audit-v2",
  };
  return { ...fields, evidenceRevision: digest([fields, issue.detailsJson]) };
}
export function reviewTechnical(
  origin: Origin,
  rows: Issue[],
  latest: string | undefined,
  observed: string,
  now: string,
) {
  const current = rows.find((i) => i.id === origin.issueId);
  if (!current || !keepStoredIssue(current)) return "obsolete";
  if (
    !origin.normalizedUrl ||
    latest !== origin.auditId ||
    Date.parse(now) - Date.parse(observed) >= 30 * 86400000 ||
    evidenceFor(origin.auditId, current).evidenceRevision !==
      origin.evidenceRevision
  )
    return "needs_recheck";
  return "valid";
}
