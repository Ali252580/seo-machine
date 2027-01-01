import type { SQLInputValue } from "node:sqlite";
function sqlValue(value: unknown): SQLInputValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    value instanceof Uint8Array
  )
    return value;
  throw new TypeError("Invalid SQL input");
}
export async function fixture() {
  const { DatabaseSync } = await import("node:sqlite");
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  const conn = new DatabaseSync(":memory:");
  conn.exec(
    (await import("node:fs")).readFileSync(
      "drizzle/0057_admin_history.sql",
      "utf8",
    ),
  );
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
    (await import("node:fs")).readFileSync(
      "drizzle/0062_access_windows.sql",
      "utf8",
    ),
  );
  conn.exec(
    "create table project_context_sections (project_id text,key text,title text, content text,updated_at text,updated_by text,primary key(project_id,key))",
  );
  conn.exec(
    "create table projects (id text,domain text,archived_at text,organization_id text);insert into projects values ('a','example.ir',NULL,'org');create table member(id text,organization_id text,user_id text,role text);insert into member values ('m1','org','u','owner'),('m2','other','u','owner')",
  );
  return {
    db: drizzle(async (sql, params, method) => {
      const stmt = conn.prepare(sql);
      if (method === "run") {
        stmt.run(...params.map(sqlValue));
        return { rows: [] };
      }
      return {
        rows: stmt
          .all(...params.map(sqlValue))
          .map((row) => Object.values(row)),
      };
    }),
  };
}
