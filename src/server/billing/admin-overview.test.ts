import type { DirectoryResult } from "./admin-directory";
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

import { AppError } from "@/server/lib/errors";
import {
  getAdminBillingOverview,
  handleAdminBillingRequest,
  type AdminBillingOverview,
} from "./admin-overview";

const accessRequest = new Request("https://example.com/api/admin/billing");
const overviewRequest = new Request(
  `${accessRequest.url}?from=2026-12-01&to=2026-12-03`,
);

describe("admin billing overview", () => {
  beforeAll(() => {
    state.sqlite!.exec(`
      INSERT INTO "user" (id, name, email) VALUES ('u', 'Workspace Owner', 'owner@example.com');
      INSERT INTO organization (id, name, slug, created_at) VALUES ('o', 'Workspace', 'workspace', 1764676800000);
      INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ('m', 'o', 'u', 'owner', 1764676800000);
      INSERT INTO projects (id, organization_id, name, domain) VALUES ('p', 'o', 'Project', 'example.com');
      INSERT INTO gsc_connections (id, project_id, organization_id, site_url, connected_by_user_id)
        VALUES ('g', 'p', 'o', 'sc-domain:example.com', 'u');
      INSERT INTO billing_customer_status (organization_id, credit_balance, customer_json, synced_at)
        VALUES ('o', 5000, '{}', '2026-12-03');
      INSERT INTO billing_payments (id, organization_id, provider, status, amount_credits, amount_irt, created_at)
        VALUES ('pay', 'o', 'nextpay', 'credited', 10000, 250000, '2026-12-03 14:30:00');
    `);
  });

  it("loads balance, top-ups, users and projects for the designated admin", async () => {
    state.requireHostedSession.mockResolvedValue({
      user: { email: "admin@example.com", emailVerified: true },
    });
    const response = await handleAdminBillingRequest(overviewRequest);
    expect(response.status).toBe(200);
    const report: AdminBillingOverview = await response.json();
    expect(report.summary).toMatchObject({
      users: 1,
      connectedProjects: 1,
      totalBalanceUsd: 5,
      totalTopupsUsd: 10,
    });
    expect(report.users[0]?.workspaces).toEqual([
      { id: "o", name: "Workspace", role: "owner" },
    ]);
    expect(report.users[0]?.lastUsageAt).toBeNull();
    expect(report.workspaces[0]?.ownerEmail).toBe("owner@example.com");
    expect(report.projects[0]?.searchConsoleSite).toBe("sc-domain:example.com");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(state.resolveOrgContext).not.toHaveBeenCalled();
  });

  it("rejects workspace owners and unverified users before reading records", async () => {
    for (const user of [
      { email: "owner@example.com", emailVerified: true },
      { email: "admin@example.com", emailVerified: false },
    ]) {
      state.requireHostedSession.mockResolvedValue({ user });
      const response = await handleAdminBillingRequest(overviewRequest);
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "FORBIDDEN" });
    }
    expect(state.select).not.toHaveBeenCalled();
  });

  it("returns only the access flag for sidebar checks and rejects missing sessions", async () => {
    state.requireHostedSession.mockResolvedValue({
      user: { email: "owner@example.com", emailVerified: true },
    });
    expect(
      await (await handleAdminBillingRequest(accessRequest)).json(),
    ).toEqual({ allowed: false });
    state.requireHostedSession.mockResolvedValue({
      user: { email: "admin@example.com", emailVerified: true },
    });
    expect(
      await (await handleAdminBillingRequest(accessRequest)).json(),
    ).toEqual({ allowed: true });
    state.requireHostedSession.mockRejectedValue(
      new AppError("UNAUTHENTICATED"),
    );
    const response = await handleAdminBillingRequest(overviewRequest);
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(state.select).not.toHaveBeenCalled();
  });
});

