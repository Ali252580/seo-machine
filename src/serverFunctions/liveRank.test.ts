import { expect, it, vi } from "vitest";
import { liveHistory, changeLiveRun } from "./liveRank";
import type { Target, Observation } from "@/shared/liveRank";
const c = vi.hoisted(() => ({
  userId: "u",
  projectId: "a",
  role: "owner",
  project: { domain: "example.ir", locationCode: 2364, languageCode: "fa" },
}));
vi.mock("./middleware", () => ({ requireProjectContext: [] }));
vi.mock("@/server/auth/org-gate", () => ({
  requireOrgPermission: () => {
    if (c.role !== "owner") throw Error("denied");
  },
}));
vi.mock("@/lib/org-permissions", () => ({ hasOrgPermission: () => true }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: { parse: (v: unknown) => unknown }) => ({
        handler:
          (fn: (v: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            fn({ context: c, data: schema.parse(data) }),
      }),
    }),
  }),
}));
vi.mock("@/db/schema", async () => import("@/db/project-context.schema"));
vi.mock("@/db", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  const conn = new DatabaseSync(":memory:");
  conn.exec(
    "create table project_context_sections (project_id text,key text,title text, content text,updated_at text,updated_by text,primary key(project_id,key))",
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
it("persists one snapshot and isolates runs by authenticated user and project", async () => {
  await start();
  await start();
  expect(await history()).toHaveLength(1);
  const input: Observation = {
    city: "تهران",
    country: "IR",
    device: "mobile",
    count: 10,
    confirmed: true,
    observedAt: new Date().toISOString(),
    evidence: { kind: "found", position: 3, url: "https://example.ir" },
  };
  const save = () =>
    changeLiveRun({
      data: { projectId: c.projectId, id, action: { kind: "save", input } },
    });
  c.projectId = "b";
  expect(await history()).toEqual([]);
  await expect(save()).rejects.toThrow("NOT_FOUND");
  c.projectId = "a";
  c.userId = "other";
  expect(await history()).toEqual([]);
  await expect(save()).rejects.toThrow("NOT_FOUND");
  c.userId = "u";
  c.role = "viewer";
  await expect(save()).rejects.toThrow("denied");
  c.role = "owner";
  await save();
  await save();
  expect(await history()).toMatchObject([{ snapshot: { rank: 3 } }]);
  await expect(
    changeLiveRun({ data: { projectId: "a", id, action: { kind: "cancel" } } }),
  ).rejects.toThrow("CONFLICT");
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
  expect((await history()).some((r) => r.target.query === "second")).toBe(true);
  target.target = "other.ir";
  await expect(start()).rejects.toThrow("VALIDATION_ERROR");
});
