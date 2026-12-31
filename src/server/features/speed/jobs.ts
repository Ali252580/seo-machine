import { AppError } from "@/server/lib/errors";
import {
  type Device,
  type Schedule,
  type Page,
  type Shot,
  listDevices,
} from "@/shared/speed/model";
import {
  local,
  day,
  nextSlot,
  weekAt,
  selectPages,
} from "@/shared/speed/monitor";
import { type Control, type Scope, type Job, load, update } from "./storage";
import { digest } from "../sam/auditValidity";
import { catalog, traffic } from "./inventory";
import { type Config } from "./provider";
export const slot = (page: string, d: Device) => page + ":" + d;
export function createJob(
  v: Control,
  {
    page,
    device,
    actor,
    kind,
    week,
  }: Pick<Job, "page" | "device" | "actor" | "kind" | "week">,
  now: number,
): Job {
  return {
    id: crypto.randomUUID(),
    page,
    device,
    kind,
    actor,
    week,
    at: new Date(now).toISOString(),
    phase: "queued",
    tries: 0,
    explicit: kind === "confirm",
    due: now,
    revision: v.settings.revision,
  };
}
export function manual(
  v: Control,
  page: Page,
  {
    device,
    request,
    explicit,
    quick,
  }: { device: Device; request: string; explicit: boolean; quick?: boolean },
  actor: string,
  now: number,
) {
  const key = digest([
    actor,
    request,
    page.id,
    device,
    ...(quick ? ["quick"] : []),
  ]);
  if (v.requests[key]) return v.requests[key];
  const same = v.jobs.find((j) => j.page.id === page.id && j.device === device);
  if (same) {
    if (!!same.quick !== !!quick) throw new AppError("CONFLICT");
    return same.id;
  }
  if (quick) {
    if (
      v.probes?.some(
        (p) => p.page === page.id && Date.parse(p.at) > now - 60000,
      )
    )
      return page.id;
    if (
      (v.probeAfter ?? 0) > now ||
      v.jobs.some((j) => j.quick && j.page.id === page.id)
    )
      throw new AppError("CONFLICT");
    v.probeAfter = now + 15000;
  }
  const last = v.latest[slot(page.id, device)];
  if (last && now - Date.parse(last) < 300000 && explicit)
    throw new AppError("CONFLICT");
  const job = createJob(v, { page, device, actor, kind: "manual" }, now);
  job.explicit = explicit;
  if (quick) job.quick = true;
  v.jobs.push(job);
  v.requests = Object.fromEntries([
    ...Object.entries(v.requests).slice(-199),
    [key, job.id],
  ]);
  if (!v.confirmed.includes(actor)) v.confirmed.push(actor);
  return job.id;
}
export function configure(v: Control, s: Schedule, actor: string, now: number) {
  if (v.settings.revision !== s.revision) throw new AppError("CONFLICT");
  v.settings = { ...s, revision: s.revision + 1 };
  v.next = nextSlot(s, now);
  v.owner = actor;
  if (s.enabled && !v.confirmed.includes(actor)) v.confirmed.push(actor);
  for (const j of v.jobs)
    if (j.kind !== "manual" && j.phase === "queued") {
      j.phase = "cancelled";
      j.due = 0;
    }
}
function plan(v: Control, pages: Page[], now: number, revision: number) {
  const s = v.settings;
  if (
    !s.enabled ||
    revision !== s.revision ||
    !v.next ||
    Date.parse(v.next) > now
  )
    return false;
  const week = weekAt(now, s.zone);
  // A missed invocation cannot schedule an earlier week, or run before this week's local slot.
  const current = local(now, s.zone);
  const target =
    new Date(Date.parse(week) + ((s.day + 1) % 7) * day)
      .toISOString()
      .slice(0, 10) +
    "T" +
    s.hour;
  if (current < target) {
    v.next = nextSlot(s, now);
    return false;
  }
  v.next = nextSlot(s, now);
  if (v.rounds.some((r) => r.week === week)) return false;
  const chosen = selectPages(pages, s);
  const jobs = chosen.flatMap((p) =>
    listDevices(s.mode).map((d) =>
      createJob(
        v,
        { page: p, device: d, actor: v.owner, kind: "weekly", week },
        now,
      ),
    ),
  );
  const note = chosen.length
    ? v.note
    : "صفحهٔ عمومی مجاز پیدا نشد. صفحات کلیدی پروژه را بررسی کنید.";
  v.rounds = [
    {
      week,
      at: new Date(now).toISOString(),
      zone: s.zone,
      pages: chosen,
      mode: s.mode,
      slots: jobs.map((j) => j.id),
      confirm: [],
      note,
    },
    ...v.rounds,
  ].slice(0, 12);
  v.jobs.push(...jobs);
  return true;
}
export async function prepare(
  s: Scope,
  c: Config,
  now: number,
  allowed: boolean,
) {
  const state = await load(s);
  if (state.previewAt && now - Date.parse(state.previewAt) < 3600000) return;
  const result = await traffic(s, c.caps, now, allowed);
  await update(s, (v) => {
    v.preview = result.pages;
    v.note = result.note;
    v.previewAt = new Date(now).toISOString();
  });
}
export async function scheduleProject(
  s: Scope,
  c: Config,
  now: number,
  allowed: boolean,
) {
  const state = await load(s);
  if (!state.settings.enabled || !state.next || Date.parse(state.next) > now)
    return;
  await prepare(s, c, now, allowed);
  const inventory = await catalog(s, await load(s));
  await update(s, (v) =>
    plan(v, inventory.pages, now, state.settings.revision),
  );
}
export function claim(v: Control, now: number) {
  const job = v.jobs.find(
    (j) =>
      j.due <= now &&
      (j.expires ?? 0) <= now &&
      !v.jobs.some(
        (o) =>
          o !== j &&
          o.phase === "running" &&
          (o.expires ?? 0) > now &&
          j.page.id === o.page.id &&
          o.device === j.device,
      ),
  );
  if (!job) return null;
  if (job.phase !== "cancelled") job.phase = "running";
  job.lease = crypto.randomUUID();
  job.expires = now + 150000;
  return { ...job };
}
export function isLive(v: Control, j: Job) {
  return (
    v.jobs.some(
      (o) => o.id === j.id && o.lease === j.lease && o.phase === "running",
    ) &&
    (j.kind === "manual" ||
      (v.settings.enabled && v.settings.revision === j.revision))
  );
}
export function phase(o: Pick<Shot, "lab" | "field">): Shot["phase"] {
  return o.lab && o.field
    ? "complete"
    : o.lab || o.field
      ? "partial"
      : "failed";
}
