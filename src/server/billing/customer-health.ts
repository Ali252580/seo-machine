import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  projects,
  account,
  gscConnections as g,
  ga4Connections as ga,
  rankCheckRuns as rank,
  audits,
  billingPayments,
} from "@/db/schema";
import { z } from "zod";
const monitor = z.object({
  checkedAt: z.string().datetime(),
  status: z.enum(["ok", "incomplete", "access", "failed"]),
  snapshot: z
    .object({ end: z.string().date(), compared: z.number() })
    .nullable(),
  successAt: z.string().datetime().optional(),
});
function readMonitor(value: string | null) {
  try {
    return value ? monitor.safeParse(JSON.parse(value)).data : null;
  } catch {
    return null;
  }
}
const day = 86400000;
export function googleState(
  connected: boolean,
  valid: boolean,
  raw: string | null,
  now = Date.now(),
) {
  const m = readMonitor(raw);
  const checked = m?.checkedAt ?? null;
  const end = m?.snapshot?.end ?? null;
  const success = m?.status === "ok" ? checked : (m?.successAt ?? null);
  const stale = !!end && now - Date.parse(end) > 14 * day;
  const samples = m?.snapshot?.compared ?? null;
  const access = !connected
    ? "missing"
    : !valid || m?.status === "access"
      ? "reconnect"
      : "configured";
  const sampleState =
    samples === null ? "unknown" : samples > 0 ? "ok" : "incomplete";
  const status =
    access !== "configured"
      ? access
      : m?.status === "failed"
        ? "failed"
        : stale
          ? "stale"
          : m?.status === "incomplete"
            ? "incomplete"
            : m?.status === "ok" && end && samples === 0
              ? "incomplete"
              : m?.status === "ok" && end && m.snapshot?.compared
                ? "ok"
                : "unknown";
  return {
    access,
    samples,
    sampleState,
    checked,
    end,
    success,
    status,
    stale,
    report: !!m?.snapshot?.compared && !!end,
  };
}
export async function customerHealth(summaryOnly = false) {
  const [links, grants, ranks, checks] = await Promise.all([
    db
      .select({
        id: projects.id,
        projectName: projects.name,
        archived: projects.archivedAt,
        org: projects.organizationId,
        domain: projects.domain,
        connector: g.connectedByUserId,
        grant: g.gscAccountId,
        raw: g.monitorState,
        gaUser: ga.connectedByUserId,
        gaId: ga.ga4AccountId,
      })
      .from(projects)
      .leftJoin(
        g,
        and(
          eq(g.projectId, projects.id),
          eq(g.organizationId, projects.organizationId),
        ),
      )
      .leftJoin(
        ga,
        and(
          eq(ga.projectId, projects.id),
          eq(ga.organizationId, projects.organizationId),
        ),
      )
      .where(
        summaryOnly
          ? sql`${projects.archivedAt} is null and (${g.projectId} is not null or ${ga.projectId} is not null or ${projects.id} in (select ${audits.projectId} from ${audits} where ${audits.status}='completed') or ${projects.id} in (select ${rank.projectId} from ${rank} where ${rank.status}='completed'))`
          : undefined,
      ),
    db
      .select({
        uid: account.userId,
        key: account.accountId,
        provider: account.providerId,
        access: sql<number>`case when length(${account.accessToken})>0 then 1 else 0 end`,
        refresh: sql<number>`case when length(${account.refreshToken})>0 then 1 else 0 end`,
        expiry: account.accessTokenExpiresAt,
        refreshExpiry: account.refreshTokenExpiresAt,
      })
      .from(account)
      .where(
        inArray(account.providerId, [
          "google-search-console",
          "google-analytics",
        ]),
      ),
    db
      .select({
        id: rank.id,
        p: rank.projectId,
        at: rank.startedAt,
        status: rank.status,
        done: rank.completedAt,
        count: rank.keywordsChecked,
      })
      .from(rank),
    db
      .select({
        id: audits.id,
        p: audits.projectId,
        at: audits.startedAt,
        status: audits.status,
        done: audits.completedAt,
        count: audits.pagesCrawled,
        code: audits.errorCode,
      })
      .from(audits),
  ]);
  const now = Date.now();
  function valid(uid: string | null, key: string | null, provider: string) {
    if (!uid) return false;
    const options = grants.filter(
      (a) =>
        a.uid === uid && a.provider === provider && (!key || key === a.key),
    );
    return (
      options.length === 1 &&
      options.some(
        (a) =>
          !!(
            (Number(a.refresh) &&
              (!a.refreshExpiry || a.refreshExpiry.getTime() > now)) ||
            (Number(a.access) && (!a.expiry || a.expiry.getTime() > now))
          ),
      )
    );
  }
  const byRank = jobs(ranks),
    byAudit = jobs(checks),
    codes = new Map(checks.map((c) => [c.id, c.code]));
  return new Map(
    links.map((p) => {
      const gsc = googleState(
        !!p.connector,
        valid(p.connector, p.grant, "google-search-console"),
        p.raw,
        now,
      );
      const analytics = !p.gaUser
        ? "missing"
        : valid(p.gaUser, p.gaId, "google-analytics")
          ? "configured"
          : "reconnect";
      const audit = byAudit.get(p.id) ?? null,
        tracking = byRank.get(p.id) ?? null;
      const days = [
        tracking?.first,
        tracking?.last,
        audit?.first,
        audit?.last,
        gsc.report ? gsc.end : null,
      ]
        .filter((s): s is string => !!s)
        .map((s) => s.slice(0, 10));
      const domain = !!p.domain?.trim();
      const connected = !!p.connector || !!p.gaUser;
      return [
        p.id,
        {
          org: p.org,
          archived: !!p.archived,
          projectName: p.projectName,
          domain,
          connected,
          gsc,
          analytics,
          audit,
          tracking,
          code: audit ? (codes.get(audit.id) ?? null) : null,
          report: domain && days.length > 0,
          repeat: domain && new Set(days).size > 1,
          rankStale:
            !!tracking?.last && now - Date.parse(tracking.last) > 30 * day,
        },
      ];
    }),
  );
}
export type Health =
  Awaited<ReturnType<typeof customerHealth>> extends Map<string, infer H>
    ? H
    : never;