it("returns only role-specific data, excludes private activity and labels system usage", async () => {
  const conn = state.sqlite!;
  conn.exec(`INSERT INTO "user" (id,name,email,email_verified) VALUES ('staff','Agent','agent@example.com',1);
INSERT INTO admin_staff VALUES ('staff','support');
INSERT INTO billing_usage (id,organization_id,user_id,feature,provider,raw_cost_micros,charged_credits,balance_after,created_at) VALUES ('auto','o','system','audit','fixture',0,3,4997,'2026-12-02');`);
  state.requireHostedSession.mockResolvedValue({
    user: { id: "staff", email: "agent@example.com", emailVerified: true },
  });
  const support: object = await (
    await handleAdminBillingRequest(overviewRequest)
  ).json();
  expect(new Set(Object.keys(support))).toEqual(
    new Set(["customers", "staff"]),
  );
  expect(JSON.stringify(support)).not.toContain("balance");
  conn.exec("update admin_staff set role='finance'");
  const finance = await (
    await handleAdminBillingRequest(overviewRequest)
  ).json();
  expect(finance).toMatchObject({
    staff: "finance",
    wallets: [{ balance: 5000, usage: 3 }],
  });
  expect(JSON.stringify(finance)).not.toContain("owner@example.com");
  conn.exec("delete from admin_staff");
  expect((await handleAdminBillingRequest(overviewRequest)).status).toBe(403);
  state.requireHostedSession.mockResolvedValue({
    user: { id: "admin", email: "admin@example.com", emailVerified: true },
  });
  const report: AdminBillingOverview = await (
    await handleAdminBillingRequest(overviewRequest)
  ).json();
  expect(report.actorCounts.system).toBe(1);
  expect(report.usage).toContainEqual(
    expect.objectContaining({ actorType: "system" }),
  );
});

