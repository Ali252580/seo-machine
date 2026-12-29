import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { beforeAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  sqlite: null as DatabaseSync | null,
  select: vi.fn(),
  requireHostedSession: vi.fn(),
  resolveOrgContext: vi.fn(),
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
vi.mock("@/middleware/ensure-user/resolve", () => ({
  resolveUserContextFromHeaders: state.resolveOrgContext,
}));
vi.mock("@/middleware/ensure-user/hosted", () => ({
  requireHostedSession: state.requireHostedSession,
}));
vi.mock("./wallet-exchange-rate", () => ({
  getWalletQuote: async () => ({
    rials: 1000000,
    source: "manual",
    asOf: null,
  }),
}));
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: async () => true,
  getOptionalEnvValue: (key: string) =>
    key === "PLATFORM_ADMIN_ADDITIONAL_EMAILS"
      ? "admin@example.com"
      : "owner@example.com",
}));

import { manageTeam, answerTransfer, pendingTransfer } from "./team-admin";
import { beginExport, readExport } from "./directory-export";
import { consumeInvitationSendBudget } from "@/server/auth/invitation-send-limit";
import { viewFilters } from "@/shared/growth";
vi.mock("@/lib/auth", () => ({
  getHostedBaseUrl: () => "https://example.test",
}));
vi.mock("@/server/email/loops", () => ({ sendHostedInvitationEmail: vi.fn() }));
const actor = {
  userId: "root",
  userEmail: "admin@example.com",
  emailVerified: true,
};
const staff = {
  userId: "bob",
  userEmail: "bob@example.com",
  emailVerified: true,
  organizationId: "a",
};
const cmd = {
  org: "a",
  reason: "fixture change",
  uid: "bob",
  expected: "member" as const,
};
const role = (id: string) =>
  state.sqlite!.prepare("SELECT role FROM member WHERE id=?").get(id)?.role;
