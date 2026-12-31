import { previewProjects } from "./directory-projects";
import { financeBounds } from "@/shared/financeRange";
import { activeSessions, reconcile } from "./recovery";
import { listGuests } from "./project-guest";
import { pendingTransfer } from "./team-admin";
import { customerOps } from "./customer-ops";
import type { AdminBillingOverview as Overview } from "./admin-overview";
import {
  and,
  eq,
  gt,
  max,
  inArray,
  desc,
  or,
  like,
  gte,
  lt,
} from "drizzle-orm";
import { db } from "@/db";
import {
  session,
  invitation,
  organization,
  adminEvents,
  audits,
} from "@/db/schema";
import type { z } from "zod";
import { directoryInput } from "@/shared/growth";
export { directoryInput };
type Filters = z.infer<typeof directoryInput>;
const normalize = (s: string) =>
  s.toLowerCase().replaceAll("ي", "ی").replaceAll("ك", "ک").trim();
export function directoryPage(data: Overview, input: Filters, all = false) {
  const { view, id, group, status, role, order } = input;
  const q = normalize(input.q);
  const orgView = view === "organizations";
  const orgMap = new Map(data.workspaces.map((w) => [w.id, w]));
  const matched = new Set<string>();
  const matches = (...keys: (string | null)[]) =>
    !q || normalize(keys.join(" ")).includes(q);
  if (q) {
    for (const p of data.projects)
      if (matches(p.id, p.name, p.domain)) matched.add(p.organizationId);
    for (const w of data.workspaces)
      if (w.projectMatch || matches(w.name, w.id)) matched.add(w.id);
    if (orgView)
      for (const u of data.users)
        if (matches(u.name, u.email, u.id))
          u.workspaces.forEach((w) => matched.add(w.id));
  }
  const counts = { all: 0, used: 0, unused: 0, empty: 0, setup: 0 };
  const users = orgView
    ? []
    : data.users.filter((u) => {
        if (id) return u.id === id;
        if (
          q &&
          !matches(u.name, u.email, u.id) &&
          !u.workspaces.some((w) => matched.has(w.id))
        )
          return false;
        const state = u.blocked.includes("account")
          ? "disabled"
          : u.emailVerified
            ? "enabled"
            : "pending";
        if (
          (status !== "all" && status !== state) ||
          (role !== "all" && role !== (u.liveRankAdmin ? "admin" : u.staffRole))
        )
          return false;
        const usage = u.calls ? "used" : "unused";
        const empty = !u.workspaces.some((w) => orgMap.get(w.id)?.projectCount);
        const setup = !u.milestones.includes("domain");
        if (setup) counts.setup++;
        counts.all++;
        counts[usage]++;
        if (empty) counts.empty++;
        return (
          (group === "setup" && setup) ||
          group === "all" ||
          group === usage ||
          (group === "empty" && empty)
        );
      });
  const orgs = orgView
    ? data.workspaces.filter((w) =>
        id ? w.id === id : !q || matched.has(w.id),
      )
    : [];
  const total = orgView ? orgs.length : users.length;
  const pages = Math.max(1, Math.ceil(total / 25)),
    page = Math.min(input.page, pages),
    start = (page - 1) * 25;
  const collator = new Intl.Collator("fa");
  type Item = {
    id: string;
    name: string;
    usageUsd: number;
    createdAt: string;
    lastUsageAt?: string | null;
  };
  const compare = (a: Item, b: Item) =>
    (order === "name"
      ? collator.compare(a.name, b.name)
      : order === "cost"
        ? b.usageUsd - a.usageUsd
        : order === "activity"
          ? (b.lastUsageAt ?? "").localeCompare(a.lastUsageAt ?? "")
          : b.createdAt.localeCompare(a.createdAt)) || a.id.localeCompare(b.id);
  users.sort(compare);
  orgs.sort(compare);
  const subset = all ? users : users.slice(start, start + 25);
  const workspaces = all ? orgs : orgs.slice(start, start + 25);
  const ids = new Set(
    orgView
      ? workspaces.map((w) => w.id)
      : subset.flatMap((u) => u.workspaces.map((w) => w.id)),
  );
  return {
    users:
      orgView && id
        ? data.users
            .filter((u) => u.workspaces.some((w) => ids.has(w.id)))
            .map((u) => ({
              ...u,
              workspaces: u.workspaces.filter((w) => ids.has(w.id)),
              blocked: [],
              usageUsd: 0,
              calls: 0,
              lastUsageAt: null,
              lastFeature: null,
            }))
        : subset,
    workspaces: orgView
      ? workspaces
      : data.workspaces
          .filter((w) => ids.has(w.id))
          .map((w) => ({ ...w, memberEmails: [], ownerEmail: null })),
    projects:
      orgView && !id
        ? []
        : data.projects.filter((p) => ids.has(p.organizationId)),
    usage: id
      ? data.usage.filter(
          (r) => ids.has(r.organizationId) && (orgView || r.userId === id),
        )
      : [],
    payments: id ? data.payments.filter((p) => ids.has(p.organizationId)) : [],
    directory: { ...input, counts, total, page, pages },
  };
}
export async function buildDirectory(data: Overview, input: Filters) {
  const subset = directoryPage(data, input);
  const { id, view } = input;
  const userView = view === "users";
  const uid = subset.users.map((u) => u.id);
  const orgIds = subset.workspaces.map((w) => w.id);
  if (userView && !id && orgIds.length)
    subset.projects = await previewProjects(orgIds);
  const subject = userView ? subset.users[0] : undefined;
  const detail = !!id && subset.directory.total === 1;
  const { from, to: end } = financeBounds(data.range);
  const [sessions, invites, runs, events, ops, logins, ledger] =
    await Promise.all([
      userView && uid.length
        ? db
            .select({ userId: session.userId, latest: max(session.createdAt) })
            .from(session)
            .where(inArray(session.userId, uid))
            .groupBy(session.userId)
        : [],
      detail
        ? db
            .select({
              id: invitation.id,
              name: organization.name,
              email: invitation.email,
              role: invitation.role,
              expires: invitation.expiresAt,
            })
            .from(invitation)
            .innerJoin(
              organization,
              eq(organization.id, invitation.organizationId),
            )
            .where(
              and(
                eq(invitation.status, "pending"),
                gt(invitation.expiresAt, new Date()),
                subject
                  ? eq(invitation.email, subject.email)
                  : eq(invitation.organizationId, id),
              ),
            )
        : [],
      detail && orgIds.length
        ? db
            .select({
              projectId: audits.projectId,
              status: audits.status,
              started: audits.startedAt,
            })
            .from(audits)
            .where(
              inArray(
                audits.projectId,
                subset.projects.map((p) => p.id),
              ),
            )
            .orderBy(audits.startedAt)
        : [],
      detail
        ? db
            .select()
            .from(adminEvents)
            .where(
              and(
                gte(adminEvents.createdAt, from),
                lt(adminEvents.createdAt, end),
                or(
                  and(
                    or(
                      eq(adminEvents.action, "credit"),
                      like(adminEvents.action, "team:%"),
                      like(adminEvents.action, "limit:%"),
                    ),
                    inArray(adminEvents.target, orgIds),
                  ),
                  userView
                    ? and(
                        eq(adminEvents.target, id),
                        or(
                          eq(adminEvents.action, "role"),
                          eq(adminEvents.action, "internal"),
                          like(adminEvents.action, "export:%"),
                          like(adminEvents.action, "case:%"),
                          like(adminEvents.action, "access:%"),
                          like(adminEvents.action, "recovery:%"),
                        ),
                      )
                    : undefined,
                ),
              ),
            )
            .orderBy(desc(adminEvents.createdAt))
            .limit(200)
        : [],
      detail ? customerOps(subject?.id, orgIds) : null,
      detail && subject && !subject.liveRankAdmin
        ? activeSessions(subject.id)
        : null,
      detail && !userView && id ? reconcile(id) : null,
    ]);
  const actors = new Set(events.map((e) => e.actor));
  const latest = new Map(runs.map((r) => [r.projectId, r]));
  return {
    ...subset,
    logins,
    ledger,
    guests: detail && !userView && id ? await listGuests(id) : [],
    transfer: detail && !userView && id ? await pendingTransfer(id) : null,
    ops,
    agents: detail
      ? data.users
          .filter(
            (u) =>
              (u.liveRankAdmin || u.staffRole === "support") &&
              !u.blocked.includes("account"),
          )
          .map((u) => ({ id: u.id, name: u.name, email: u.email }))
      : [],
    range: data.range,
    walletRialsPerDollar: data.walletRialsPerDollar,
    events,
    invites: invites.map((i) => ({ ...i, expires: i.expires.toISOString() })),
    actors: data.users
      .filter((u) => actors.has(u.id))
      .map((u) => ({ id: u.id, email: u.email })),
    sessions: sessions.map((s) => ({
      id: s.userId,
      at: s.latest?.toISOString(),
    })),
    runs: Array.from(latest.values()),
  };
}
export type DirectoryResult = Awaited<ReturnType<typeof buildDirectory>>;
