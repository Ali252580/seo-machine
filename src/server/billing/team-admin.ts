import { and, eq, gt, inArray, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  adminEvents,
  adminLocks,
  member as m,
  ownershipRequests as requests,
  invitation as inv,
  organization,
  user,
} from "@/db/schema";
import { consumeInvitationSendBudget } from "@/server/auth/invitation-send-limit";
import {
  teamCommand,
  answerSchema,
  type Command,
  type Actor,
} from "@/shared/teamAdmin";
import { AppError } from "@/server/lib/errors";
import { platformRole, event } from "./admin-actions";

const active = (org: string) =>
  and(
    eq(inv.organizationId, org),
    eq(inv.status, "pending"),
    gt(inv.expiresAt, new Date()),
  );
const open = (org: string) =>
  and(eq(requests.org, org), gt(requests.expires, new Date().toISOString()));
export async function pendingTransfer(org: string) {
  const [row] = await db
    .select({ id: requests.id, uid: m.userId, expires: requests.expires })
    .from(requests)
    .innerJoin(
      m,
      and(eq(m.organizationId, requests.org), eq(m.id, requests.recipient)),
    )
    .where(open(org));
  return row ?? null;
}
type Change = {
  org: string;
  op: string;
  reason: string;
  guard: SQL;
  before: string;
  after: string;
  subject: string;
};
async function commit(
  actor: Actor,
  c: Change,
  build: (tx: typeof db) => Promise<unknown>[],
) {
  const target = "team:" + c.org;
  // A false guard violates the required previous-state column and rolls back the entire batch.
  const entry = event({
    target: c.org,
    actor: actor.userId,
    action: "team:" + c.op,
    reason: c.reason,
    previous: sql`case when ${c.guard} then ${c.before} else null end`,
    result: c.after,
    details: JSON.stringify({ subject: c.subject }),
  });
  await runBatch((tx) => [
    tx
      .insert(adminLocks)
      .values({ target, stamp: entry.id })
      .onConflictDoUpdate({
        target: adminLocks.target,
        set: { stamp: entry.id },
      }),
    tx
      .update(m)
      .set({ role: sql`${m.role}` })
      .where(eq(m.organizationId, c.org)),
    tx.insert(adminEvents).values(entry),
    ...build(tx),
  ]);
}
async function invite(actor: Actor, c: Extract<Command, { op: "invite" }>) {
  const [org] = await db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, c.org));
  if (!org) throw new AppError("NOT_FOUND");
  const id = crypto.randomUUID();
  const pending = db
    .select({ count: sql<number>`count(*)` })
    .from(inv)
    .where(active(c.org));
  const duplicate = db
    .select({ id: inv.id })
    .from(inv)
    .where(and(active(c.org), eq(sql`lower(${inv.email})`, c.email)));
  const exists = db
    .select({ id: m.id })
    .from(m)
    .innerJoin(user, eq(user.id, m.userId))
    .where(
      and(eq(m.organizationId, c.org), eq(sql`lower(${user.email})`, c.email)),
    );
  const guard = sql`(${pending})<20 and not exists ${duplicate} and not exists ${exists}`;
  await consumeInvitationSendBudget(c.org, c.email);
  await commit(
    actor,
    { ...c, guard, before: "new", after: c.role, subject: id },
    (tx) => [
      tx.insert(inv).values({
        id,
        email: c.email,
        inviterId: actor.userId,
        organizationId: c.org,
        role: c.role,
        status: "pending",
        expiresAt: new Date(Date.now() + 604800000),
      }),
    ],
  );
  try {
    const { sendHostedInvitationEmail } = await import("@/server/email/loops");
    const { getHostedBaseUrl } = await import("@/lib/auth");
    await sendHostedInvitationEmail({
      email: c.email,
      inviteUrl: getHostedBaseUrl() + "/accept-invitation/" + id,
      organizationName: org.name,
      inviterName: "SEO Machine",
      inviterEmail: actor.userEmail,
    });
    return { sent: true };
  } catch {
    return { sent: false };
  }
}
function currentMember(org: string, uid: string, role: string) {
  return and(eq(m.organizationId, org), eq(m.userId, uid), eq(m.role, role));
}
export async function manageTeam(actor: Actor, input: Command) {
  if ((await platformRole(actor)) !== "owner") throw new AppError("FORBIDDEN");
  const c = teamCommand.parse(input);
  if (c.op === "invite") return invite(actor, c);
  if (c.op === "cancel") {
    const match = and(active(c.org), eq(inv.id, c.id));
    await commit(
      actor,
      {
        ...c,
        before: "pending",
        after: "canceled",
        subject: c.id,
        guard: sql`exists ${db.select({ id: inv.id }).from(inv).where(match)}`,
      },
      (tx) => [tx.update(inv).set({ status: "canceled" }).where(match)],
    );
  } else if (c.op === "withdraw") {
    const match = and(open(c.org), eq(requests.id, c.id));
    await commit(
      actor,
      {
        ...c,
        before: "pending",
        after: "canceled",
        subject: c.id,
        guard: sql`exists ${db.select({ id: requests.id }).from(requests).where(match)}`,
      },
      (tx) => [tx.delete(requests).where(match)],
    );
  } else {
    if (c.uid === actor.userId) throw new AppError("FORBIDDEN");
    const match = currentMember(c.org, c.uid, c.expected);
    const target = db.select({ id: m.id }).from(m).where(match);
    const safe = sql`exists ${target} and not exists ${db.select({ id: requests.id }).from(requests).where(open(c.org))}`;
    if (c.op === "transfer") {
      const owner = db
        .select({ id: m.id })
        .from(m)
        .where(currentMember(c.org, c.source, "owner"));
      const id = crypto.randomUUID();
      await commit(
        actor,
        {
          ...c,
          guard: sql`${safe} and exists ${owner}`,
          before: "owner",
          after: "pending",
          subject: c.uid,
        },
        (tx) => [
          tx.delete(requests).where(eq(requests.org, c.org)),
          tx.insert(requests).values({
            id,
            org: c.org,
            source: sql`${owner}`,
            recipient: sql`${target}`,
            expires: new Date(Date.now() + 172800000).toISOString(),
          }),
        ],
      );
    } else {
      const role = c.expected === "admin" ? "member" : "admin";
      await commit(
        actor,
        {
          ...c,
          guard: safe,
          before: c.expected,
          after: c.op === "remove" ? "removed" : role,
          subject: c.uid,
        },
        (tx) => [
          c.op === "remove"
            ? tx.delete(m).where(match)
            : tx.update(m).set({ role }).where(match),
        ],
      );
    }
  }
  return { sent: null };
}
export async function answerTransfer(
  actor: Actor & { organizationId: string },
  data: z.infer<typeof answerSchema>,
) {
  const { org, id, accept } = answerSchema.parse(data);
  if (!actor.emailVerified || actor.organizationId !== org)
    throw new AppError("FORBIDDEN");
  const [req] = await db
    .select()
    .from(requests)
    .where(and(open(org), eq(requests.id, id)));
  if (!req) throw new AppError("NOT_FOUND");
  const current = db
    .select({ id: requests.id })
    .from(requests)
    .where(and(open(org), eq(requests.id, id)));
  const source = db
    .select({ id: m.id })
    .from(m)
    .where(
      and(eq(m.organizationId, org), eq(m.id, req.source), eq(m.role, "owner")),
    );
  const target = db
    .select({ id: m.id })
    .from(m)
    .where(
      and(
        eq(m.organizationId, org),
        eq(m.id, req.recipient),
        eq(m.userId, actor.userId),
        inArray(m.role, ["member", "admin"]),
      ),
    );
  await commit(
    actor,
    {
      org,
      op: accept ? "accept" : "decline",
      reason: accept ? "پذیرش صریح مالکیت توسط عضو" : "رد انتقال توسط عضو",
      subject: actor.userId,
      before: "pending",
      after: accept ? "owner" : "declined",
      guard: sql`exists ${current} and exists ${source} and exists ${target}`,
    },
    (tx) => [
      ...(accept
        ? [
            tx
              .update(m)
              .set({
                role: sql`case when ${m.id}=${req.recipient} then 'owner' else 'admin' end`,
              })
              .where(
                and(
                  eq(m.organizationId, org),
                  inArray(m.id, [req.source, req.recipient]),
                ),
              ),
          ]
        : []),
      tx
        .delete(requests)
        .where(and(eq(requests.org, org), eq(requests.id, id))),
    ],
  );
}