beforeAll(() => {
  state.sqlite!
    .exec(`INSERT INTO "user"(id,name,email,email_verified) VALUES ('root','Root','admin@example.com',1),('alice','Alice','alice@example.com',1),('bob','Bob','bob@example.com',1);
INSERT INTO organization(id,name,slug,created_at) VALUES ('a','Alpha','a',1764676800000),('b','Beta','b',1764676800000);
INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES ('ma','a','alice','owner',1764676800000),('mb','a','bob','member',1764676800000),('mc','b','bob','owner',1764676800000);
INSERT INTO projects(id,name,organization_id) VALUES('p','example','a');`);
});
describe("team controls", () => {
  it("rejects non-admin and protects ownership and tenant boundaries", async () => {
    await expect(manageTeam(staff, { ...cmd, op: "change" })).rejects.toThrow();
    await expect(
      manageTeam(actor, { ...cmd, org: "b", op: "remove" }),
    ).rejects.toThrow();
    await expect(
      manageTeam(actor, { ...cmd, uid: "alice", op: "remove" }),
    ).rejects.toThrow();
    await manageTeam(actor, { ...cmd, op: "change" });
    expect(role("mb")).toBe("admin");
    expect(role("mc")).toBe("owner");
    await expect(manageTeam(actor, { ...cmd, op: "change" })).rejects.toThrow();
    await manageTeam(actor, { ...cmd, op: "change", expected: "admin" });
    expect(
      state.sqlite!.prepare("SELECT id FROM admin_events").all(),
    ).toHaveLength(2);
  });
  it("handles an invitation once and scopes cancellation", async () => {
    const invite = {
      op: "invite" as const,
      org: "a",
      role: "member" as const,
      email: "tester@example.com",
      reason: "test invitation",
    };
    expect(await manageTeam(actor, invite)).toEqual({ sent: true });
    const { platformInvitePreview } = await import("./team-preview");
    const key = String(
      state.sqlite!.prepare("SELECT id FROM invitation").get()?.id,
    );
    const preview = async (email: string, emailVerified: boolean) => {
      state.requireHostedSession.mockResolvedValue({
        user: { email, emailVerified },
      });
      return platformInvitePreview(new Headers(), key);
    };
    expect((await preview("wrong@example.com", true)).status).toBe(404);
    expect((await preview(invite.email, false)).status).toBe(404);
    expect((await preview(invite.email, true)).status).toBe(200);
    await expect(manageTeam(actor, invite)).rejects.toThrow();
    await expect(
      manageTeam(actor, { ...invite, email: staff.userEmail }),
    ).rejects.toThrow();
    const id = String(
      state.sqlite!.prepare("SELECT id FROM invitation").get()?.id,
    );
    await expect(
      manageTeam(actor, { op: "cancel", id, org: "b", reason: "invalid" }),
    ).rejects.toThrow();
    await manageTeam(actor, {
      op: "cancel",
      id,
      org: "a",
      reason: "cancel invitation",
    });
    expect(
      state.sqlite!.prepare("SELECT status FROM invitation").get()?.status,
    ).toBe("canceled");
    expect((await preview(invite.email, true)).status).toBe(404);
  });
  it("applies daily caps per normalized recipient and workspace", async () => {
    for (let i = 0; i < 5; i++)
      await consumeInvitationSendBudget("a", "quota@example.com");
    await expect(
      consumeInvitationSendBudget("a", "QUOTA@example.com"),
    ).rejects.toThrow("RATE_LIMITED");
    await consumeInvitationSendBudget("b", "quota@example.com");
  });
  it("requires explicit acceptance for a single atomic ownership exchange", async () => {
    const offer = { ...cmd, op: "transfer" as const, source: "alice" };
    await manageTeam(actor, offer);
    const req = await pendingTransfer("a");
    expect(role("ma")).toBe("owner");
    expect(role("mb")).toBe("member");
    const answer = { org: "a", id: req.id, accept: true };
    await expect(
      answerTransfer({ ...staff, userId: "alice" }, answer),
    ).rejects.toThrow();
    await expect(
      answerTransfer({ ...staff, organizationId: "b" }, answer),
    ).rejects.toThrow();
    await expect(manageTeam(actor, { ...cmd, op: "remove" })).rejects.toThrow();
    await answerTransfer(staff, { ...answer, accept: false });
    expect(role("ma")).toBe("owner");
    await manageTeam(actor, offer);
    const retry = { ...answer, id: (await pendingTransfer("a")).id };
    await expect(answerTransfer(staff, answer)).rejects.toThrow();
    await answerTransfer(staff, retry);
    await expect(answerTransfer(staff, retry)).rejects.toThrow();
    expect(role("mb")).toBe("owner");
    expect(role("ma")).toBe("admin");
    await manageTeam(actor, {
      ...cmd,
      uid: "alice",
      expected: "admin",
      op: "remove",
    });
    expect(role("ma")).toBeUndefined();
    expect(role("mc")).toBe("owner");
    expect(
      state.sqlite!.prepare("SELECT id FROM projects WHERE id='p'").get(),
    ).toBeDefined();
  });
});
it("exports 10000 filtered rows exactly once, rejects other actors and expires", async () => {
  state.sqlite!.exec(
    `WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<10000) INSERT INTO "user"(id,name,email,email_verified) SELECT 'batch-'||i,'Label '||i,'batch-'||i||'@large.test',1 FROM seq;`,
  );
  const input = {
    range: { from: "2026-01-01", to: "2026-01-31" },
    filters: viewFilters.parse({
      view: "users",
      q: "large.test",
      group: "setup",
    }),
  };
  const tasks: Promise<void>[] = [];
  await expect(
    beginExport(staff, input, (p) => tasks.push(p)),
  ).rejects.toThrow();
  const id = await beginExport(actor, input, (p) => tasks.push(p));
  await Promise.all(tasks);
  await expect(
    readExport({ ...actor, userId: "alice" }, { id }),
  ).rejects.toThrow();
  const job = await readExport(actor, { id });
  expect(job).toMatchObject({ total: 10000, count: 40, status: "ready" });
  const chunks = await Promise.all(
    Array.from({ length: job.count }, (_, part) =>
      readExport(actor, { id, part }),
    ),
  );
  const csv = chunks.map((c) => c.body).join("");
  expect(csv.trim().split("\r\n")).toHaveLength(10001);
  expect(csv).not.toMatch(/@|batch-|Label/);
  expect(csv).toContain('"10000"');
  await expect(readExport(actor, { id, part: 40 })).rejects.toThrow();
  state.sqlite!.exec("UPDATE directory_exports SET expires='2000-01-01'");
  await expect(readExport(actor, { id })).rejects.toThrow();
});

