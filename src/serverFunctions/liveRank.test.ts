import {
  changeAccess,
  readRestrictions,
} from "@/server/features/accountAccess";
import { z } from "zod";
import { expect, it, vi } from "vitest";
import {
  setLiveAccess,
  getLiveAccess,
  liveHistory,
  changeLiveRun,
} from "./liveRank";
import type { Target } from "@/shared/liveRank";
const c = vi.hoisted(() => ({
  userId: "u",
  userEmail: "user@test.local",
  emailVerified: true,
  projectId: "a",
  role: "owner",
  project: { domain: "example.ir", locationCode: 2364, languageCode: "fa" },
}));
vi.mock("./middleware", () => ({
  requireProjectContext: [],
  requireAuthenticatedContext: [],
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async () => "admin@test.local",
}));
vi.mock("@/server/auth/org-gate", () => ({
  requireOrgPermission: () => {
    if (c.role !== "owner") throw Error("denied");
  },
}));
vi.mock("@/lib/org-permissions", () => ({ hasOrgPermission: () => true }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      handler: (fn: (v: unknown) => unknown) => () => fn({ context: c }),
      validator: (schema: { parse: (v: unknown) => unknown }) => ({
        handler:
          (fn: (v: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            fn({ context: c, data: schema.parse(data) }),
      }),
    }),
  }),
}));
vi.mock("@/db/schema", async () => ({
  ...(await import("@/db/project-context.schema")),
  ...(await import("@/db/app.schema")),
  ...(await import("@/db/better-auth-schema")),
}));
vi.mock("@/db", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  const conn = new DatabaseSync(":memory:");
  conn.exec(
    "create table user (id text primary key,email text,email_verified integer);insert into user values ('u','user@test.local',1),('other','other@test.local',1),('admin','admin@test.local',1)",
  );
  conn.exec(
    (await import("node:fs")).readFileSync(
      "drizzle/0055_live_rank_access.sql",
      "utf8",
    ),
  );
  conn.exec(
    (await import("node:fs")).readFileSync(
      "drizzle/0056_account_restrictions.sql",
      "utf8",
    ),
  );
  conn.exec(
    "create table project_context_sections (project_id text,key text,title text, content text,updated_at text,updated_by text,primary key(project_id,key))",
  );
  conn.exec(
    "create table projects (id text,domain text,archived_at text);insert into projects values ('a','example.ir',NULL)",
  );
  return {
    db: drizzle(async (sql, params, method) => {
      const stmt = conn.prepare(sql);
      if (method === "run") {
        stmt.run(...params);
        return { rows: [] };
      }
      return { rows: stmt.all(...params).map((row) => Object.values(row)) };
    }),
  };
});
const manager = {
  userId: "admin",
  userEmail: "admin@test.local",
  emailVerified: true,
};
it("isolates restrictions, protects admins and retains settings through suspension", async () => {
  expect(await readRestrictions("u")).toEqual([]);
  await expect(changeAccess(c, "u", "account", false)).rejects.toThrow(
    "FORBIDDEN",
  );
  await expect(
    changeAccess({ ...manager, emailVerified: false }, "u", "account", false),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    changeAccess(manager, "admin", "account", false),
  ).rejects.toThrow("FORBIDDEN");
  await expect(changeAccess(manager, "absent", "audit", false)).rejects.toThrow(
    "NOT_FOUND",
  );
  await changeAccess(manager, "u", "quick-wins", false);
  await changeAccess(manager, "u", "quick-wins", false);
  await changeAccess(manager, "u", "account", false);
  expect(await readRestrictions("other")).toEqual([]);
  expect(await readRestrictions("u")).toHaveLength(2);
  await changeAccess(manager, "u", "account", true);
  expect(await readRestrictions("u")).toEqual(["quick-wins"]);
  await changeAccess(manager, "u", "quick-wins", true);
  expect(await readRestrictions("u")).toEqual([]);
});
const target: Target = {
  country: "IR",
  city: "تهران",
  device: "mobile",
  locale: "fa-IR",
  depth: 10,
  query: "پروژه",
  target: "example.ir",
  mode: "domain",
};
const id = crypto.randomUUID();
const start = () =>
  changeLiveRun({
    data: { projectId: c.projectId, id, action: { kind: "start", target } },
  });
const history = async () =>
  (await liveHistory({ data: { projectId: c.projectId } })).runs;
