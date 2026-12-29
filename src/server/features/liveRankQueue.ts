import { and, eq, like, asc, isNull } from "drizzle-orm";
import { liveAllowed } from "./liveRankAccess";
import { db } from "@/db";
import { projectContextSections as table, projects } from "@/db/schema";
import { z } from "zod";
import {
  belongsTo,
  targetSchema,
  measure,
  webUrl,
  type Run,
} from "@/shared/liveRank";

const snapshotSchema = z.object({
  state: z.enum(["FOUND", "NOT_IN_OBSERVED_RANGE", "PARTIAL"]),
  rank: z.number().nullable(),
  url: z.string().nullable(),
  hits: z.array(z.object({ position: z.number(), url: z.string() })),
  complete: z.boolean(),
  count: z.number(),
  observedAt: z.string(),
  city: z.string(),
  device: z.enum(["mobile", "desktop"]),
  country: z.string(),
  evidence: z.enum(["list", "found", "missing"]),
  source: z.enum(["IRAN_VPS", "USER_CONFIRMED"]),
  version: z.number(),
  locationVerification: z.enum(["BROWSER_TARGET", "SELF_REPORTED"]),
});
const storedRun = z.object({
  id: z.string(),
  target: targetSchema,
  created: z.string(),
  finished: z.string().optional(),
  started: z.string().optional(),
  lease: z.string().optional(),
  retryAt: z.number().optional(),
  retried: z.boolean().optional(),
  error: z
    .enum([
      "GOOGLE_RATE_LIMIT",
      "GOOGLE_CHALLENGE",
      "TIMEOUT",
      "UNREADABLE",
      "BROWSER_ERROR",
    ])
    .optional(),
  snapshot: snapshotSchema.optional(),
});
export function parseStoredRun(content: string): Run {
  return storedRun.parse(JSON.parse(content));
}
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
  const values = { content: digest, updatedAt: new Date(0).toISOString() };
  await db
    .insert(table)
    .values({ projectId, key, updatedBy: "user", ...values })
    .onConflictDoUpdate({ target: [table.projectId, table.key], set: values });
}
export async function connection(projectId: string, user: string) {
  const [row] = await db
    .select({ updated: table.updatedAt })
    .from(table)
    .where(rowFor(projectId, ownerKey(user)))
    .limit(1);
  return {
    paired: Boolean(row),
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
    .select({ key: table.key })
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
  const [project] = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(and(eq(projects.id, projectId), isNull(projects.archivedAt)))
    .limit(1);
  if (!project?.domain) return;
  const changed = await db
    .update(table)
    .set({ updatedAt: new Date().toISOString() })
    .where(and(rowFor(projectId, key), eq(table.content, digest)))
    .returning({ key: table.key });
  if (changed.length)
    return {
      projectId,
      domain: project.domain,
      namespace: key.slice(tag.length),
    };
}
type Auth = NonNullable<Awaited<ReturnType<typeof authenticate>>>;
async function storeRun(a: Auth, old: string, run: Run) {
  const key = a.namespace + run.id;
  const changed = await db
    .update(table)
    .set({ content: JSON.stringify(run), updatedAt: new Date().toISOString() })
    .where(and(rowFor(a.projectId, key), eq(table.content, old)))
    .returning({ key: table.key });
  return changed.length === 1;
}
async function claim(a: Auth) {
  const rows = await db
    .select({ content: table.content })
    .from(table)
    .where(
      and(eq(table.projectId, a.projectId), like(table.key, a.namespace + "%")),
    )
    .orderBy(asc(table.updatedAt));
  const list = rows
    .map(({ content }) => ({ content, run: parseStoredRun(content) }))
    .filter(({ run }) => belongsTo(a.domain, run.target));
  const now = Date.now();
  for (const { run } of list) {
    if (run.retryAt && run.retryAt > now)
      return { pause: Math.ceil((run.retryAt - now) / 1000) };
    if (
      run.error === "GOOGLE_CHALLENGE" &&
      run.finished &&
      Date.parse(run.finished) + 900000 > now
    )
      return {
        pause: Math.ceil((Date.parse(run.finished) + 900000 - now) / 1000),
      };
    if (run.lease && run.started && Date.parse(run.started) + 90000 > now)
      return { pause: 10 };
  }
  const next = list.find(({ run }) => !run.finished && !run.snapshot);
  if (!next) return { pause: 30 };
  const { run, content } = next;
  if (run.lease) {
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
      if (!r.retried) {
        next.retried = true;
        next.started = undefined;
        next.finished = undefined;
      } else next.error = m.code;
    } else next.error = m.code;
  } else {
    const { target: t } = r;
    if (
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
  if (!a) return new Response(null, { status: 403 });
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