describe("read-only project guests", () => {
  const outsider = {
    userId: "outside",
    userEmail: "outside@example.com",
    emailVerified: true,
  };
  const share = {
    op: "share" as const,
    org: "a",
    project: "shared",
    email: outsider.userEmail,
    days: 7 as const,
    reason: "share for review",
  };
  beforeAll(() => {
    state.sqlite!
      .exec(`INSERT INTO "user"(id,name,email,email_verified) VALUES ('outside','Outside','outside@example.com',1);
 INSERT INTO projects(id,name,domain,organization_id) VALUES('shared','Secret Project','example.test','a'),('other','Private','other.test','a');
 INSERT INTO rank_tracking_configs(id,project_id,domain,serp_depth) VALUES ('track','shared','example.test',20);
 INSERT INTO rank_check_runs(id,config_id,project_id,status,completed_at) VALUES ('last','track','shared','completed','2026-01-02');
 INSERT INTO rank_snapshots(run_id,tracking_keyword_id,keyword,device,position) VALUES ('last','term1','secret','desktop',10),('last','term2','secret','desktop',11);
 INSERT INTO audits(id,project_id,started_by_user_id,start_url,status,pages_crawled,completed_at) VALUES ('one','shared','alice','https://example.test/secret','completed',12,'2026-01-01'),('two','other','alice','https://other.test','completed',99,'2026-01-03');`);
  });
  it("does not grant workspace access or leak another project, even through a direct request", async () => {
    const { changeGuest, readGuest, listGuests } =
      await import("./project-guest");
    await expect(changeGuest(outsider, share)).rejects.toThrow();
    await expect(changeGuest(actor, { ...share, org: "b" })).rejects.toThrow();
    await expect(
      changeGuest(actor, { ...share, email: staff.userEmail }),
    ).rejects.toThrow();
    await changeGuest(actor, share);
    await expect(
      changeGuest(actor, { ...share, project: "other" }),
    ).rejects.toThrow();
    expect(await readGuest(outsider, "other")).toBeNull();
    expect(await readGuest(staff, "shared")).toBeNull();
    expect(await readGuest({ ...outsider, emailVerified: false })).toBeNull();
    expect(await readGuest({ ...outsider, blocked: ["reports"] })).toBeNull();
    expect(
      (await readGuest({ ...outsider, blocked: ["audit"] }))?.checks,
    ).toEqual([]);
    const report = await readGuest(outsider);
    expect(report?.expires).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
    expect(
      (await readGuest({ ...outsider, blocked: ["rank-tracking"] }))?.history,
    ).toEqual([]);
    expect(report).toStrictEqual({
      domain: "example.test",
      expires: report?.expires,
      checks: [{ at: "2026-01-01", pages: 12 }],
      history: [{ at: "2026-01-02", measured: 2, top: 1 }],
    });
    expect(
      state
        .sqlite!.prepare("SELECT id FROM member WHERE user_id='outside'")
        .get(),
    ).toBeUndefined();
    expect(await listGuests("b")).toEqual([]);
    const [grant] = await listGuests("a");
    const revoke = {
      op: "revoke" as const,
      org: "a",
      project: "shared",
      id: grant.id,
      reason: "end review",
    };
    await expect(
      changeGuest(actor, { ...revoke, project: "other" }),
    ).rejects.toThrow();
    await changeGuest(actor, revoke);
    expect(await readGuest(outsider)).toBeNull();
    await changeGuest(actor, share);
    await expect(changeGuest(actor, revoke)).rejects.toThrow();
    state.sqlite!.exec("UPDATE project_guests SET expires='2000-01-01'");
    expect(await readGuest(outsider)).toBeNull();
    await changeGuest(actor, share);
    state.sqlite!.exec(
      "UPDATE projects SET archived_at='today' WHERE id='shared';UPDATE projects SET archived_at=NULL WHERE id='shared'",
    );
    expect(await readGuest(outsider)).toBeNull();
    await changeGuest(actor, share);
    state.sqlite!.exec(
      "UPDATE projects SET domain='replacement.test' WHERE id='shared'",
    );
    expect(await listGuests("a")).toEqual([]);
  });
});

