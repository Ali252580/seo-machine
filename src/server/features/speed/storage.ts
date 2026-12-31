import { controlSchema, quotaSchema, sampleSchema } from "./validation";
import { decisionEntry } from "../sam/decisionStore";
import { sort } from "remeda";
import { and, eq, like, desc, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  projectContextSections as records,
  projects,
  gscConnections,
  adminLocks,
} from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { digest } from "../sam/auditValidity";
import {
  defaults,
  type Alert,
  type Page,
  type Round,
  type Schedule,
  type Shot,
  type Field,
} from "@/shared/speed/model";
import { publicPage } from "./evidence";
const root = "system:speed:v1";
export type Scope = {
  id: string;
  domain: string;
  connection: string;
  stamp: string;
};
export type Job = Pick<
  Shot,
  "id" | "page" | "device" | "kind" | "week" | "at" | "phase"
> & {
  actor: string;
  explicit: boolean;
  due: number;
  lease?: string;
  expires?: number;
  tries: number;
  request?: string;
  revision: number;
};
export type Control = {
  scope: string;
  probes?: {
    page: string;
    at: string;
    ms: number;
    download: number;
    bytes: number;
    redirects: number;
  }[];
  probeAfter?: number;
  settings: Schedule;
  owner: string;
  next: string | null;
  rounds: Round[];
  jobs: Job[];
  alerts: Alert[];
  preview: Page[];
  previewAt?: string;
  note: string;
  confirmed: string[];
  latest: Record<string, string>;
  recent: Record<string, string[]>;
  lastLab: Record<string, string>;
  lastField: Record<string, string>;
  fieldCache: Record<string, { at: string; field?: Field; missing?: boolean }>;
  requests: Record<string, string>;
  version: number;
};
const blank = (scope: string): Control => ({
  scope,
  settings: { ...defaults },
  owner: "",
  next: null,
  rounds: [],
  jobs: [],
  alerts: [],
  preview: [],
  note: "",
  confirmed: [],
  latest: {},
  recent: {},
  lastLab: {},
  lastField: {},
  fieldCache: {},
  requests: {},
  version: 0,
});
export async function scopeFor(id: string): Promise<Scope> {
  const [row] = await db
    .select({
      domain: projects.domain,
      archive: projects.archivedAt,
      connection: gscConnections.id,
      site: gscConnections.siteUrl,
      grant: gscConnections.gscAccountId,
      by: gscConnections.connectedByUserId,
    })
    .from(projects)
    .leftJoin(gscConnections, eq(projects.id, gscConnections.projectId))
    .where(eq(projects.id, id));
  if (!row || row.archive) throw new AppError("FORBIDDEN");
  const domain = row.domain ?? "";
  return {
    id,
    domain,
    connection: row.connection ?? "",
    stamp: digest([id, domain, row.connection, row.site, row.grant, row.by]),
  };
}
const where = (project: string, key: string) =>
  and(eq(records.projectId, project), eq(records.key, key));
