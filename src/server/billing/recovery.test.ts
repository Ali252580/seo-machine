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

import { handleAdminBillingRequest } from "./admin-overview";
import { walletAlerts, checkWalletsOnce } from "./daily-wallet";
import { walletReview } from "./wallet-review";
import { activeSessions, recover, myNotices, reconcile } from "./recovery";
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
beforeAll(() => {
  state.sqlite!
    .exec(`INSERT INTO "user"(id,name,email,email_verified) VALUES ('root','Root','admin@example.com',1),('alice','Alice','alice@example.com',1),('bob','Bob','bob@example.com',1);
INSERT INTO organization(id,name,slug,created_at) VALUES ('a','Alpha','a',1764676800000),('b','Beta','b',1764676800000);
INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES ('ma','a','alice','owner',1764676800000),('mb','a','bob','member',1764676800000),('mc','b','bob','owner',1764676800000);
INSERT INTO projects(id,name,organization_id) VALUES('p','example','a');
UPDATE projects SET domain='example.org' WHERE id='p';
INSERT INTO session(id,token,user_id,expires_at,created_at,updated_at) VALUES ('one','private1','alice',4102444800000,1234,1234),('two','private2','bob',4102444800000,1234,1234);
INSERT INTO billing_customer_status (organization_id, opening_credits,credit_balance, customer_json, synced_at) VALUES ('a',0,5000,'{}','2026-12-03');
INSERT INTO billing_payments (id, organization_id, provider, status, amount_credits, amount_irt, created_at) VALUES ('pay','a','nextpay','credited',10000,250000,'2026-12-03');`);
});