it("enforces timed feature restrictions and grants at the exact boundary, including paused permanent rules", async () => {
  const { changeAccess, readRestrictions } =
    await import("../features/accountAccess");
  const { grantLive, liveAllowed, requireLive } =
    await import("../features/liveRankAccess");
  const { getAdminBillingOverview } = await import("./admin-overview");
  const summary = async () =>
    (
      await getAdminBillingOverview({ from: "2026-01-01", to: "2026-01-31" })
    ).users.find((u) => u.id === "bob");
  const start = Date.parse("2026-01-01T10:00:00Z");
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(start);
    const daily = { enabled: false, reason: "timed", days: 1 } as const;
    await expect(
      changeAccess(actor, "bob", "account", daily),
    ).rejects.toThrow();
    await expect(grantLive(actor, "bob", false, "stale", 1)).rejects.toThrow();
    await changeAccess(actor, "bob", "quick-wins", daily);
    await grantLive(actor, "bob", true, "trial", 1);
    expect(await liveAllowed("alice")).toBe(false);
    expect(await liveAllowed("bob")).toBe(true);
    expect(await readRestrictions("bob")).toEqual(["quick-wins"]);
    const until = "2026-01-02T10:00:00.000Z";
    expect(await summary()).toMatchObject({
      blocked: ["quick-wins"],
      liveRankEnabled: true,
      accessWindows: { "quick-wins": until, "live-rank": until },
    });
    expect(
      state
        .sqlite!.prepare(
          "SELECT details FROM admin_events WHERE reason='trial'",
        )
        .get()?.details,
    ).toContain(until);
    vi.setSystemTime(start + 86400000);
    expect(await readRestrictions("bob")).toEqual([]);
    await expect(requireLive("bob")).rejects.toThrow("FORBIDDEN");
    expect((await summary())?.accessWindows).toEqual({});
    await changeAccess(actor, "bob", "audit", {
      enabled: false,
      reason: "permanent",
    });
    await grantLive(actor, "bob", true, "permanent");
    await grantLive(actor, "bob", false, "pause", 7);
    await changeAccess(actor, "bob", "audit", {
      enabled: true,
      reason: "pause",
      days: 7,
    });
    expect(await liveAllowed("bob")).toBe(false);
    expect(await readRestrictions("bob")).toEqual([]);
    await expect(grantLive(actor, "bob", true, "stale", 1)).rejects.toThrow();
    vi.setSystemTime(start + 8 * 86400000);
    expect(await liveAllowed("bob")).toBe(true);
    expect(await readRestrictions("bob")).toEqual(["audit"]);
    await grantLive(actor, "bob", false, "remove");
    await changeAccess(actor, "bob", "audit", {
      enabled: true,
      reason: "remove",
    });
    await grantLive(actor, "bob", true, "trial", 90);
    await grantLive(actor, "bob", false, "cancel");
    expect(await liveAllowed("bob")).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
