import { projectDrafts } from "./projectDrafts";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { audits, auditPages, visibilityRecords as logs } from "@/db/schema";
import { sha256Hex } from "@/server/lib/audit/ids";
import { AppError } from "@/server/lib/errors";
import { agents, catalog } from "@/shared/visibility/catalog";
import { evidenceSchema, evidence } from "@/shared/visibility/identity";
import { proof } from "@/shared/visibility/proof";
import { publicUrl, urlKey } from "./urls";
import { append, current, within } from "./store";
import type { Scope } from "./scope";
import { sample, policy, previewHome } from "./sample";
import { evaluate, type Snapshot } from "./rules";

const crawl = z.object({
  robots: z.string().max(512000).nullable(),
  robotsStatus: z.number().optional(),
  edges: z.record(z.string(), z.array(z.string())).optional(),
  seenSitemaps: z.array(z.string()).optional(),
  visibility: z.record(z.string(), proof).optional(),
});
export async function snapshot(
  c: Scope,
  id: string,
  profile: NonNullable<Awaited<ReturnType<typeof current>>>,
) {
  const [a] = await db
    .select()
    .from(audits)
    .where(
      and(
        eq(audits.id, id),
        eq(audits.projectId, c.projectId),
        eq(audits.status, "completed"),
      ),
    );
  if (!a?.completedAt || !publicUrl(a.startUrl, c.host))
    throw new AppError("NOT_FOUND");
  const origin = new URL(a.startUrl).origin;
  const config = z
    .object({ crawl: crawl.optional() })
    .safeParse(JSON.parse(a.config));
  const state = config.data?.crawl;
  const rules = {
    origin,
    body: state?.robots ?? null,
    status: state?.robotsStatus ?? (state?.robots ? 200 : null),
  };
  const t = auditPages;
  const fetched = await db
    .select({
      url: t.url,
      statusCode: t.statusCode,
      fetchClass: t.fetchClass,
      wordCount: t.wordCount,
      robotsMeta: t.robotsMeta,
      xRobotsTag: t.xRobotsTag,
      canonicalUrl: t.canonicalUrl,
      headerCanonicalUrl: t.headerCanonicalUrl,
      inSitemap: t.inSitemap,
      crawlDepth: t.crawlDepth,
      title: t.title,
      h1Count: t.h1Count,
      hasStructuredData: t.hasStructuredData,
    })
    .from(t)
    .where(eq(t.auditId, id))
    .orderBy(t.url)
    .limit(2000);
  const urls = sample(
    origin,
    profile.profile,
    fetched.map((p) => p.url),
  );
  const selected = new Map(urls.map((url) => [urlKey(url), url]));
  const inbound = new Set<string>();
  for (const [from, targets] of Object.entries(state?.edges ?? {})) {
    if (!publicUrl(from, c.host)) continue;
    for (const target of targets)
      if (urlKey(target) !== urlKey(from)) inbound.add(urlKey(target));
  }
  const pages = fetched.map((p) => ({
    ...p,
    url: selected.get(urlKey(p.url)) ?? p.url,
    linked: inbound.has(urlKey(p.url)),
  }));
  const proofs = Object.fromEntries(
    Object.entries(state?.visibility ?? {}).flatMap(([url, v]) => {
      const key =
        selected.get(urlKey(url)) ?? (publicUrl(url, c.host) ? url : null);
      return key && v.version === profile.id ? [[key, v] as const] : [];
    }),
  );
  const sitemaps = (state?.seenSitemaps ?? []).filter(
    (url) => publicUrl(url, c.host) && new URL(url).origin === origin,
  );
  return {
    id,
    at: a.completedAt,
    rules,
    urls,
    pages,
    proofs,
    sitemaps,
  } satisfies Snapshot;
}
const finding = z.object({
  url: z.string(),
  rule: z.number(),
  state: z.enum(["pass", "fail", "unknown", "na"]),
  severity: z.enum(["critical", "warning", "info"]),
  evidence: z.string(),
});
const stored = z.object({
  snapshot: z.string(),
  at: z.string(),
  profile: z.string(),
  hash: z.string(),
  urls: z.array(z.string()),
  sitemaps: z.array(z.string()),
  suggestion: z
    .object({ agent: z.string(), line: z.number() })
    .nullable()
    .optional(),
  version: z.enum(["v1", "v2"]),
  externalRequests: z.literal(0),
  runs: z.array(
    z.object({
      agent: z.string(),
      rows: z.array(finding),
      score: z.number().nullable(),
      coverage: z.number().nullable(),
      critical: z.boolean(),
      pass: z.number(),
      fail: z.number(),
      unknown: z.number(),
    }),
  ),
  access: z.record(
    z.string(),
    z.object({ allowed: z.number(), blocked: z.number(), unknown: z.number() }),
  ),
  snippet: z.number(),
  conflicts: z.array(z.string()),
  identities: z.array(evidenceSchema).optional(),
  confirmed: z.array(z.string()),
});
export type Report = z.infer<typeof stored>;
export async function history(c: Scope) {
  return db
    .select({ id: logs.id, at: logs.createdAt, version: logs.version })
    .from(logs)
    .where(and(within(c), eq(logs.kind, "audit")))
    .orderBy(desc(logs.createdAt))
    .limit(50);
}
async function read(c: Scope, id: string, byKey = false) {
  const [row] = await db
    .select({ id: logs.id, payload: logs.payload })
    .from(logs)
    .where(
      and(
        within(c),
        eq(logs.kind, "audit"),
        eq(byKey ? logs.key : logs.id, id),
      ),
    );
  if (row) return { id: row.id, report: stored.parse(JSON.parse(row.payload)) };
  return null;
}
export async function report(c: Scope, id: string) {
  const row = await read(c, id);
  if (!row) throw new AppError("NOT_FOUND");
  return row.report;
}
export async function preview(c: Scope) {
  const profile = await current(c);
  const previous = await history(c);
  if (!profile) return { previous, latest: null, drafts: null };
  const items = await db
    .select({ id: audits.id, start: audits.startUrl, status: audits.status })
    .from(audits)
    .where(eq(audits.projectId, c.projectId))
    .orderBy(desc(audits.startedAt))
    .limit(30);
  const same = items.filter((a) => publicUrl(a.start, c.host));
  const latest = same.find((a) => a.status === "completed");
  if (!latest)
    return {
      previous,
      latest: null,
      status: same[0]?.status,
      drafts: await projectDrafts(c, profile),
    };
  const s = await snapshot(c, latest.id, profile);
  return {
    previous,
    latest: { id: s.id, at: s.at, urls: s.urls },
    drafts: await projectDrafts(c, profile, s),
    status: same[0]?.status,
  };
}
function summarize(
  s: Snapshot,
  profile: NonNullable<Awaited<ReturnType<typeof current>>>,
) {
  const check = policy(s.rules);
  const access: Report["access"] = {};
  for (const agent of [...catalog.map((x) => x.agent), "OpenSEO-Audit"]) {
    const counts = { allowed: 0, blocked: 0, unknown: 0 };
    for (const url of s.urls) {
      const value = check(url, agent).allowed;
      counts[value === null ? "unknown" : value ? "allowed" : "blocked"]++;
    }
    access[agent] = counts;
  }
  const runs = agents.map((agent) => evaluate(s, profile.profile, agent));
  const candidate = runs.find(
    (result) =>
      result.critical &&
      [2, 3].every((rule) =>
        result.rows.some(
          (row) =>
            row.rule === rule &&
            row.url === s.rules.origin + "/" &&
            row.state === "pass",
        ),
      ),
  );
  return {
    access,
    runs,
    suggestion: candidate
      ? previewHome(s.rules, candidate.agent, s.urls)
      : null,
    snippet: s.urls.filter(
      (url) =>
        s.proofs[url]?.snippetBlocked ||
        /nosnippet|max-snippet:\s*0/i.test(
          s.pages.find((p) => p.url === url)?.xRobotsTag ?? "",
        ),
    ).length,
    identities: s.urls.flatMap((url) => {
      const p = s.proofs[url];
      const page = s.pages.find((row) => row.url === url);
      return p &&
        page?.fetchClass === "ok" &&
        page.statusCode !== null &&
        page.statusCode >= 200 &&
        page.statusCode < 300
        ? [evidence(url, p)]
        : [];
    }),
    conflicts: s.urls.filter((url) => s.proofs[url]?.idConflict),
    confirmed: s.urls.filter((url) => s.proofs[url]?.confirmedAnswer),
  };
}
export async function run(
  c: Scope,
  id: string,
  profileId: string,
  key: string,
) {
  if (!c.manage) throw new AppError("FORBIDDEN");
  const request = "audit:" + key;
  const replay = async () => {
    const existing = await read(c, request, true);
    if (
      existing &&
      (existing.report.snapshot !== id || existing.report.profile !== profileId)
    )
      throw new AppError("CONFLICT");
    return existing;
  };
  const previous = await replay();
  if (previous) return previous;
  const profile = await current(c);
  if (!profile || profile.id !== profileId) throw new AppError("CONFLICT");
  const s = await snapshot(c, id, profile);
  const result: Report = {
    snapshot: id,
    at: s.at,
    profile: profile.id,
    urls: s.urls,
    hash: await sha256Hex(JSON.stringify(s.urls)),
    sitemaps: s.sitemaps,
    version: "v2",
    externalRequests: 0,
    ...summarize(s, profile),
  };
  try {
    const record = await append(c, "audit", request, result, profile.version);
    return { id: record.id, report: result };
  } catch (e) {
    const row = await replay();
    if (row) return row;
    throw e;
  }
}