it("exports filtered system usage beyond the visible page", async () => {
  state.sqlite!.exec(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<502) INSERT INTO billing_usage(id,organization_id,user_id,feature,provider,raw_cost_micros,charged_credits,balance_after,created_at) SELECT 'run'||i,'o','system','scheduled','fixture',0,1,100,'2026-12-09' FROM n;`,
  );
  const range = { from: "2026-12-09", to: "2026-12-09" };
  const { billingUsageCsv, matchesUsage } = await import("@/shared/adminUsage");
  expect((await getAdminBillingOverview(range)).usage).toHaveLength(500);
  const full = await getAdminBillingOverview(range, true);
  expect(full.actorCounts.system).toBe(full.usageCount);
  expect(
    billingUsageCsv(
      full.usage.filter((row) => matchesUsage(row, "سیستم")),
    ).split("\r\n"),
  ).toHaveLength(503);
});

describe("owner directory", () => {
  const fetchPage = async (query: string) => {
    const response = await handleAdminBillingRequest(
      new Request(overviewRequest.url + "&" + query),
    );
    expect(response.status).toBe(200);
    const result: DirectoryResult = await response.json();
    return result;
  };
  it("scopes user and organization records and never returns session secrets", async () => {
    state.requireHostedSession.mockResolvedValue({
      user: { id: "admin", email: "admin@example.com", emailVerified: true },
    });
    const conn = state.sqlite!;
    conn.exec(`INSERT INTO "user"(id,name,email,email_verified) VALUES ('dual','Dual','dual@demo.test',1);
INSERT INTO organization(id,name,slug,created_at) VALUES ('org2','Other','other',1764676800000);
INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES ('m2','o','dual','member',1764676800000),('m3','org2','dual','owner',1764676800000);
INSERT INTO projects(id,organization_id,name,domain) VALUES ('p2','org2','Other','other.test');
INSERT INTO session(id,user_id,token,expires_at,created_at,updated_at) VALUES ('s','dual','private-fixture',1999999999000,1764676800000,1764676800000);
INSERT INTO invitation(id,organization_id,email,status,expires_at,inviter_id) VALUES('inv','org2','guest@demo.test','pending',1999999999000,'dual');`);
    const user = await fetchPage("view=users&id=dual");
    expect(user.workspaces).toHaveLength(2);
    expect(user.projects).toHaveLength(2);
    expect(user.sessions[0].at).toBe(new Date(1764676800000).toISOString());
    expect(JSON.stringify(user)).not.toContain("private-fixture");
    const org = await fetchPage("view=organizations&id=org2");
    expect(org.users).toHaveLength(1);
    expect(org.users[0].workspaces).toHaveLength(1);
    expect(org.projects.map((p) => p.id)).toEqual(["p2"]);
    expect(org.invites).toHaveLength(1);
    expect(JSON.stringify(org)).not.toContain("owner@example.com");
    expect(
      (
        await fetchPage("view=users&q=other.test&role=user&status=enabled")
      ).users.map((u) => u.id),
    ).toEqual(["dual"]);
    expect((await fetchPage("view=users&id=missing")).directory.total).toBe(0);
    state.requireHostedSession.mockResolvedValue({
      user: { id: "dual", email: "dual@demo.test", emailVerified: true },
    });
    expect(
      (
        await handleAdminBillingRequest(
          new Request(overviewRequest.url + "&view=users&id=u"),
        )
      ).status,
    ).toBe(403);
  });
  it("filters and sorts the entire 10k directory before returning one page", async () => {
    state.requireHostedSession.mockResolvedValue({
      user: { id: "admin", email: "admin@example.com", emailVerified: true },
    });
    state.sqlite!.exec(
      `WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<10000) INSERT INTO "user"(id,name,email,email_verified) SELECT 'batch-'||i,'Label '||i,'batch-'||i||'@large.test',1 FROM seq;`,
    );
    const page = await fetchPage(
      "view=users&q=large.test&order=name&page=400&group=unused&role=user&status=enabled",
    );
    expect(page.directory).toMatchObject({
      total: 10000,
      pages: 400,
      page: 400,
    });
    expect(page.users).toHaveLength(25);
    expect(page.workspaces).toHaveLength(0);
    expect(page.usage).toHaveLength(0);
    expect(
      (await fetchPage("view=users&q=batch-10000")).users.map((u) => u.id),
    ).toEqual(["batch-10000"]);
  });
});

it("separates setup, grants and actual successful reports", async () => {
  const { googleState, projectStages } = await import("./customer-health");
  const now = Date.parse("2026-12-29");
  const raw = JSON.stringify({
    checkedAt: "2026-12-28T00:00:00Z",
    status: "ok",
    snapshot: { end: "2026-11-01", compared: 1 },
  });
  expect(googleState(true, true, raw, now).status).toBe("stale");
  expect(googleState(true, false, raw, now).status).toBe("reconnect");
  expect(googleState(true, true, "invalid", now).status).toBe("unknown");
  const conn = state.sqlite!;
  conn.exec(
    "INSERT INTO projects(id,organization_id,name) VALUES ('blank','o','Default');INSERT INTO audits(id,project_id,started_by_user_id,start_url,status,pages_crawled,completed_at) VALUES('a','p','u','https://example.com','completed',5,'2026-12-02')",
  );
  const data = await getAdminBillingOverview({
    from: "2026-12-01",
    to: "2026-12-03",
  });
  const blank = data.projects.find((p) => p.id === "blank");
  expect(blank?.health?.domain).toBe(false);
  expect(blank?.health?.report).toBe(false);
  expect(data.users.find((u) => u.id === "u")?.milestones).toEqual(
    expect.arrayContaining(["report", "domain", "connected", "paid"]),
  );
  expect(projectStages([], new Map()).stages.size).toBe(0);
});
describe("customer operations and growth", () => {
  const admin = {
    userId: "agent1",
    userEmail: "admin@example.com",
    emailVerified: true,
  };
  const support = {
    userId: "agent2",
    userEmail: "reader@example.com",
    emailVerified: true,
  };
  beforeAll(() => {
    state.sqlite!.exec(
      "INSERT INTO user(id,email,email_verified,name) VALUES ('agent1','admin@example.com',1,'Owner'),('agent2','reader@example.com',1,'Support');INSERT INTO admin_staff VALUES('agent2','support')",
    );
  });
  it("persists support cases and caps atomically and prevents stale edits or cross-workspace limits", async () => {
    const { saveTicket, saveCap, customerOps } = await import("./customer-ops");
    const ticket = {
      customer: "u",
      id: crypto.randomUUID(),
      version: 0,
      assigned: "agent2",
      reference: "run-1",
      category: "rank" as const,
      status: "open" as const,
      reason: "private fixture",
    };
    await expect(saveTicket(support, ticket)).rejects.toThrow();
    await saveTicket(admin, ticket);
    const next = {
      ...ticket,
      version: 1,
      status: "resolved" as const,
      reason: "fixed fixture",
    };
    await saveTicket(admin, next);
    await expect(saveTicket(admin, next)).rejects.toThrow();
    const cap = {
      org: "o",
      scope: "project" as const,
      subject: "p",
      amount: 40,
      reason: "fixture",
    };
    await expect(saveCap(support, cap)).rejects.toThrow();
    await expect(saveCap(admin, { ...cap, subject: "p2" })).rejects.toThrow();
    await saveCap(admin, cap);
    const ops = await customerOps("u", ["o"]);
    expect(ops.tickets).toMatchObject([{ version: 2, status: "resolved" }]);
    expect(ops.notes).toHaveLength(2);
    expect(ops.caps).toMatchObject([{ amount: 40 }]);
    await saveCap(admin, { ...cap, amount: null });
    expect((await customerOps("u", ["o"])).caps).toHaveLength(0);
    state.requireHostedSession.mockResolvedValue({
      user: { id: "agent2", email: "reader@example.com", emailVerified: true },
    });
    const response = await handleAdminBillingRequest(overviewRequest);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("private fixture");
  });

  it("isolates owner views and audits KPI exclusions without changing access", async () => {
    const { modifyView, savedViews, excludeAccount, growthFacts } =
      await import("./growth");
    const { viewFilters } = await import("@/shared/growth");
    const filters = viewFilters.parse({
      view: "users",
      group: "setup",
      page: 5,
      id: "u",
      url: "https://example.com",
    });
    await expect(savedViews(support)).rejects.toThrow();
    await expect(growthFacts(support)).rejects.toThrow();
    await modifyView(admin, { op: "add", filters, name: "demo" });
    const [view] = await savedViews(admin);
    expect(view?.filters.group).toBe("setup");
    expect(view?.filters).not.toHaveProperty("id");
    expect(view?.filters).not.toHaveProperty("url");
    const remove = { op: "remove" as const, id: view!.id };
    await modifyView({ ...admin, userId: "u" }, remove);
    expect(await savedViews(admin)).toHaveLength(1);
    await modifyView(admin, remove);
    expect(await savedViews(admin)).toHaveLength(0);
    const change = { uid: "u", reason: "KPI test", exclude: true };
    await expect(excludeAccount(support, change)).rejects.toThrow();
    await excludeAccount(admin, change);
    expect((await growthFacts(admin)).excluded).toContain("u");
    await excludeAccount(admin, { ...change, exclude: false });
    expect((await growthFacts(admin)).excluded).not.toContain("u");
    const audit = "SELECT id FROM admin_events WHERE action='internal'";
    expect(state.sqlite!.prepare(audit).all()).toHaveLength(2);
  });
  it("minimizes daily observations, deduplicates and skips system actors", async () => {
    const { observeDay } = await import("./product-days");
    await observeDay("u", "sign_in_success");
    await observeDay("u", "sign_in_success");
    await observeDay("system", "report_completed");
    expect(
      state.sqlite!.prepare("SELECT uid,kind FROM product_days").all(),
    ).toEqual([{ uid: "u", kind: "sign_in_success" }]);
  });
});
