import { controlSchema } from "./validation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { projects, member, user, billingUsage } from "@/db/schema";
import { hasOrgPermission } from "@/lib/org-permissions";
import { readRestrictions } from "../accountAccess";
import { policyFor } from "../sam/automationJournal";
import { hold, release } from "@/server/billing/spend-controls";
import {
  hasUnlimitedAdminWallet,
  trackUsageCreditSpend,
  getOrCreateOrganizationCustomer,
} from "@/server/billing/subscription";
import { type Outcome, type Shot } from "@/shared/speed/model";
import { weekAt, observe } from "@/shared/speed/monitor";
import {
  type Control,
  type Job,
  type Scope,
  listControls,
  scopeFor,
  load,
  update,
  saveShot,
  shots,
} from "./storage";
import { claim, phase, slot, isLive, createJob, scheduleProject } from "./jobs";
import {
  config,
  type Config,
  fieldRequest,
  labRequest,
  retryable,
  destination,
} from "./provider";
import { attachEvidence } from "./actions";
import { publicPage } from "./evidence";
async function actorFor(s: Scope, id: string) {
  const [who] = await db
    .select({
      userId: user.id,
      userEmail: user.email,
      role: member.role,
      organizationId: projects.organizationId,
      projectId: projects.id,
    })
    .from(projects)
    .innerJoin(member, eq(member.organizationId, projects.organizationId))
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(eq(projects.id, s.id), isNull(projects.archivedAt), eq(user.id, id)),
    );
  if (!who || !hasOrgPermission(who.role, { integration: ["manage"] }))
    return null;
  const blocked = await readRestrictions(who.userId);
  return blocked.some((v) =>
    ["account", "audit", "recommendations"].includes(v),
  )
    ? null
    : { ...who, search: !blocked.includes("search-performance") };
}
type Actor = NonNullable<Awaited<ReturnType<typeof actorFor>>>;
const receipt = (id: string) => "speed:" + id;
async function paid(j: Job, actor: Actor) {
  const [row] = await db
    .select({ amount: billingUsage.chargedCredits })
    .from(billingUsage)
    .where(
      and(
        eq(billingUsage.id, receipt(j.id)),
        eq(billingUsage.organizationId, actor.organizationId),
        eq(billingUsage.projectId, actor.projectId),
        eq(billingUsage.userId, actor.userId),
      ),
    );
  return row?.amount;
}
async function reserve(actor: Actor, j: Job) {
  const policy = await policyFor(actor.projectId);
  if (policy.mode === "enforce" && policy.perRun < 1) return false;
  if (await hasUnlimitedAdminWallet(actor)) return true;
  await getOrCreateOrganizationCustomer(actor);
  await hold(
    actor,
    1,
    receipt(j.id),
    policy.mode === "enforce" ? policy : undefined,
  );
  return true;
}
async function settle(actor: Actor, j: Job) {
  const previous = await paid(j, actor);
  if (previous !== undefined) return previous;
  await trackUsageCreditSpend({
    customer: actor,
    customerId: actor.organizationId,
    creditFeature: "site_audit",
    holdId: receipt(j.id),
    speedTest: true,
    monthlyRemaining: 1,
    costUsd: 0,
    properties: {
      provider: j.quick ? "direct_speed" : "pagespeed",
      strategy: j.device,
    },
  });
  return (await paid(j, actor)) ?? 0;
}
function historyIds(v: Control, k: string) {
  return [
    ...(v.recent[k] ?? []),
    v.lastLab[k],
    v.lastField[k],
    ...v.rounds.flatMap((r) => r.slots),
  ].filter(Boolean);
}
const base = (j: Job) => ({
  id: j.id,
  page: j.page,
  at: j.at,
  device: j.device,
  week: j.week,
  quick: j.quick,
  kind: j.kind,
});
async function finish(s: Scope, j: Job, o: Outcome, v: Control) {
  const k = slot(j.page.id, j.device);
  const previous = await shots(s, historyIds(v, k));
  const result: Shot = {
    ...base(j),
    ...o,
    phase:
      j.phase === "cancelled"
        ? "cancelled"
        : j.quick && o.probe
          ? "complete"
          : phase(o),
  };
  await saveShot(s, result);
  await attachEvidence(s, result);
  await update(s, (st) => {
    if (!st.jobs.some((x) => x.id === j.id && x.lease === j.lease)) return;
    st.jobs = st.jobs.filter((x) => x.id !== j.id);
    st.recent[k] = [j.id, ...(st.recent[k] ?? [])].slice(0, 8);
    if (result.probe)
      st.probes = [
        { ...result.probe, page: j.page.id },
        ...(st.probes ?? []).filter((p) => p.page !== j.page.id),
      ].slice(0, 30);
    if (result.lab) st.lastLab[k] = j.id;
    if (result.field) st.lastField[k] = j.id;
    const week = j.week ?? weekAt(Date.now(), st.settings.zone);
    const confirm = observe(st.alerts, result, previous, week);
    const round = st.rounds.find((r) => r.week === week);
    if (
      confirm &&
      round &&
      st.settings.enabled &&
      j.revision === st.settings.revision
    ) {
      const check = createJob(
        st,
        {
          page: j.page,
          device: j.device,
          actor: j.actor,
          kind: "confirm",
          week,
        },
        Date.now(),
      );
      check.due = Math.max(Date.now(), Date.parse(result.lab!.at)) + 300000;
      st.jobs.push(check);
      round.confirm.push(check.id);
    }
  });
}
async function defer(s: Scope, j: Job, o: Outcome) {
  await saveShot(s, { ...base(j), ...o, phase: "queued" });
  await update(s, (v) => {
    const active = v.jobs.find((x) => x.id === j.id && x.lease === j.lease);
    if (!active) return;
    active.phase = "queued";
    delete active.expires;
    delete active.lease;
    active.tries++;
    active.due = Date.now() + 15000;
  });
}
async function executeQuick(
  s: Scope,
  j: Job,
  c: Config,
  actor: Actor,
  { stage, alive }: { stage: Shot | undefined; alive: () => Promise<boolean> },
): Promise<Outcome> {
  const ctx = { id: s.id, caps: c.caps, alive };
  const out: Outcome = {};
  if (stage?.probe) {
    out.probe = stage.probe;
    out.charged = stage.charged;
  } else {
    if (!(await reserve(actor, j).catch(() => false)))
      return { labError: { code: "credit" } };
    const { measureResponse } = await import("./directProbe");
    try {
      out.probe = await measureResponse(j.page.url, s.domain);
    } catch {
      return { labError: { code: "temporary" } };
    }
  }
  if (!(await alive())) return { labError: { code: "blocked" } };
  if (out.charged === undefined) {
    await saveShot(s, { ...base(j), ...out, phase: "running" });
    try {
      out.charged = await settle(actor, j);
    } catch {
      return { labError: { code: "credit" } };
    }
  }
  if (c.crux) Object.assign(out, await fieldRequest(ctx, c, s, j));
  return out;
}
async function execute(s: Scope, j: Job, v: Control, c: Config, actor: Actor) {
  const k = slot(j.page.id, j.device);
  const alive = async () =>
    (await scopeFor(s.id)).stamp === s.stamp &&
    isLive(await load(s), j) &&
    !!(await actorFor(s, j.actor));
  const ctx = { id: s.id, caps: c.caps, alive };
  const prev = await shots(s, [j.id, v.lastLab[k]]);
  const stage = prev.find((x) => x.id === j.id);
  if (j.quick) return executeQuick(s, j, c, actor, { stage, alive });
  const cached = prev.find((x) => x.id === v.lastLab[k])?.lab;
  const out: Outcome = {};
  if (stage?.lab) {
    out.lab = stage.lab;
    out.cached = stage.cached;
    out.charged = stage.charged;
  } else if (
    !j.explicit &&
    cached &&
    Date.now() - Date.parse(cached.at) < c.ttl
  ) {
    out.lab = cached;
    out.cached = true;
  } else if (!c.enabled) out.labError = { code: "disabled" };
  else if (
    !j.tries &&
    v.latest[k] &&
    Date.now() - Date.parse(v.latest[k]) < 300000
  )
    out.labError = {
      code: "cooldown",
      retry: new Date(Date.parse(v.latest[k]) + 300000).toISOString(),
    };
  if (stage?.field) {
    out.field = stage.field;
    out.fieldCached = stage.fieldCached;
  } else if (stage?.fieldError && !retryable(stage.fieldError))
    out.fieldError = stage.fieldError;
  if (stage?.labError && !retryable(stage.labError))
    out.labError = stage.labError;
  if (!out.lab && !out.labError) {
    const reserved = await reserve(actor, j).catch(() => false);
    if (!reserved) out.labError = { code: "credit" };
    else {
      const response = await labRequest(ctx, c, s, j);
      if (response.data) out.lab = response.data;
      else out.labError = response.error;
      if (
        response.error?.code !== "quota" &&
        response.error?.code !== "blocked"
      )
        await update(s, (state) => {
          state.latest[k] = new Date().toISOString();
        });
    }
  }
  if (out.lab && !out.cached && out.charged === undefined) {
    if (!(await alive())) return { labError: { code: "blocked" } } as Outcome;
    await saveShot(s, { ...base(j), ...out, phase: "running" });
    try {
      out.charged = await settle(actor, j);
    } catch {
      delete out.lab;
      out.labError = { code: "credit" };
    }
  }
  if (!out.field && !out.fieldError)
    Object.assign(out, await fieldRequest(ctx, c, s, j));
  return out;
}
async function processJob(s: Scope, j: Job, c: Config) {
  const v = await load(s);
  const actor = await actorFor(s, j.actor);
  try {
    const expired = j.week && j.week !== weekAt(Date.now(), v.settings.zone);
    if (
      !actor ||
      expired ||
      !isLive(v, j) ||
      !publicPage(j.page.url, s.domain) ||
      !(await destination(j.page.url))
    ) {
      return await finish(
        s,
        j,
        {
          labError: {
            code: expired
              ? "expired"
              : j.phase === "cancelled"
                ? "cancelled"
                : "blocked",
          },
        },
        v,
      );
    }
    const out = await execute(s, j, v, c, actor);
    if (!j.tries && (retryable(out.labError) || retryable(out.fieldError)))
      return await defer(s, j, out);
    await finish(s, j, out, v);
  } finally {
    if (actor) await release(receipt(j.id), actor);
  }
}
export async function drain(
  s: Scope,
  c: Config,
  limit = 3,
  waitForRetry = false,
) {
  const start = Date.now();
  for (let i = 0; i < limit && Date.now() - start < 105000; i++) {
    const v = await load(s);
    const now = Date.now();
    if (!v.jobs.some((j) => j.due <= now && (j.expires ?? 0) <= now)) {
      const delay = Math.min(
        ...v.jobs
          .filter((j) => j.phase === "queued" && j.tries === 1)
          .map((j) => j.due - now),
      );
      if (
        !waitForRetry ||
        delay <= 0 ||
        delay > 15000 ||
        now - start + delay > 100000
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    const j = await update(s, (st) => claim(st, Date.now()));
    if (!j) break;
    await processJob(s, j, c);
  }
}
export async function tickSpeed() {
  const c = await config(),
    now = Date.now();
  const controls = await listControls();
  let failed = 0;
  const due = controls.filter((x) => {
    let v: Control;
    try {
      v = controlSchema.parse(JSON.parse(x.content));
    } catch {
      failed++;
      return false;
    }
    return (
      v.jobs.some((j) => j.due <= now) || (v.next && Date.parse(v.next) <= now)
    );
  });
  const start = Date.now();
  for (const row of due) {
    if (Date.now() - start > 130000) break;
    try {
      const s = await scopeFor(row.id),
        v = await load(s);
      if (v.next && Date.parse(v.next) <= now) {
        const actor = await actorFor(s, v.owner);
        if (actor) await scheduleProject(s, c, now, actor.search);
        else
          await update(s, (st) => {
            st.settings.enabled = false;
            st.next = null;
            st.note = "دسترسی مدیر پایش تغییر کرده است.";
          });
      }
      await Promise.all([drain(s, c, 20, true), drain(s, c, 20, true)]);
    } catch {
      failed++;
    }
  }
  return { due: due.length, failed };
}
