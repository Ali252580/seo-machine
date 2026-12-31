import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { spendCaps as caps, spendHolds as holds, projects } from "@/db/schema";
export async function walletLimits(org: string, actor: string, owner: boolean) {
  const now = new Date().toISOString(),
    month = now.slice(0, 7) + "-01";
  const [active, limits] = await Promise.all([
    owner
      ? db
          .select({
            id: holds.id,
            amount: holds.amount,
            project: projects.name,
            expires: holds.expires,
          })
          .from(holds)
          .leftJoin(
            projects,
            and(
              eq(projects.id, holds.project),
              eq(projects.organizationId, org),
            ),
          )
          .where(and(eq(holds.org, org), gt(holds.expires, now)))
          .orderBy(desc(holds.expires))
          .limit(100)
      : [],
    db
      .select({
        scope: caps.scope,
        amount: caps.amount,
        project: projects.name,
        spent:
          sql<number>`(select coalesce(sum(charged_credits),0) from billing_usage where organization_id=${org} and created_at>=${month} and (${caps.scope}='org' or ${caps.scope}='user' and user_id=${caps.subject} or ${caps.scope}='project' and project_id=${caps.subject}))`.mapWith(
            Number,
          ),
        held: sql<number>`(select coalesce(sum(amount),0) from spend_holds where org=${org} and expires>${now} and (${caps.scope}='org' or ${caps.scope}='user' and actor=${caps.subject} or ${caps.scope}='project' and project=${caps.subject}))`.mapWith(
          Number,
        ),
      })
      .from(caps)
      .leftJoin(
        projects,
        and(
          eq(caps.scope, "project"),
          eq(projects.id, caps.subject),
          eq(projects.organizationId, org),
        ),
      )
      .where(
        and(
          eq(caps.org, org),
          sql`(${caps.scope}='org' or ${caps.scope}='user' and ${caps.subject}=${actor} or ${caps.scope}='project' and ${projects.id} is not null)`,
        ),
      ),
  ]);
  return { active, limits };
}