import { pairRankWorker } from "./liveRank";
import { handleWorker, digestKey } from "@/server/features/liveRankQueue";
const secret = "0".repeat(64);
function send(body: unknown, token = secret, project = "a") {
  const raw = JSON.stringify(body);
  return handleWorker(
    new Request("https://example.ir/api/live-rank-worker", {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "x-project-id": project,
        "content-length": String(new TextEncoder().encode(raw).length),
      },
      body: raw,
    }),
  );
}
async function toggle(enabled: boolean) {
  c.userId = "admin";
  c.userEmail = "admin@test.local";
  try {
    expect(await getLiveAccess()).toBe(true);
    await setLiveAccess({ data: { accountId: "u", enabled } });
  } finally {
    c.userId = "u";
    c.userEmail = "user@test.local";
  }
}
it("defaults off, blocks direct access and forbids self-approval", async () => {
  expect(await getLiveAccess()).toBe(false);
  await expect(history()).rejects.toThrow("FORBIDDEN");
  await expect(start()).rejects.toThrow("FORBIDDEN");
  await expect(
    pairRankWorker({ data: { projectId: "a", fingerprint: "a".repeat(64) } }),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    setLiveAccess({ data: { accountId: "u", enabled: true } }),
  ).rejects.toThrow("FORBIDDEN");
});
it("queues automatic checks, isolates data, validates worker callbacks, handles captcha and revocation", async () => {
  await toggle(true);
  expect(await getLiveAccess()).toBe(true);
  await start();
  await start();
  expect(await history()).toHaveLength(1);
  c.projectId = "b";
  expect(await history()).toEqual([]);
  c.projectId = "a";
  c.userId = "other";
  await expect(history()).rejects.toThrow("FORBIDDEN");
  c.userId = "u";
  c.role = "viewer";
  await expect(start()).rejects.toThrow("denied");
  c.role = "owner";
  const poll = { kind: "poll" };
  expect((await send(poll)).status).toBe(403);
  await pairRankWorker({
    data: { projectId: "a", fingerprint: await digestKey(secret) },
  });
  expect((await send(poll, "1".repeat(64))).status).toBe(403);
  expect((await send(poll, secret, "b")).status).toBe(403);
  await changeAccess(manager, "u", "account", false);
  expect((await send(poll)).status).toBe(403);
  await changeAccess(manager, "u", "account", true);
  expect(await getLiveAccess()).toBe(true);
  await toggle(false);
  expect((await send(poll)).status).toBe(403);
  await expect(history()).rejects.toThrow("FORBIDDEN");
  await toggle(true);
  const jobSchema = z
    .object({ id: z.string(), lease: z.string(), query: z.string() })
    .passthrough();
  const getJob = async () =>
    z.object({ job: jobSchema }).parse(await (await send(poll)).json()).job;
  const job = await getJob();
  expect(job.query).toBe(target.query);
  expect(job.target).toBeUndefined();
  expect(await (await send(poll)).json()).not.toHaveProperty("job");
  const done = {
    kind: "complete",
    id,
    lease: job.lease,
    observedAt: new Date().toISOString(),
    links: ["https://a.com", "https://example.ir/سلام"],
  };
  expect((await send({ ...done, lease: crypto.randomUUID() })).status).toBe(
    409,
  );
  expect((await send({ ...done, links: [] })).status).toBe(400);
  expect((await send(done)).status).toBe(200);
  expect((await send(done)).status).toBe(409);
  expect(await history()).toMatchObject([
    { snapshot: { rank: 2, source: "IRAN_VPS", complete: false } },
  ]);
  const batch = {
    data: {
      projectId: "a",
      id: crypto.randomUUID(),
      action: {
        kind: "start" as const,
        target,
        extra: [{ id: crypto.randomUUID(), query: "second" }],
      },
    },
  };
  await changeLiveRun(batch);
  await changeLiveRun(batch);
  expect((await history()).filter((r) => !r.snapshot)).toHaveLength(2);
  const limited = await getJob();
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    expect(
      (
        await send({
          kind: "failed",
          code: "GOOGLE_RATE_LIMIT",
          id: limited.id,
          lease: limited.lease,
        })
      ).status,
    ).toBe(200);
    expect(
      (await history()).find((r) => r.id === limited.id)?.retryAt,
    ).toBeGreaterThan(Date.now());
    expect(await (await send(poll)).json()).not.toHaveProperty("job");
    vi.setSystemTime(Date.now() + 901000);
    const second = await getJob();
    expect(
      (
        await send({
          kind: "failed",
          code: "GOOGLE_CHALLENGE",
          id: second.id,
          lease: second.lease,
        })
      ).status,
    ).toBe(200);
    expect(
      z.object({ pause: z.number() }).parse(await (await send(poll)).json())
        .pause,
    ).toBeGreaterThan(890);
    const runs = await history();
    expect(runs.filter((r) => r.snapshot)).toHaveLength(1);
    expect(runs.find((r) => r.error)?.snapshot).toBeUndefined();
    await pairRankWorker({ data: { projectId: "a", fingerprint: null } });
    expect((await send(poll)).status).toBe(403);
  } finally {
    vi.useRealTimers();
  }
  target.target = "other.ir";
  await expect(start()).rejects.toThrow("VALIDATION_ERROR");
});
