import { activeRule } from "@/server/features/accessRules";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  projectGuests as guest,
  projects as p,
  user,
  member,
  rankCheckRuns as runs,
  rankSnapshots as ranks,
  audits,
  accountRestrictions,
} from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { auditedChange, platformRole } from "./admin-actions";
import type { Actor } from "@/shared/teamAdmin";
import { grantChange, type GrantChange } from "@/shared/projectGuest";

export async function listGuests(org: string) {
  return db
    .select({
      id: guest.id,
      email: guest.email,
      project: guest.project,
      expires: guest.expires,
    })
    .from(guest)
    .where(and(eq(guest.org, org), gt(guest.expires, new Date().toISOString())))
    .orderBy(guest.expires);
}
export async function changeGuest(actor: Actor, input: GrantChange) {
  if ((await platformRole(actor)) !== "owner") throw new AppError("FORBIDDEN");
  const c = grantChange.parse(input);
  const base = {
    actor: actor.userId,
    target: c.org,
    action: "team:" + c.op,
    reason: c.reason,
  };
  if (c.op === "revoke") {
    const match = and(
      eq(guest.id, c.id),
      eq(guest.org, c.org),
      eq(guest.project, c.project),
    );
    const existing = db.select({ uid: guest.uid }).from(guest).where(match);
    await auditedChange(
      {
        ...base,
        previous: sql`case when exists ${existing} then 'guest' end`,
        result: "revoked",
        details: JSON.stringify({ subject: c.project, id: c.id }),
      },
      (tx) => tx.delete(guest).where(match),
      "guest-org:" + c.org,
    );
    return;
  }
  const [recipient] = await db
    .select({ uid: user.id })
    .from(user)
    .where(
      and(eq(sql`lower(${user.email})`, c.email), eq(user.emailVerified, true)),
    );
  const [project] = await db
    .select({ domain: p.domain })
    .from(p)
    .where(
      and(
        eq(p.id, c.project),
        eq(p.organizationId, c.org),
        isNull(p.archivedAt),
      ),
    );
  if (!recipient || recipient.uid === actor.userId || !project?.domain?.trim())
    throw new AppError("NOT_FOUND");
  const { uid } = recipient;
  const now = Date.now(),
    stamp = new Date(now).toISOString();
  const entry = {
    id: crypto.randomUUID(),
    org: c.org,
    project: c.project,
    domain: project.domain,
    uid,
    email: c.email,
    expires: new Date(now + c.days * 86400000).toISOString(),
  };
  const members = db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.userId, uid), eq(member.organizationId, c.org)));
  const denied = db
    .select({ id: accountRestrictions.userId })
    .from(accountRestrictions)
    .where(
      and(
        eq(accountRestrictions.userId, uid),
        activeRule(accountRestrictions),
        inArray(accountRestrictions.scope, ["account", "reports"]),
      ),
    );
  const active = db
    .select({ id: guest.id })
    .from(guest)
    .where(and(eq(guest.uid, uid), gt(guest.expires, stamp)));
  const valid = db
    .select({ id: p.id })
    .from(p)
    .where(
      and(
        eq(p.id, c.project),
        eq(p.organizationId, c.org),
        eq(p.domain, entry.domain),
        isNull(p.archivedAt),
      ),
    );
  const guard = sql`exists ${valid} and not exists ${members} and not exists ${active} and not exists ${denied}`;
  await auditedChange(
    {
      ...base,
      previous: sql`case when ${guard} then 'none' end`,
      result: "guest",
      details: JSON.stringify({
        subject: c.project,
        id: entry.id,
        uid,
        expires: entry.expires,
      }),
    },
    (tx) =>
      tx
        .insert(guest)
        .values(entry)
        .onConflictDoUpdate({ target: guest.uid, set: entry }),
    "guest:" + uid,
  );
}
// A guest is deliberately never a workspace member. No regular project query
// or mutation is made available to this grant. Only return aggregated results.
export async function readGuest(
  actor: Actor & { blocked?: string[] },
  requested?: string,
) {
  const blocked = actor.blocked ?? [];
  if (
    !actor.emailVerified ||
    blocked.includes("account") ||
    blocked.includes("reports")
  )
    return null;
  const authorized = () =>
    db
      .select({
        id: guest.id,
        project: guest.project,
        domain: guest.domain,
        expires: guest.expires,
      })
      .from(guest)
      .innerJoin(
        p,
        and(
          eq(p.id, guest.project),
          eq(p.organizationId, guest.org),
          eq(p.domain, guest.domain),
          isNull(p.archivedAt),
        ),
      )
      .where(
        and(
          eq(guest.uid, actor.userId),
          eq(guest.email, actor.userEmail.toLowerCase()),
          gt(guest.expires, new Date().toISOString()),
          requested ? eq(guest.project, requested) : undefined,
        ),
      );
  const [scope] = await authorized();
  if (!scope) return null;
  const [checks, history] = await Promise.all([
    blocked.includes("audit")
      ? []
      : db
          .select({ at: audits.completedAt, pages: audits.pagesCrawled })
          .from(audits)
          .where(
            and(
              eq(audits.projectId, scope.project),
              eq(audits.status, "completed"),
              gt(audits.pagesCrawled, 0),
            ),
          )
          .orderBy(desc(audits.completedAt))
          .limit(5),
    blocked.includes("rank-tracking")
      ? []
      : db
          .select({
            at: runs.completedAt,
            measured: sql<number>`count(*)`.mapWith(Number),
            top: sql<number>`sum(case when ${ranks.position} between 1 and 10 then 1 else 0 end)`.mapWith(
              Number,
            ),
          })
          .from(runs)
          .innerJoin(ranks, eq(ranks.runId, runs.id))
          .where(
            and(
              eq(runs.projectId, scope.project),
              eq(runs.status, "completed"),
            ),
          )
          .groupBy(runs.id, runs.completedAt)
          .orderBy(desc(runs.completedAt))
          .limit(5),
  ]);
  if ((await authorized())[0]?.id !== scope.id) return null;
  return { domain: scope.domain, expires: scope.expires, checks, history };
}
