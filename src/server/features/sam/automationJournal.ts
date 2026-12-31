import { and, desc, eq, isNull, like, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  projects,
  projectContextSections as sections,
  member,
  user,
  spendHolds,
} from "@/db/schema";
import {
  policySchema,
  defaultPolicy,
  quote,
  slotKey,
  type Policy,
} from "@/shared/automationPolicy";
import { skillRunSchema, type AutomaticSkill } from "@/shared/automaticSkills";
import {
  runCredits,
  awaitingReceipt,
  withRunCredits,
  inReservation,
} from "@/server/billing/runCredits";
import { hold, release, withLease } from "@/server/billing/spend-controls";
import {
  getAutomationEnabled,
  SKILL_AUTOMATION_KEY,
} from "./automationSettings";
import { AppError } from "@/server/lib/errors";
const prefix = "system:automation-run:";
const settings = "system:automation-policy";
const where = (projectId: string, key: string) =>
  and(eq(sections.projectId, projectId), eq(sections.key, key));
export async function policyFor(projectId: string) {
  const [row] = await db
    .select({ content: sections.content })
    .from(sections)
    .where(where(projectId, settings));
  return row ? policySchema.parse(JSON.parse(row.content)) : defaultPolicy;
}
export async function changePolicy(projectId: string, p: Policy) {
  const next = { ...p, revision: p.revision + 1 };
  const row = {
    projectId,
    key: settings,
    content: JSON.stringify(next),
    updatedAt: new Date().toISOString(),
    updatedBy: "user" as const,
  };
  const current = await policyFor(projectId);
  if (current.revision !== p.revision) return false;
  const changed =
    p.revision === 0
      ? await db
          .insert(sections)
          .values(row)
          .onConflictDoNothing()
          .returning({ key: sections.key })
      : await db
          .update(sections)
          .set(row)
          .where(
            and(
              where(projectId, settings),
              eq(sections.content, JSON.stringify(current)),
            ),
          )
          .returning({ key: sections.key });
  return changed.length === 1;
}
const entry = z.object({
  org: z.string(),
  projectId: z.string(),
  id: z.string(),
  name: z.union([skillRunSchema.shape.name, z.literal("weekly")]),
  manual: z.boolean(),
  slot: z.string(),
  revision: z.number(),
  started: z.string(),
  heartbeat: z.string(),
  stage: z.enum([
    "queued",
    "collect",
    "persist",
    "settle",
    "complete",
    "skipped",
    "uncertain",
    "cancelled",
    "failed",
  ]),
  charged: z.number(),
  reserved: z.number(),
  note: z.string(),
  run: skillRunSchema.optional(),
  receipt: z.string().max(150).optional(),
});
type Entry = z.infer<typeof entry>;
export async function history(projectId: string, org: string, limit = 20) {
  const rows = await db
    .select({ content: sections.content })
    .from(sections)
    .where(
      and(eq(sections.projectId, projectId), like(sections.key, prefix + "%")),
    )
    .orderBy(desc(sections.updatedAt))
    .limit(limit);
  return rows.flatMap((row) => {
    const parsed = entry.safeParse(JSON.parse(row.content));
    return parsed.success &&
      parsed.data.org === org &&
      parsed.data.projectId === projectId
      ? [parsed.data]
      : [];
  });
}
async function setStage(
  job: Entry,
  patch: Partial<Entry>,
  expected = JSON.stringify(job),
) {
  const next = { ...job, ...patch, heartbeat: new Date().toISOString() };
  const updated = await db
    .update(sections)
    .set({
      updatedAt: next.heartbeat,
      content: JSON.stringify(next),
      title: next.stage,
    })
    .where(
      and(
        where(job.projectId, prefix + job.slot),
        eq(sections.content, expected),
      ),
    )
    .returning({ key: sections.key });
  if (!updated.length) throw new Error("Run superseded");
  Object.assign(job, next);
}
async function actor(projectId: string) {
  const [owner] = await db
    .select({
      organizationId: projects.organizationId,
      userId: user.id,
      userEmail: user.email,
      projectId: projects.id,
    })
    .from(projects)
    .innerJoin(member, eq(member.organizationId, projects.organizationId))
    .innerJoin(user, eq(member.userId, user.id))
    .where(
      and(
        eq(projects.id, projectId),
        isNull(projects.archivedAt),
        eq(member.role, "owner"),
      ),
    )
    .orderBy(member.userId)
    .limit(1);
  if (!owner) throw new AppError("FORBIDDEN");
  return owner;
}
export type Control = {
  id: string;
  alive: () => Promise<boolean>;
  checkpoint: (run?: z.infer<typeof skillRunSchema>) => Promise<void>;
  limited: boolean;
};
type Request = {
  projectId: string;
  name: AutomaticSkill | "weekly";
  manual: boolean;
  revision?: number;
  dataOnly?: boolean;
};
export async function controlled(
  req: Request,
  task: (c: Control) => Promise<boolean>,
) {
  const { projectId, name, manual } = req;
  const customer = await actor(projectId);
  const policy = await policyFor(projectId);
  if (req.revision !== undefined && policy.revision !== req.revision)
    return false;
  const [unresolved] = await db
    .select({ id: sections.key })
    .from(sections)
    .where(
      and(
        eq(sections.projectId, projectId),
        like(sections.key, prefix + name + ":%"),
        eq(sections.title, "uncertain"),
      ),
    )
    .limit(1);
  if (unresolved) return false;
  const estimate = quote(req.dataOnly ? "seo-audit" : name, policy);
  const now = new Date().toISOString();
  const slot = slotKey(name, manual, Date.parse(now), policy.revision);
  const job: Entry = {
    org: customer.organizationId,
    projectId,
    id: crypto.randomUUID(),
    name,
    manual,
    slot,
    revision: policy.revision,
    started: now,
    heartbeat: now,
    stage: "queued",
    charged: 0,
    reserved: estimate.high ?? 0,
    note: "",
  };
  const key = prefix + slot;
  const inserted = await db
    .insert(sections)
    .values({
      projectId,
      key,
      title: job.stage,
      content: JSON.stringify(job),
      updatedAt: now,
      updatedBy: "sam",
    })
    .onConflictDoNothing()
    .returning({ key: sections.key });
  if (!inserted.length) return false;
  const alive = async () => {
    const [latest] = await db
      .select({ content: sections.content })
      .from(sections)
      .where(where(projectId, key));
    return (
      latest?.content === JSON.stringify(job) &&
      (await actor(projectId)).organizationId === job.org &&
      (await policyFor(projectId)).revision === job.revision &&
      (manual ||
        (await getAutomationEnabled(
          projectId,
          name === "weekly" ? undefined : SKILL_AUTOMATION_KEY,
        )))
    );
  };
  if (!(await alive())) {
    await setStage(job, { stage: "cancelled" });
    return false;
  }
  let limited = estimate.blocked;
  if (job.reserved)
    try {
      await hold(customer, job.reserved, job.id, policy);
    } catch (e) {
      if (!(e instanceof AppError) || e.code !== "INSUFFICIENT_CREDITS")
        throw e;
      limited = true;
    }
  if (limited) {
    job.note = "";
    await setStage(job, {
      reserved: 0,
      note: "سقف یا موجودی کافی نیست. فقط داده‌های رایگان در دسترس‌اند.",
    });
  }
  await setStage(job, { stage: "collect" });
  const checkpoint: Control["checkpoint"] = async (run) => {
    if (!(await alive())) throw new Error("Run cancelled");
    await setStage(job, {
      stage: "persist",
      charged: runCredits() ?? 0,
      ...(run ? { run } : {}),
    });
  };
  const execute = async () => {
    try {
      const ok = await task({ id: job.id, alive, checkpoint, limited });
      const uncertain = awaitingReceipt();
      await setStage(job, {
        stage: uncertain ? "uncertain" : "settle",
        charged: runCredits() ?? 0,
      });
      if (!uncertain) {
        if (job.reserved) await release(job.id, customer);
        await setStage(job, { stage: limited || !ok ? "skipped" : "complete" });
      }
      return ok;
    } catch (error) {
      await setStage(job, {
        stage: awaitingReceipt() ? "uncertain" : "failed",
        charged: runCredits() ?? 0,
        note: "اجرا کامل نشد. پیش از هزینهٔ دوباره، رسید را بررسی کنید.",
      }).catch(() => {});
      if (job.stage === "failed" && job.reserved)
        await release(job.id, customer);
      throw error;
    }
  };
  return withRunCredits(() =>
    job.reserved
      ? inReservation({ id: job.id, customer, cap: job.reserved, seq: 0 }, () =>
          withLease(job.id, customer, execute),
        )
      : execute(),
  );
}
// A crash before collection has no provider side effects. Later stages are
// fenced for human reconciliation rather than silently buying the work again.
export async function reconcileInterrupted() {
  const rows = await db
    .select({
      content: sections.content,
      projectId: sections.projectId,
      org: projects.organizationId,
    })
    .from(sections)
    .innerJoin(projects, eq(projects.id, sections.projectId))
    .where(
      and(
        like(sections.key, prefix + "%"),
        inArray(sections.title, ["queued", "collect", "persist", "settle"]),
      ),
    )
    .orderBy(sections.updatedAt)
    .limit(24);
  for (const row of rows) {
    const parsed = entry.safeParse(JSON.parse(row.content));
    if (!parsed.success) continue;
    const job = parsed.data;
    if (
      job.projectId !== row.projectId ||
      job.org !== row.org ||
      Date.now() - Date.parse(job.heartbeat) < 15 * 60000
    )
      continue;
    const safe = job.stage === "queued" || job.stage === "settle";
    await setStage(
      job,
      {
        stage: safe
          ? job.stage === "settle"
            ? "complete"
            : "cancelled"
          : "uncertain",
        note: "اجرای قطع‌شده بررسی شد. خرید دوباره انجام نشد.",
      },
      row.content,
    ).catch(() => null);
    if (safe && ["complete", "cancelled"].includes(job.stage))
      await db
        .delete(spendHolds)
        .where(
          and(
            eq(spendHolds.org, job.org),
            eq(spendHolds.id, job.id),
            eq(spendHolds.project, job.projectId),
          ),
        );
  }
}

// Confirming a provider-side failure never creates or reverses a ledger debit.
// Positive or unmatched provider costs must go through ledger reconciliation.
export async function closeUnbilled(
  projectId: string,
  org: string,
  userId: string,
  id: string,
  proof: string,
) {
  const job = (await history(projectId, org, 100)).find(
    (j) => j.id === id && j.stage === "uncertain",
  );
  if (!job || !job.slot.startsWith(job.name + ":"))
    throw new AppError("CONFLICT");
  const [row] = await db
    .select({ content: sections.content })
    .from(sections)
    .where(where(projectId, prefix + job.slot));
  if (
    !row ||
    JSON.stringify(entry.parse(JSON.parse(row.content))) !== JSON.stringify(job)
  )
    throw new AppError("CONFLICT");
  await setStage(
    job,
    {
      stage: "settle",
      receipt: proof,
      note: "مالک، تسویهٔ قبلی و نبود هزینهٔ اضافه را تأیید کرد. " + userId,
    },
    row.content,
  );
  await db
    .delete(spendHolds)
    .where(
      and(
        eq(spendHolds.org, org),
        eq(spendHolds.project, projectId),
        eq(spendHolds.id, id),
      ),
    );
  await setStage(job, { stage: "cancelled" });
}
