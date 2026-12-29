import { and, gt, isNull, lte, or, sql, type SQLWrapper } from "drizzle-orm";
import type { accountRestrictions, liveRankGrants } from "@/db/schema";

// Non-default rules restrict regular features and grant Live Rank.
// A null window is permanent, including rows created before this migration.
export function activeRule(
  table: typeof accountRestrictions | typeof liveRankGrants,
  now = new Date().toISOString(),
) {
  return and(
    or(isNull(table.expiresAt), gt(table.expiresAt, now)),
    or(isNull(table.resumeAt), lte(table.resumeAt, now)),
  );
}

// A temporary return to default may only pause an existing permanent rule.
// Evaluate under the admin lock. A stale change yields NULL, rejecting the
// non-null history row and rolling back the whole transaction.
export function priorAccess(
  rule: SQLWrapper,
  inherited: boolean,
  pause?: SQLWrapper,
  addingTimed = false,
) {
  const previous = inherited
    ? sql`case when exists ${rule} then 'off' else 'on' end`
    : sql`case when exists ${rule} then 'on' else 'off' end`;
  if (addingTimed)
    return sql`case when not exists ${rule} then ${previous} end`;
  return pause ? sql`case when exists ${pause} then ${previous} end` : previous;
}
