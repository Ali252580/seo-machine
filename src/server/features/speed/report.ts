import { combinedSummary } from "./summary";
import { summaryIds } from "@/shared/speed/summary";
import { AppError } from "@/server/lib/errors";
import {
  type Device,
  type Page,
  type Shot,
  type Schedule,
  listDevices,
} from "@/shared/speed/model";
import {
  selectPages,
  weekAt,
  shiftWeek,
  sharedIssues,
} from "@/shared/speed/monitor";
import { catalog, archive } from "./inventory";
import {
  load,
  scopeFor,
  shots,
  usage,
  speedDecisions,
  type Scope,
  type Control,
  saveShot,
} from "./storage";
import { digest } from "../sam/auditValidity";
import { slot } from "./jobs";
import { config } from "./provider";
import {
  getCreditBalance,
  hasUnlimitedAdminWallet,
  type BillingCustomerContext,
} from "@/server/billing/subscription";
async function archiveShot(
  s: Scope,
  p: Page,
  d: Device,
  all: Awaited<ReturnType<typeof catalog>>,
): Promise<Shot | null> {
  const lab = await archive(s, p, d, all);
  return lab
    ? {
        id: digest([s.stamp, p.id, d, lab.audit]),
        kind: "manual",
        page: p,
        lab,
        device: d,
        at: lab.at,
        phase: "partial",
        cached: true,
      }
    : null;
}
export async function storeArchive(
  s: Scope,
  id: string,
  d: Device,
  ref: string,
) {
  const all = await catalog(s, await load(s));
  const page = all.pages.find((p) => p.id === id);
  if (!page) throw new AppError("NOT_FOUND");
  const shot = await archiveShot(s, page, d, all);
  if (!shot || shot.id !== ref) throw new AppError("NOT_FOUND");
  await saveShot(s, shot);
}
export async function today(s: Scope) {
  const actions = await speedDecisions(s);
  return actions.map(
    ({ id, title, revision, at, speed, state, page, brief, observation }) => ({
      id,
      title,
      revision,
      at,
      speed,
      state,
      page,
      brief,
      observation,
    }),
  );
}
function forecast(
  v: Control,
  pages: Page[],
  settings: Schedule,
  now: number,
  ttl: number,
) {
  const chosen = selectPages(pages, settings);
  const count = chosen.length * listDevices(settings.mode).length;
  const cache = chosen
    .flatMap((p) => listDevices(settings.mode).map((d) => slot(p.id, d)))
    .filter((k) => v.lastLab[k] && now - Date.parse(v.latest[k]) < ttl).length;
  return { chosen, count, cache };
}
type Input = {
  projectId: string;
  pageId?: string;
  device?: Device;
  shot?: string;
};
export async function report(
  input: Input,
  account: BillingCustomerContext,
  canManage: boolean,
) {
  const s = await scopeFor(input.projectId);
  const [v, c, used, unlimited, balance, actions] = await Promise.all([
    load(s),
    config(),
    usage(s.id),
    hasUnlimitedAdminWallet(account),
    getCreditBalance(account.organizationId),
    today(s),
  ]);
  const inv = await catalog(s, v);
  const pinned = input.shot ? (await shots(s, [input.shot]))[0] : undefined;
  if (
    pinned &&
    pinned.page.id === input.pageId &&
    !inv.denied.has(pinned.page.id) &&
    !inv.pages.some((p) => p.id === pinned.page.id)
  )
    inv.pages.push({ ...pinned.page, source: "history" });
  const pages = inv.pages;
  const has = (id: string, d: Device) =>
    !!(
      v.lastLab[slot(id, d)] ||
      v.lastField[slot(id, d)] ||
      inv.stored.has(slot(id, d))
    );
  const tested = pages.filter(
    (p) =>
      has(p.id, "mobile") ||
      has(p.id, "desktop") ||
      v.probes?.some((x) => x.page === p.id),
  );
  const page = input.pageId
    ? pages.find((p) => p.id === input.pageId)
    : (tested[0] ?? pages[0]);
  const device =
    input.device ??
    (page && !has(page.id, "mobile") && has(page.id, "desktop")
      ? "desktop"
      : "mobile");
  const key = slot(page?.id ?? "", device);
  const weekly = v.rounds[0];
  const all = await shots(s, [
    ...summaryIds(v),
    ...(v.recent[key] ?? []),
    v.lastLab[key],
    v.lastField[key],
    ...v.rounds.flatMap((r) => r.slots),
    ...(weekly?.confirm ?? []),
    ...(input.shot ? [input.shot] : []),
  ]);
  const history = all.filter(
    (h) => h.device === device && h.page.id === page?.id,
  );
  const stored = page ? await archiveShot(s, page, device, inv) : null;
  if (stored && !history.some((h) => h.id === stored.id)) history.push(stored);
  history.sort((a, b) => b.at.localeCompare(a.at));
  const selected = input.shot
    ? history.find((x) => x.id === input.shot)
    : undefined;
  const labs = history
    .filter((x) => x.lab)
    .filter((x, i, r) => r.findIndex((t) => t.lab?.at === x.lab?.at) === i);
  const current = selected ?? labs[0] ?? null;
  const before = current
    ? (labs.find((x) => x.lab!.at < (current.lab?.at ?? current.at)) ?? null)
    : null;
  const field = selected ? selected.field : history.find((x) => x.field)?.field;
  const week = weekAt(Date.now(), v.settings.zone);
  const trend = Array.from({ length: 8 }, (_, i) => {
    const date = shiftWeek(week, i - 7);
    const r = history.find((x) => x.kind === "weekly" && x.week === date);
    return {
      date,
      id: r?.id,
      phase: r?.phase,
      score: r?.lab?.score,
      lcp: r?.lab?.lcp,
      cls: r?.lab?.cls,
      at: r?.lab?.at,
    };
  });
  const roundShots = weekly
    ? all.filter(
        (x) => weekly.slots.includes(x.id) || weekly.confirm.includes(x.id),
      )
    : [];
  const groups = sharedIssues(roundShots).map((g) => ({
    total: g.total,
    items: g.items.map(({ shot, finding }) => ({
      shot: shot.id,
      page: shot.page,
      device: shot.device,
      finding,
    })),
  }));
  const job = v.jobs.find((j) => j.page.id === page?.id && j.device === device);
  return {
    pages,
    page,
    probe: input.shot ? undefined : v.probes?.find((p) => p.page === page?.id),
    device,
    actions,
    summary: combinedSummary(s, v, all, inv),
    canManage,
    hasDomain: !!s.domain,
    covered: tested.length,
    job: job
      ? {
          id: job.id,
          phase: job.phase,
          due: job.due,
          kind: job.kind,
          tries: job.tries,
        }
      : null,
    last: history[0] ?? null,
    current,
    before,
    field,
    trend,
    groups,
    weekly: weekly ?? null,
    alerts: v.alerts
      .filter((a) => !inv.denied.has(a.page))
      .map(({ baselineLab, ...alert }) => ({
        ...alert,
        baselineAt: baselineLab?.at,
      })),
    schedule: v.settings,
    next: v.next,
    note: v.note,
    previewAt: v.previewAt,
    report: roundShots.map((x) => ({
      id: x.id,
      page: x.page.id,
      device: x.device,
      phase: x.phase,
      charged: x.charged,
      issue: x.labError ?? x.fieldError,
    })),
    active: v.jobs.length,
    confirmed: v.confirmed.includes(account.userId),
    crux: !!c.crux,
    psi: !!c.psi,
    enabled: c.enabled,
    limit: c.caps.project,
    used,
    interval: c.interval,
    unlimited,
    balance,
    forecast: forecast(v, pages, v.settings, Date.now(), c.ttl),
    retryAt: v.latest[key] ? Date.parse(v.latest[key]) + 300000 : null,
    connected: !!s.connection,
    audit: inv.audit,
  };
}