export async function paidOrganizations() {
  const rows = await db
    .select({ id: billingPayments.organizationId })
    .from(billingPayments)
    .where(
      and(
        eq(billingPayments.status, "credited"),
        inArray(billingPayments.provider, [
          "nextpay",
          "zarinpal",
          "usdt_trc20",
        ]),
      ),
    );
  return new Set(rows.map((r) => r.id));
}
function jobs(
  rows: {
    id: string;
    p: string;
    status: string;
    at: string;
    count: number;
    done: string | null;
  }[],
) {
  const result = new Map<
    string,
    {
      id: string;
      status: string;
      at: string;
      last: string | null;
      first: string | null;
    }
  >();
  for (const r of rows) {
    const row = result.get(r.p) ?? {
      id: r.id,
      status: r.status,
      at: r.at,
      last: null,
      first: null,
    };
    if (r.at > row.at)
      Object.assign(row, { at: r.at, status: r.status, id: r.id });
    if (r.status === "completed" && r.count > 0 && r.done) {
      if (!row.last || row.last < r.done) row.last = r.done;
      if (!row.first || row.first > r.done) row.first = r.done;
    }
    result.set(r.p, row);
  }
  return result;
}

export function projectStages(
  projectRows: {
    id: string;
    organizationId: string;
    archivedAt: string | null;
  }[],
  health: Map<string, Health>,
) {
  const stages = new Map<string, Set<string>>();
  const projectCountByOrganization = new Map<string, number>();
  for (const project of projectRows) {
    if (project.archivedAt) continue;
    const h = health.get(project.id);
    if (h) {
      const set = stages.get(project.organizationId) ?? new Set<string>();
      if (h.domain) set.add("domain");
      if (h.domain && h.connected) set.add("connected");
      if (h.report) set.add("report");
      if (h.repeat) set.add("repeat");
      stages.set(project.organizationId, set);
    }
    const count = projectCountByOrganization.get(project.organizationId) ?? 0;
    projectCountByOrganization.set(project.organizationId, count + 1);
  }

  return { stages, projectCountByOrganization };
}
