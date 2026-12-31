import { serviceKey } from "./report-feature";
import { reportFeature } from "@/shared/billingLabels";
import { db } from "@/db";
import { billingUsage as u } from "@/db/schema";
import { sql, eq, and, gte, lt, count, desc, max } from "drizzle-orm";
import { AUTUMN_SEO_DATA_CREDITS_PER_USD as units } from "@/shared/billing";
export async function groupedUsage(
  from: string,
  to: string,
  full: boolean,
  detail?: { id: string; org: boolean },
) {
  const within = and(gte(u.createdAt, from), lt(u.createdAt, to));
  const sums = {
    calls: count(),
    raw: sql<number>`sum(${u.rawCostMicros})`.mapWith(Number),
    credits: sql<number>`sum(${u.chargedCredits})`.mapWith(Number),
    billable:
      sql<number>`sum(case when ${u.chargedCredits}>0 then 1 else 0 end)`.mapWith(
        Number,
      ),
  };
  async function group(
    key:
      | typeof u.userId
      | typeof u.organizationId
      | ReturnType<typeof serviceKey>
      | typeof u.provider,
  ) {
    const rows = await db
      .select({ id: key, ...sums })
      .from(u)
      .where(within)
      .groupBy(key)
      .orderBy(desc(sql`sum(${u.chargedCredits})`), key);
    return rows.map(({ id, calls, raw, credits, billable }) => ({
      id,
      calls,
      billable,
      rawCostUsd: raw / 1000000,
      chargedUsd: credits / units,
      marginUsd: credits / units - raw / 1000000,
    }));
  }
  const recent = db
    .select()
    .from(u)
    .where(
      and(
        within,
        detail
          ? eq(detail.org ? u.organizationId : u.userId, detail.id)
          : undefined,
      ),
    )
    .orderBy(desc(u.createdAt), desc(u.id));
  const [
    byUser,
    byOrganization,
    byFeature,
    byProvider,
    rows,
    latest,
    openAI,
    totals,
  ] = await Promise.all([
    group(u.userId),
    group(u.organizationId),
    group(serviceKey()),
    group(u.provider),
    full ? recent : recent.limit(500),
    db
      .select({
        userId: u.userId,
        createdAt: u.createdAt,
        feature: serviceKey(),
      })
      .from(u)
      .where(
        and(
          within,
          sql`${u.id}=(select recent.id from billing_usage recent where recent.user_id=billing_usage.user_id and recent.created_at>=${from} and recent.created_at<${to} order by recent.created_at desc,recent.id desc limit 1)`,
        ),
      ),
    db
      .select({
        projectId: u.projectId,
        organizationId: u.organizationId,
        provider: u.provider,
        createdAt: max(u.createdAt),
        ...sums,
      })
      .from(u)
      .where(and(within, eq(u.provider, "openai")))
      .groupBy(u.organizationId, u.projectId, u.provider),
    db.select(sums).from(u).where(within),
  ]);
  const total = totals[0],
    chargedUsd = (total?.credits ?? 0) / units,
    rawCostUsd = (total?.raw ?? 0) / 1000000;
  return {
    rows: rows.map((r) => ({ ...r, feature: reportFeature(r) })),
    latest,
    openAI: openAI.map((r) => ({
      ...r,
      createdAt: r.createdAt ?? "",
      rawCostMicros: r.raw,
      chargedCredits: r.credits,
    })),
    report: {
      calls: total?.calls ?? 0,
      chargedUsd,
      rawCostUsd,
      marginUsd: chargedUsd - rawCostUsd,
      byUser,
      byOrganization,
      byProvider,
      byFeature,
    },
  };
}