describe("recovery", () => {
  it("keeps daily alerts private, retries safely and clears resolved discrepancies", async () => {
    const day = new Date("2026-12-10T04:05:00Z");
    await expect(walletAlerts(staff, day)).rejects.toThrow();
    const initial = await walletAlerts(actor, day);
    expect(initial.runs[0]?.issues).toEqual([
      { id: "a", name: "Alpha", difference: -5000 },
    ]);
    await checkWalletsOnce("cron", day);
    expect((await walletAlerts(actor, day)).runs).toEqual(initial.runs);
    const next = new Date("2026-12-11T04:05:00Z");
    const conn = state.sqlite!;
    conn.exec(
      "UPDATE billing_customer_status SET credit_balance=10000 WHERE organization_id='a'",
    );
    try {
      await checkWalletsOnce("cron", next);
      const result = await walletAlerts(actor, next);
      expect(result.runs).toHaveLength(2);
      expect(result.runs[0]).toMatchObject({ origin: "cron", issues: [] });
      expect(result.runs[1]?.issues).toHaveLength(1);
    } finally {
      conn.exec(
        "UPDATE billing_customer_status SET credit_balance=5000 WHERE organization_id='a'",
      );
    }
  });
  it("restricts wallet review to verified platform owners", async () => {
    const request = new Request(
      "https://example.com/api/admin/billing?from=2026-12-01&to=2026-12-03&view=reconciliation",
    );
    state.requireHostedSession.mockResolvedValue({
      user: { email: "alice@example.com", emailVerified: true },
    });
    expect((await handleAdminBillingRequest(request)).status).toBe(403);
    state.requireHostedSession.mockResolvedValue({
      user: { email: actor.userEmail, emailVerified: true },
    });
    const response = await handleAdminBillingRequest(request);
    const payload: Awaited<ReturnType<typeof walletReview>> =
      await response.json();
    expect(
      payload.reconciliation.find((x) => x.id === "a")?.ledger?.difference,
    ).toBe(-5000);
    expect(payload.reconciliation.find((x) => x.id === "b")?.ledger).toBeNull();
  });
  const base = { target: "alice", reason: "private fixture reason" };
  it("logs out only the selected account session", async () => {
    const cmd = { ...base, kind: "logout" as const, ids: ["one"] };
    await expect(recover(staff, cmd)).rejects.toThrow();
    await expect(
      recover(actor, { ...cmd, ids: ["one", "two"] }),
    ).rejects.toThrow();
    const sessions = await activeSessions("alice");
    expect(sessions.rows).toHaveLength(1);
    expect(JSON.stringify(sessions)).not.toContain("private1");
    await recover(actor, cmd);
    await expect(recover(actor, cmd)).rejects.toThrow();
    expect((await activeSessions("alice")).rows).toHaveLength(0);
    expect((await activeSessions("bob")).rows).toHaveLength(1);
  });
  it("only shows the selected project to the intended manager", async () => {
    const cmd = {
      ...base,
      kind: "reconnect" as const,
      project: "p",
      org: "a",
      domain: "example.org",
    };
    const ctx = {
      ...staff,
      userId: "alice",
      userEmail: "alice@example.com",
      role: "owner",
    };
    await expect(recover(actor, { ...cmd, target: "bob" })).rejects.toThrow();
    await recover(actor, cmd);
    await expect(recover(actor, cmd)).rejects.toThrow();
    expect(await myNotices(ctx)).toEqual([{ id: "p", domain: "example.org" }]);
    expect(await myNotices({ ...ctx, organizationId: "b" })).toEqual([]);
    expect(await myNotices({ ...ctx, role: "member" })).toEqual([]);
  });
  it("checks a legacy idle wallet against its grant, never its current balance", async () => {
    const conn = state.sqlite!;
    conn.exec(`INSERT INTO organization(id,name,slug,created_at) VALUES ('idle','Idle','idle',1764676800000);
   INSERT INTO billing_customer_status(organization_id,customer_json,synced_at) VALUES ('idle','{}','2026-12-01');`);
    expect(await reconcile("idle")).toMatchObject({
      source: "standard",
      opening: 1000,
      expected: 1000,
      difference: 0,
    });
    conn.exec(
      "UPDATE billing_customer_status SET credit_balance=990 WHERE organization_id='idle'",
    );
    expect(await reconcile("idle")).toMatchObject({
      balance: 990,
      expected: 1000,
      difference: -10,
    });
    conn.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits) VALUES ('unsettled','idle','admin_credit','verified',100)",
    );
    expect(await reconcile("idle")).toMatchObject({
      opening: null,
      difference: null,
    });
    conn.exec(
      "UPDATE billing_customer_status SET opening_credits=0,credit_balance=0 WHERE organization_id='idle'",
    );
    expect(await reconcile("idle")).toMatchObject({
      source: "recorded",
      opening: 0,
      difference: 0,
    });
  });
  it("reports discrepancies without updating the wallet", async () => {
    expect(await reconcile("a")).toMatchObject({
      expected: 10000,
      balance: 5000,
      difference: -5000,
    });
    expect(await reconcile("missing")).toBeNull();
  });
  it("reconciles an independently observed carry-in and preserves real drift", async () => {
    const conn = state.sqlite!;
    conn.exec(`
 INSERT INTO billing_customer_status(organization_id,credit_balance,customer_json,synced_at) VALUES ('b',4796,'{}','2026-10-01');
 INSERT INTO billing_usage(id,organization_id,user_id,feature,provider,raw_cost_micros,charged_credits,balance_after,created_at) VALUES
 ('free','b','bob','sam','test',1,0,999,'2026-10-06'),
 ('first','b','bob','sam','test',1,6,951,'2026-10-07T07:26:00Z'),
 ('later','b','bob','sam','test',1,6405,4796,'2026-12-27');
 INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,updated_at) VALUES
 ('paid','b','nextpay','credited',10250,'2026-12-01'),
 ('unused','b','nextpay','pending',800,'2026-10-01');`);
    expect(await reconcile("b")).toMatchObject({
      opening: 957,
      source: "debit",
      credits: 10250,
      debits: 6411,
      expected: 4796,
      difference: 0,
    });
    conn.exec(
      "UPDATE billing_customer_status SET credit_balance=4791 WHERE organization_id='b'",
    );
    expect(await reconcile("b")).toMatchObject({
      opening: 957,
      difference: -5,
    });
    conn.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,updated_at) VALUES('prior','b','admin_credit','credited',200,'2026-10-07 06:00:00')",
    );
    expect(await reconcile("b")).toMatchObject({
      opening: 757,
      difference: -5,
    });
    const { reconciliation, unassigned } = await walletReview();
    expect(reconciliation.find((x) => x.id === "a")?.ledger).toMatchObject({
      credits: 10000,
      debits: 0,
      difference: -5000,
    });
    const shared = reconciliation.filter((x) => x.id === "a");
    expect(shared).toHaveLength(1);
    expect(shared[0]?.members).toHaveLength(2);
    expect(unassigned.some((x) => x.id === "root")).toBe(true);
    expect(reconciliation.find((x) => x.id === "b")?.ledger).toEqual(
      await reconcile("b"),
    );
    conn.exec("DELETE FROM billing_usage WHERE organization_id='b'");
    expect(await reconcile("b")).toMatchObject({
      opening: null,
      difference: null,
    });
  });
});
