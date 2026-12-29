import { beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  completeWeeks,
  dayOffset,
  googleDay,
  searchSignals,
} from "./searchSignals";
import { monitorProject, monitorDueProjects } from "./searchMonitor";

const service = vi.hoisted(() =>
  vi.fn<
    (input: {
      dimensions: string[];
      endDate: string;
      projectId: string;
      dataState: string;
    }) => Promise<unknown>
  >(),
);
vi.mock("./services/GscService", () => ({
  GscService: { getPerformance: service },
  isExpectedGrantFailure: (error: Error) => error.message === "access",
}));
let connection: DatabaseSync;
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  return {
    db: drizzle(async (statement, params: SQLInputValue[]) => {
      const stmt = connection.prepare(statement);
      return { rows: stmt.all(...params).map((row) => Object.values(row)) };
    }),
  };
});
vi.mock("@/db/schema", async () => {
  const { sqliteTable, text } = await import("drizzle-orm/sqlite-core");
  return {
    projects: sqliteTable("projects", {
      id: text("id"),
      organizationId: text("project_org"),
      domain: text("domain"),
    }),
    gscConnections: sqliteTable("gsc_connections", {
      id: text("id"),
      projectId: text("project"),
      organizationId: text("org"),
      siteUrl: text("site"),
      updatedAt: text("updated"),
      monitorState: text("monitor_state"),
      monitorNextAt: text("monitor_next_at"),
    }),
  };
});

const now = new Date("2026-03-16T17:00:00Z");
const row = (key: string, position = 4, impressions = 100, clicks = 10) => ({
  keys: [key],
  position,
  impressions,
  clicks,
  ctr: 0.1,
});
const daily = Array.from({ length: 14 }, (_, i) =>
  row(dayOffset("2026-03-14", -i), 4, i < 7 ? 70 : 100, i < 7 ? 7 : 10),
);
const siteUrl = "sc-domain:example.org";
beforeEach(() => {
  connection = new DatabaseSync(":memory:");
  connection.exec(`CREATE TABLE projects(id TEXT, project_org TEXT, domain TEXT);
 CREATE TABLE gsc_connections(id TEXT, project TEXT, org TEXT, site TEXT, updated TEXT);
 INSERT INTO projects VALUES('p','org','example.org');
 INSERT INTO gsc_connections VALUES('id','p','org','sc-domain:example.org','v1');`);
  connection.exec(readFileSync("drizzle/0054_gsc_monitor.sql", "utf8"));
  service.mockReset().mockImplementation(async ({ dimensions, endDate }) => ({
    siteUrl,
    rows:
      dimensions[0] === "date"
        ? daily
        : [row("باغ بام", endDate === "2026-03-14" ? 7 : 4)],
  }));
  return () => connection.close();
});

it("uses complete Pacific calendar days, including across daylight saving", () => {
  expect(googleDay(new Date("2026-03-16T04:30:00Z"))).toBe("2026-03-15");
  expect(completeWeeks(daily, "2026-03-16")).toMatchObject({
    start: "2026-03-08",
    previousStart: "2026-03-01",
    previousEnd: "2026-03-07",
  });
  expect(completeWeeks(daily.slice(1, 10), "2026-03-16")).toBeNull();
  expect(completeWeeks(daily, "2026-03-21")).toBeNull();
});
it("does not turn omitted queries, low volume, improvements or minor swings into rank alerts", () => {
  const weeks = completeWeeks(daily, "2026-03-16")!;
  const result = searchSignals(
    weeks,
    [row("a", 8, 49), row("b", 2), row("c", 6.9), row("d", 30), row("e", 8)],
    [row("missing"), row("a"), row("b"), row("c"), row("d", 21), row("e", 5)],
    5,
  );
  expect(result.limited).toBe(true);
  expect(result.signals.filter((s) => s.kind === "position")).toEqual([
    { query: "e", kind: "position", before: 5, after: 8 },
  ]);
});
it("stores one snapshot during concurrent visits, compares final weeks, and clears resolved alerts", async () => {
  await Promise.all([monitorProject("p", now), monitorProject("p", now)]);
  const cached = await monitorProject("p", now);
  expect(service).toHaveBeenCalledTimes(3);
  expect(
    service.mock.calls.every(
      ([req]) => req.dataState === "final" && req.projectId === "p",
    ),
  ).toBe(true);
  expect(cached?.snapshot?.signals.map((s) => s.kind)).toEqual([
    "clicks",
    "impressions",
    "position",
  ]);
  service.mockResolvedValue({
    siteUrl,
    rows: daily.map((d) => row(d.keys[0])),
  });
  const next = await monitorProject("p", new Date("2026-03-17T17:00:00Z"));
  expect(next?.snapshot?.signals).toEqual([]);
});
it("keeps the previous report on grant failure and never stores error details", async () => {
  const first = await monitorProject("p", now);
  service.mockRejectedValue(new Error("access"));
  const result = await monitorProject("p", new Date("2026-03-17T17:00:00Z"));
  expect(result).toMatchObject({ status: "access", snapshot: first?.snapshot });
});
it("does not read other organizations or retain a result after a property change", async () => {
  connection.exec("UPDATE projects SET project_org='other'");
  await monitorDueProjects();
  expect(service).not.toHaveBeenCalled();
  connection.exec("UPDATE projects SET project_org='org'");
  service.mockImplementationOnce(async () => {
    connection.exec(
      "UPDATE gsc_connections SET site='sc-domain:another.org',monitor_next_at=null",
    );
    return { siteUrl, rows: daily };
  });
  expect(await monitorProject("p", now)).toBeNull();
});
it("marks incomplete reports without a spurious loss", async () => {
  service.mockResolvedValue({ siteUrl, rows: daily.slice(0, 10) });
  expect(await monitorProject("p", now)).toMatchObject({
    status: "incomplete",
    snapshot: null,
  });
  expect(service).toHaveBeenCalledTimes(1);
});
