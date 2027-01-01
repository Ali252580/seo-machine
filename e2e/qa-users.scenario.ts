import { z } from "zod";
import {
  getSavedKeywordsSchema,
  saveKeywordsSchema,
} from "@/types/schemas/keywords";
import { vi, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
vi.mock("@/db/d1/client", () => ({}));
const state = vi.hoisted((): { db?: unknown } => ({}));
type MemoryStore = {
  exec(sql: string): Promise<unknown>;
  query(sql: string): Promise<{ rows: unknown[] }>;
  close(): Promise<void>;
};
const member = z.object({ user_id: z.string(), organization_id: z.string() });
vi.mock("@/db", () => ({
  get db() {
    return state.db;
  },
}));
vi.mock("@/db/schema", async () => import("@/db/pg/schema"));
vi.mock("@/db/pg/client", () => ({
  get pgDb() {
    return state.db;
  },
}));
vi.mock("@/db/provider", () => ({ getDatabaseProvider: () => "postgres" }));
vi.mock("@/server/lib/runtime-env", () => ({
  getRequiredEnvValue: () => "test",
  getOptionalEnvValue: () => undefined,
}));
it("300 synthetic users complete independent project journeys", async () => {
  const require = createRequire(process.cwd() + "/.cache/qa-users/check.mjs");
  const { PGlite } = z
    .object({
      PGlite: z.custom<new () => MemoryStore>((v) => typeof v === "function"),
    })
    .parse(require("@electric-sql/pglite"));
  const { drizzle } = z
    .object({
      drizzle: z.custom<
        (db: MemoryStore, options: { schema: unknown }) => unknown
      >((v) => typeof v === "function"),
    })
    .parse(require("drizzle-orm/pglite"));
  // Never use a configured server or the application's database connection.
  const db = new PGlite();
  try {
    const load = (file: string) => readFileSync("drizzle-pg/" + file, "utf8");
    const journal = z
      .object({ entries: z.array(z.object({ tag: z.string() })) })
      .parse(JSON.parse(load("meta/_journal.json")));
    for (const m of journal.entries) await db.exec(load(m.tag + ".sql"));
    const schema = await import("@/db/pg/schema");
    state.db = drizzle(db, { schema });
    const p = await import("@/server/features/projects/services/projects");
    const k =
      await import("@/server/features/keywords/services/research/saved-keywords");
    await db.exec(`insert into "user"(id,name,email) select 'u'||i,'QA '||i,'qa'||i||'@example.invalid' from generate_series(1,300) i;
 insert into organization(id,name,slug,created_at) select 'o'||i,'Workspace '||i,'qa'||i,now() from generate_series(1,300) i;
 insert into member(id,organization_id,user_id,role,created_at) select 'm'||i,'o'||i,'u'||i,'owner',now() from generate_series(1,300) i;`);
    const members = member
      .array()
      .parse(
        (
          await db.query(
            "select user_id,organization_id from member order by user_id",
          )
        ).rows,
      );
    expect(members).toHaveLength(300);
    const start = Date.now();
    const times: number[] = [];
    async function journey({
      user_id: user,
      organization_id: org,
    }: z.infer<typeof member>) {
      const now = Date.now();
      const [a, b] = await Promise.all([
        p.listProjectsEnsuringOne(org),
        p.listProjectsEnsuringOne(org),
      ]);
      expect(a).toHaveLength(1);
      expect(a).toEqual(b);
      const first = a[0].id;
      await expect(
        p.archiveProject(org, { projectId: first }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      const site = await p.createProject(org, {
        name: "فروشگاه " + user,
        domain: "https://www." + user + ".example.com/path",
        locationCode: 2364,
        languageCode: "fa",
      });
      expect(site.domain).toBe(user + ".example.com");
      expect(await p.listProjects(org)).toHaveLength(2);
      const input = {
        ...saveKeywordsSchema.parse({
          projectId: site.id,
          keywords: ["تعمیر پکیج", "تعمیر پکیج", "خرید " + user],
        }),
        projectId: site.id,
        locationCode: 2364,
        languageCode: "fa",
      };
      const saved = await k.saveKeywords(input);
      expect(saved.savedKeywordIds).toHaveLength(2);
      await k.saveKeywords(input);
      const list = await k.getSavedKeywords(
        getSavedKeywordsSchema.parse({ projectId: site.id }),
      );
      expect(list.totalCount).toBe(2);
      expect(list.rows.some((r) => r.keyword === "خرید " + user)).toBe(true);
      await p.archiveProject(org, { projectId: site.id });
      expect((await p.listProjects(org)).map((row) => row.id)).toEqual([first]);
      expect((await p.listArchivedProjects(org)).map((row) => row.id)).toEqual([
        site.id,
      ]);
      await p.restoreProject(org, { archivedProjectId: site.id });
      expect(await p.listProjects(org)).toHaveLength(2);
      times.push(Date.now() - now);
    }
    await Promise.all(members.map(journey));
    times.sort((a, b) => a - b);
    console.log({
      finished: times.length,
      elapsed: Date.now() - start,
      p95Milliseconds: times[284],
    });
    expect(times).toHaveLength(300);
    expect(
      z
        .object({ n: z.number() })
        .parse(
          (
            await db.query(
              "select count(*)::int as n from projects where archived_at is null",
            )
          ).rows[0],
        ).n,
    ).toBe(600);
    await expect(
      p.createProject("o1", { name: "Default" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  } finally {
    await db.close();
  }
}, 180000);
