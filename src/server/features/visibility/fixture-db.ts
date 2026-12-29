import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { beforeAll, vi } from "vitest";

const state = vi.hoisted(() => ({
  sqlite: null as DatabaseSync | null,
  select: vi.fn(),
}));

vi.mock("@/db", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  const { readMigrationFiles } = await import("drizzle-orm/migrator");
  const sqlite = new DatabaseSync(":memory:");
  for (const migration of readMigrationFiles({ migrationsFolder: "drizzle" })) {
    for (const statement of migration.sql) sqlite.exec(statement);
  }
  state.sqlite = sqlite;
  return {
    db: drizzle(async (query, params: SQLInputValue[]) => {
      state.select();
      const statement = sqlite.prepare(query);
      statement.setReturnArrays(true);
      return { rows: statement.all(...params) };
    }),
  };
});

vi.mock("@/db/runBatch", async () => {
  const { db } = await import("@/db");
  return {
    runBatch: async (build: (tx: typeof db) => Promise<unknown>[]) => {
      const conn = state.sqlite!;
      conn.exec("BEGIN");
      try {
        for (const q of build(db)) await q;
        conn.exec("COMMIT");
      } catch (error) {
        conn.exec("ROLLBACK");
        throw error;
      }
    },
  };
});
vi.mock("@/db/schema", () => import("@/db/d1/schema"));

vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: async () => true,
  getOptionalEnvValue: async (key: string) =>
    key === "AI_VISIBILITY" ? "true" : undefined,
}));
export const fixtureDb = () => state.sqlite!;
beforeAll(() =>
  fixtureDb().exec(`
INSERT INTO "user"(id,name,email,email_verified) VALUES ('u','Owner','owner@example.com',1),('v','Other','other@example.com',1);
INSERT INTO organization(id,name,slug,created_at) VALUES ('a','Alpha','a',1764676800000),('b','Beta','b',1764676800000);
INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES ('ma','a','u','owner',1764676800000),('mb','b','v','member',1764676800000);
INSERT INTO projects(id,name,organization_id,domain) VALUES('p','example','a','example.com'),('q','other','b','other.ir');
INSERT INTO gsc_connections (id, project_id, organization_id, site_url, connected_by_user_id) VALUES ('g','p','a','sc-domain:example.com','u'),('h','q','b','sc-domain:other.ir','v');
`),
);
