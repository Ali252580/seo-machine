import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { audits, visibilityRecords } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import {
  evidence,
  evidenceSchema,
  track,
  type Check,
} from "@/shared/visibility/identity";
import { current, within, append } from "./store";
import { publicUrl, type Scope } from "./scope";
import { urlKey } from "./urls";
import { report, snapshot } from "./audits";
import { observe } from "./observe";
import { brandNetwork } from "./brandNetwork";
import { policy } from "./sample";
import { readPage } from "./brandPage";

function addAudit(
  c: Scope,
  selected: Awaited<ReturnType<typeof report>>,
  targets: Set<string>,
  checks: Check[],
) {
  for (const url of selected.urls) {
    if (!publicUrl(url, c.host)) continue;
    const stored = selected.identities?.find((x) => x.url === url);
    const row = selected.runs[0]?.rows.find(
      (r) => r.url === url && r.rule === 8,
    );
    const mismatch = selected.conflicts.includes(url);
    if (!mismatch && !stored && (!row || row.state === "na")) continue;
    if (mismatch || stored?.idConflict || stored?.identity === "conflict")
      targets.add(url);
    const legacy =
      row?.state === "pass"
        ? "valid"
        : row?.evidence === "missing"
          ? "missing"
          : row?.evidence === "invalid"
            ? "invalid"
            : row?.evidence === "conflict"
              ? "conflict"
              : null;
    checks.push({
      url,
      at: selected.at,
      source: "audit",
      proof:
        stored ??
        (mismatch || legacy
          ? { url, identity: legacy ?? "valid", idConflict: mismatch }
          : null),
    });
  }
}
export async function identityHistory(c: Scope, id: string, profileId: string) {
  const profile = await current(c);
  if (!profile || profile.id !== profileId) throw new AppError("CONFLICT");
  const selected = await report(c, id);
  if (selected.profile !== profile.id) throw new AppError("CONFLICT");
  const logs = visibilityRecords;
  const [events, completed] = await Promise.all([
    db
      .select({ payload: logs.payload, at: logs.createdAt })
      .from(logs)
      .where(
        and(
          within(c),
          eq(logs.kind, "identity"),
          eq(logs.version, profile.version),
        ),
      )
      .orderBy(desc(logs.createdAt))
      .limit(500),
    db
      .select({ id: audits.id, url: audits.startUrl, at: audits.completedAt })
      .from(audits)
      .where(
        and(eq(audits.projectId, c.projectId), eq(audits.status, "completed")),
      )
      .orderBy(desc(audits.completedAt))
      .limit(30),
  ]);
  const latest = completed
    .filter((a) => a.at && publicUrl(a.url, c.host))
    .slice(0, 2);
  const checks: Check[] = [];
  const targets = new Set<string>();
  const home = "https://" + c.host + "/";
  targets.add(home);
  const about = publicUrl(profile.profile.about, c.host);
  if (about) targets.add(about);
  for (const ev of events) {
    const p = evidenceSchema.parse(JSON.parse(ev.payload));
    if (!publicUrl(p.url, c.host)) continue;
    targets.add(p.url);
    checks.push({ url: p.url, at: ev.at, source: "live", proof: p });
  }
  addAudit(c, selected, targets, checks);
  // Compare actual crawl times. Re-running the audit on the same sample is not a new observation.
  const crawls = await Promise.all(
    latest.map((a) => snapshot(c, a.id, profile)),
  );
  for (const s of crawls) {
    for (const url of s.urls) {
      const p = s.proofs[url];
      if (p?.idConflict || p?.identity === "conflict") targets.add(url);
    }
  }
  const unique = new Map([...targets].map((url) => [urlKey(url), url]));
  for (const s of crawls) {
    for (const [key, url] of unique) {
      const match = s.urls.find((u) => urlKey(u) === key);
      const page = match && s.pages.find((r) => r.url === match);
      const p = match && s.proofs[match];
      const ok =
        page &&
        page.fetchClass === "ok" &&
        page.statusCode !== null &&
        page.statusCode >= 200 &&
        page.statusCode < 300;
      if (
        !ok &&
        s.id === selected.snapshot &&
        checks.some((x) => x.url === url && x.source === "audit" && x.proof)
      )
        continue;
      checks.push({
        url,
        at: s.at,
        source: "crawl",
        proof: ok && p ? evidence(url, p) : null,
      });
    }
  }
  for (const [key, url] of unique) {
    if (!checks.some((x) => urlKey(x.url) === key))
      checks.push({ url, at: selected.at, source: "audit", proof: null });
  }
  return track(checks.filter((x) => unique.has(urlKey(x.url))));
}

export async function recheck(
  c: Scope,
  id: string,
  profileId: string,
  url: string,
) {
  if (
    !c.manage ||
    !publicUrl(url, c.host) ||
    new URL(url).protocol !== "https:"
  )
    throw new AppError("FORBIDDEN");
  const profile = await current(c);
  if (!profile || profile.id !== profileId) throw new AppError("CONFLICT");
  const rows = await identityHistory(c, id, profileId);
  const row = rows.find((r) => r.latest.url === url);
  if (!row) throw new AppError("NOT_FOUND");
  if (
    row.latest.source === "live" &&
    row.latest.proof?.schema &&
    Date.now() - Date.parse(row.latest.at) < 30000
  )
    return { cached: true };
  const { nodePageFetch } = await import("@/server/lib/audit/node-fetch");
  const net = brandNetwork(nodePageFetch, 12500);
  const origin = new URL(url).origin;
  const rules = await net.fetchPage(origin + "/robots.txt");
  const allowed = policy({
    origin,
    body: rules.ok ? await rules.text() : null,
    status: rules.status,
  });
  if (!allowed(url, "OpenSEO-Audit").allowed) throw new AppError("FORBIDDEN");
  const res = await net.fetchPage(url);
  if (
    res.status !== 200 ||
    !/(?:text\/html|application\/xhtml\+xml)/i.test(
      res.headers.get("content-type") ?? "",
    ) ||
    /\b(?:noindex|none|nosnippet|max-snippet:\s*0)\b/i.test(
      res.headers.get("x-robots-tag") ?? "",
    )
  )
    throw new AppError("NOT_FOUND");
  const html = await res.text();
  if (!readPage(url, html)) throw new AppError("NOT_FOUND");
  const result = evidence(url, observe(html, url, profile.profile, profile.id));
  if ((await current(c))?.id !== profileId) throw new AppError("CONFLICT");
  await append(
    c,
    "identity",
    "identity:" + crypto.randomUUID(),
    result,
    profile.version,
  );
  return { cached: false };
}