export async function raw(id: string, key: string) {
  const [row] = await db
    .select({ content: records.content })
    .from(records)
    .where(where(id, key));
  return row?.content;
}
function decode(s: Scope, v?: string): Control {
  const state = v ? controlSchema.parse(JSON.parse(v)) : undefined;
  return state?.scope === s.stamp ? state : blank(s.stamp);
}
export const load = async (s: Scope) => decode(s, await raw(s.id, root));
const payload = (projectId: string, key: string, value: unknown) => ({
  projectId,
  key,
  content: JSON.stringify(value),
  updatedBy: "sam" as const,
  updatedAt: new Date().toISOString(),
});
export async function update<T>(s: Scope, fn: (v: Control) => T) {
  for (let i = 0; i < 12; i++) {
    const old = await raw(s.id, root);
    const state = decode(s, old);
    if ((await scopeFor(s.id)).stamp !== s.stamp)
      throw new AppError("CONFLICT");
    const result = fn(state);
    state.version++;
    const data = payload(s.id, root, state);
    const rows = old
      ? await db
          .update(records)
          .set(data)
          .where(and(where(s.id, root), eq(records.content, old)))
          .returning({ key: records.key })
      : await db
          .insert(records)
          .values(data)
          .onConflictDoNothing()
          .returning({ key: records.key });
    if (rows.length) return result;
  }
  throw new AppError("CONFLICT");
}
const prefix = (s: Scope) => root + ":" + s.stamp + ":";
export async function saveShot(s: Scope, shot: Shot) {
  const data = payload(s.id, prefix(s) + shot.id, shot);
  await db
    .insert(records)
    .values(data)
    .onConflictDoUpdate({
      target: [records.projectId, records.key],
      set: { content: data.content, updatedAt: data.updatedAt },
    });
}
export async function shots(s: Scope, ids: string[]) {
  const values = [...new Set(ids.filter(Boolean))];
  const result: Shot[] = [];
  for (let i = 0; i < values.length; i += 70) {
    const rows = await db
      .select({ content: records.content })
      .from(records)
      .where(
        and(
          eq(records.projectId, s.id),
          inArray(
            records.key,
            values.slice(i, i + 70).map((id) => prefix(s) + id),
          ),
        ),
      );
    for (const row of rows) {
      let shot: Shot;
      try {
        shot = sampleSchema.parse(JSON.parse(row.content));
      } catch {
        continue;
      }
      if (publicPage(shot.page.url, s.domain) === shot.page.url)
        result.push(shot);
    }
  }
  return sort(result, (a, b) => b.at.localeCompare(a.at));
}
export async function listControls() {
  return db
    .select({ id: records.projectId, content: records.content })
    .from(records)
    .where(eq(records.key, root));
}
export async function speedDecisions(s: Scope) {
  const rows = await db
    .select({ content: records.content })
    .from(records)
    .where(
      and(
        eq(records.projectId, s.id),
        like(records.key, "system:automation-decision:%"),
      ),
    )
    .orderBy(desc(records.updatedAt));
  return rows.flatMap((r) => {
    try {
      const d = decisionEntry.parse(JSON.parse(r.content));
      return d.speed?.scope === s.stamp ? [{ ...d, speed: d.speed }] : [];
    } catch {
      return [];
    }
  });
}
export type Bucket = {
  day: string;
  minute: number;
  psi: number;
  crux: number;
  gsc: number;
  projects: Record<string, number>;
  until: Record<string, number>;
};
function bucket(v: string | undefined, t: number): Bucket {
  const day = new Date(t).toISOString().slice(0, 10),
    minute = Math.floor(t / 60000);
  const prev = v ? quotaSchema.parse(JSON.parse(v)) : undefined;
  return {
    day,
    minute,
    psi: prev?.day === day ? prev.psi : 0,
    projects: prev?.day === day ? prev.projects : {},
    crux: prev?.minute === minute ? prev.crux : 0,
    gsc: prev?.minute === minute ? prev.gsc : 0,
    until: prev?.until ?? {},
  };
}
const quotaKey = "system:speed:quota";
async function readBucket() {
  const [row] = await db
    .select({ stamp: adminLocks.stamp })
    .from(adminLocks)
    .where(eq(adminLocks.target, quotaKey));
  return row?.stamp;
}
export async function usage(id: string) {
  return bucket(await readBucket(), Date.now()).projects[digest(id)] ?? 0;
}
export type Caps = { project: number; psi: number; crux: number; gsc: number };
type Provider = "psi" | "crux" | "gsc";
function take(b: Bucket, p: Provider, id: string, caps: Caps, t: number) {
  if (b.until[p] > t) return b.until[p];
  const n = b.projects[id] ?? 0;
  if (b[p] >= caps[p] || (p === "psi" && n >= caps.project))
    return p === "psi" ? Date.parse(b.day) + 86400000 : (b.minute + 1) * 60000;
  b[p]++;
  if (p === "psi") b.projects[id] = n + 1;
  return 0;
}
export async function quota(
  id: string,
  p: Provider,
  caps: Caps,
  until?: number,
) {
  for (let i = 0; i < 16; i++) {
    const old = await readBucket(),
      now = Date.now(),
      b = bucket(old, now);
    if (until) b.until[p] = Math.max(b.until[p] ?? 0, until);
    else {
      const retry = take(b, p, digest(id), caps, now);
      if (retry) return retry;
    }
    const stamp = JSON.stringify(b);
    const rows = old
      ? await db
          .update(adminLocks)
          .set({ stamp })
          .where(
            and(eq(adminLocks.target, quotaKey), eq(adminLocks.stamp, old)),
          )
          .returning({ target: adminLocks.target })
      : await db
          .insert(adminLocks)
          .values({ target: quotaKey, stamp })
          .onConflictDoNothing()
          .returning({ target: adminLocks.target });
    if (rows.length) return 0;
  }
  return Date.now() + 60000;
}
