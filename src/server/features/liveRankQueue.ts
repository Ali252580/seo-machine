import {
  and,
  eq,
  like,
  asc,
  isNull,
  exists,
  gt,
  or,
  notLike,
} from "drizzle-orm";
import { bound, currentGrant } from "./workerGrant";
import { AppError } from "@/server/lib/errors";
import { liveAllowed } from "./liveRankAccess";
import { db } from "@/db";
import { projectContextSections as table, projects, member } from "@/db/schema";
import { z } from "zod";
import { belongsTo, measure, webUrl, type Run } from "@/shared/liveRank";

import { parseStoredRun } from "./storedRankRun";
export { parseStoredRun };
const tag = "system:live-rank:worker:";
export function prefix(user: string) {
  return (
    "system:live-rank:" +
    Array.from(new TextEncoder().encode(user), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("") +
    ":"
  );
}
const rowFor = (projectId: string, key: string) =>
  and(eq(table.projectId, projectId), eq(table.key, key));
const ownerKey = (user: string) => tag + prefix(user);
export async function connect(
  projectId: string,
  user: string,
  digest: string | null,
) {
  const key = ownerKey(user);
  if (!digest) {
    await db.delete(table).where(rowFor(projectId, key));
    return;
  }
  const grant = await currentGrant(projectId, user);
  if (!grant) throw new AppError("FORBIDDEN");
  const title = JSON.stringify({
    ...grant,
    expires: Date.now() + 90 * 86400000,
  });
  const values = {
    title,
    content: digest,
    updatedAt: new Date(0).toISOString(),
  };
  await db
    .insert(table)
    .values({ projectId, key, updatedBy: "user", ...values })
    .onConflictDoUpdate({ target: [table.projectId, table.key], set: values });
}
export async function connection(projectId: string, user: string) {
  const [row] = await db
    .select({ updated: table.updatedAt, title: table.title })
    .from(table)
    .where(rowFor(projectId, ownerKey(user)))
    .limit(1);
  if (!row || !(await bound(projectId, user, row.title)))
    return { paired: false, lastSeen: null, online: false };
  return {
    paired: true,
    lastSeen: row && Date.parse(row.updated) > 0 ? row.updated : null,
    online: !!row && Date.now() - Date.parse(row.updated) < 110000,
  };
}
const result = z.object({ id: z.string().uuid(), lease: z.string().uuid() });
const workerMessage = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("poll") }),
  result.extend({
    kind: z.literal("failed"),
    code: z.enum([
      "GOOGLE_CHALLENGE",
      "GOOGLE_RATE_LIMIT",
      "TIMEOUT",
      "UNREADABLE",
      "BROWSER_ERROR",
    ]),
  }),
  result.extend({
    kind: z.literal("complete"),
    links: z
      .array(
        z
          .string()
          .max(2048)
          .refine((v) => !!webUrl(v)),
      )
      .min(1)
      .max(100),
    observedAt: z.string().datetime(),
    device: z.enum(["desktop", "mobile"]).optional(),
    city: z.string().optional(),
    country: z.string().optional(),
  }),
]);
type Input = z.infer<typeof workerMessage>;
export async function digestKey(secret: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(secret),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
async function authenticate(projectId: string, secret: string) {
  const digest = await digestKey(secret);
  const found = await db
    .select({ key: table.key, title: table.title })
    .from(table)
    .where(
      and(
        eq(table.projectId, projectId),
        like(table.key, tag + "%"),
        eq(table.content, digest),
      ),
    )
    .limit(2);
  if (found.length !== 1) return;
  const key = found[0].key;
  const hex = key.slice(tag.length + "system:live-rank:".length, -1);
  if (!/^(?:[0-9a-f]{2})+$/.test(hex)) return;
  const id = new TextDecoder().decode(
    Uint8Array.from(hex.match(/../g) ?? [], (v) => Number.parseInt(v, 16)),
  );
  if (ownerKey(id) !== key || !(await liveAllowed(id))) return;
  const title = found[0].title;
  const project = await bound(projectId, id, title);
  if (!project || !title) {
    await db
      .delete(table)
      .where(
        and(
          rowFor(projectId, key),
          eq(table.content, digest),
          title === null ? isNull(table.title) : eq(table.title, title),
        ),
      );
    return;
  }
  const changed = await db
    .update(table)
    .set({ updatedAt: new Date().toISOString() })
    .where(
      and(
        rowFor(projectId, key),
        eq(table.content, digest),
        eq(table.title, title),
      ),
    )
    .returning({ key: table.key });
  if (changed.length)
    return {
      projectId,
      domain: project.domain,
      grant: project,
      user: id,
      digest,
      title,
      namespace: key.slice(tag.length),
    };
}
type Auth = NonNullable<Awaited<ReturnType<typeof authenticate>>>;
async function storeRun(a: Auth, old: string, run: Run) {
  const key = a.namespace + run.id;
  if (
    !(await liveAllowed(a.user)) ||
    !(await bound(a.projectId, a.user, a.title))
  )
    return false;
  const owner = db
    .select({ id: member.id })
    .from(member)
    .innerJoin(projects, eq(projects.organizationId, member.organizationId))
    .where(
      and(
        eq(projects.id, a.projectId),
        eq(projects.domain, a.domain),
        isNull(projects.archivedAt),
        eq(member.organizationId, a.grant.org),
        eq(member.id, a.grant.memberId),
        eq(member.userId, a.user),
        eq(member.role, a.grant.role),
      ),
    );
  const paired = db
    .select({ key: table.key })
    .from(table)
    .where(
      and(
        rowFor(a.projectId, ownerKey(a.user)),
        eq(table.content, a.digest),
        eq(table.title, a.title),
      ),
    );

  const changed = await db
    .update(table)
    .set({ content: JSON.stringify(run), updatedAt: new Date().toISOString() })
    .where(
      and(
        rowFor(a.projectId, key),
        eq(table.content, old),
        exists(owner),
        exists(paired),
      ),
    )
    .returning({ key: table.key });
  return changed.length === 1;
}
async function claim(a: Auth) {
  const rows = await db
    .select({ content: table.content })
    .from(table)
    .where(
      and(
        eq(table.projectId, a.projectId),
        like(table.key, a.namespace + "%"),
        or(
          notLike(table.content, '%"finished":%'),
          and(
            or(
              like(table.content, '%"error":"GOOGLE_CHALLENGE"%'),
              and(
                gt(
                  table.updatedAt,
                  new Date(Date.now() - 900000).toISOString(),
                ),
                like(table.content, '%"error":"GOOGLE_RATE_LIMIT"%'),
              ),
            ),
          ),
        ),
      ),
    )
    .orderBy(asc(table.updatedAt))
    .limit(200);
  const list = rows
    .map(({ content }) => ({ content, run: parseStoredRun(content) }))
    .filter(({ run }) => belongsTo(a.domain, run.target));
  const now = Date.now();
  for (const { run } of list) {
    if (run.retryAt && run.retryAt > now)
      return { pause: Math.ceil((run.retryAt - now) / 1000) };
    if (run.error === "GOOGLE_CHALLENGE") return { pause: 86400 };
    if (run.lease && run.started && Date.parse(run.started) + 90000 > now)
      return { pause: 10 };
  }
  const next = list.find(({ run }) => !run.finished && !run.snapshot);
  if (!next) return { pause: 30 };
  const { run, content } = next;
  if (run.lease || now - Date.parse(run.created) > 86400000) {
    await storeRun(a, content, {
      ...run,
      lease: undefined,
      finished: new Date().toISOString(),
      error: "TIMEOUT",
    });
    return { pause: 3 };
  }
  const lease = crypto.randomUUID();
  const claimed = await storeRun(a, content, {
    ...run,
    retryAt: undefined,
    lease,
    started: new Date().toISOString(),
  });
  if (!claimed) return { pause: 10 };
  const { query, device, depth, locale } = run.target;
  return {
    job: {
      id: run.id,
      lease,
      query,
      device,
      depth,
      language: locale.split("-")[0],
    },
  };
}
async function finish(a: Auth, m: Exclude<Input, { kind: "poll" }>) {
  const [row] = await db
    .select({ content: table.content })
    .from(table)
    .where(rowFor(a.projectId, a.namespace + m.id))
    .limit(1);
  if (!row) return;
  const r = parseStoredRun(row.content);
  if (
    !belongsTo(a.domain, r.target) ||
    !r.started ||
    !r.lease ||
    r.lease !== m.lease ||
    r.finished ||
    Date.now() - Date.parse(r.started) > 90000
  )
    return;
  const next: Run = {
    ...r,
    lease: undefined,
    finished: new Date().toISOString(),
  };
  if (m.kind === "failed") {
    if (m.code === "GOOGLE_RATE_LIMIT") {
      next.retryAt = Date.now() + 900000;
      next.error = m.code;
    } else next.error = m.code;
  } else {
    const { target: t } = r;
    if (
      (m.device !== undefined && m.device !== t.device) ||
      (m.city !== undefined && m.city !== t.city) ||
      (m.country !== undefined && m.country !== t.country) ||
      m.links.length > t.depth ||
      new Set(m.links).size !== m.links.length ||
      Date.parse(m.observedAt) < Date.parse(r.started) - 60000 ||
      Date.parse(m.observedAt) > Date.now() + 60000
    )
      return;
    const measured = measure(t, {
      device: t.device,
      city: t.city,
      country: t.country,
      observedAt: m.observedAt,
      confirmed: true,
      count: m.links.length,
      evidence: {
        kind: "list",
        items: m.links.map((url, i) => ({
          url,
          position: i + 1,
          type: "organic",
        })),
      },
    });
    next.snapshot = {
      ...measured,
      source: "IRAN_VPS",
      locationVerification: "BROWSER_TARGET",
      version: 2,
    };
  }
  if (await storeRun(a, row.content, next)) return { ok: true };
}
export async function handleWorker(request: Request) {
  const auth = request.headers
    .get("Authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/);
  const id = request.headers.get("X-Project-Id");
  if (!auth || !id || id.length > 100)
    return new Response(null, { status: 401 });
  const a = await authenticate(id, auth[1]);
  if (!a) {
    console.warn("[live-rank] worker_access_denied");
    return new Response(null, { status: 403 });
  }
  const size = Number(request.headers.get("content-length"));
  if (!size || size > 250000) return new Response(null, { status: 413 });
  const msg = workerMessage.safeParse(await request.json().catch(() => null));
  if (!msg.success) return new Response(null, { status: 400 });
  const data =
    msg.data.kind === "poll" ? await claim(a) : await finish(a, msg.data);
  return data
    ? Response.json(data, { headers: { "Cache-Control": "no-store" } })
    : new Response(null, { status: 409 });
}
