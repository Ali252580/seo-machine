import { settlementCases } from "./settlementCases.fixtures";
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
import { readFileSync } from "node:fs";
import { withRunCredits, runCredits } from "./runCredits";
import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  sqlite: null as DatabaseSync | null,
  failInsert: false,
}));
vi.mock("@/db", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  const sqlite = new DatabaseSync(":memory:");
  state.sqlite = sqlite;
  return {
    db: drizzle(async (query, params, method) => {
      if (state.failInsert && query.startsWith('insert into "billing_usage"'))
        throw new Error("ledger unavailable");
      const statement = sqlite.prepare(query);
      statement.setReturnArrays(true);
      if (method === "run") {
        statement.run(...params.map(sqlValue));
        return { rows: [] };
      }
      return { rows: statement.all(...params.map(sqlValue)) };
    }),
  };
});
vi.mock("@/db/schema", async () => import("@/db/d1/schema"));
vi.mock("@/server/lib/runtime-env", () => ({
  getRequiredEnvValue: () => "test-key",
  getOptionalEnvValue: (name: string) =>
    name === "PLATFORM_ADMIN_ADDITIONAL_EMAILS"
      ? "admin@example.com"
      : undefined,
}));
vi.mock("./wallet-exchange-rate", () => ({
  getWalletQuote: async () => ({ rials: 1000000, source: "manual" }),
}));
import { grantAdminWalletCredit, verifyNextPayTopup } from "./payments";
vi.mock("@/db/runBatch", async () => {
  const { db } = await import("@/db");
  // In-memory SQLite uses one connection and serializes writers.
  let writer = Promise.resolve();
  return {
    runBatch: async (build: (tx: typeof db) => Promise<unknown>[]) => {
      const previous = writer;
      let release!: () => void;
      writer = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      state.sqlite!.exec("BEGIN");
      try {
        for (const query of build(db)) await query;
        state.sqlite!.exec("COMMIT");
      } catch (error) {
        state.sqlite!.exec("ROLLBACK");
        throw error;
      } finally {
        release();
      }
    },
  };
});
vi.mock("@/server/lib/posthog", () => ({
  captureServerEvent: vi.fn().mockResolvedValue(undefined),
}));
import { trackUsageCreditSpend } from "./subscription";
import { captureServerEvent } from "@/server/lib/posthog";

const customer = {
  organizationId: "o",
  userId: "u",
  userEmail: "u@example.com",
  projectId: "p",
};
const charge = () =>
  trackUsageCreditSpend({
    customer,
    customerId: "o",
    creditFeature: "agent",
    costUsd: 0.025,
    monthlyRemaining: 100,
    properties: { provider: "openrouter" },
  });
describe("atomic usage ledger", () => {
  beforeEach(() => {
    state.sqlite!.exec(
      "DROP TABLE IF EXISTS spend_caps;DROP TABLE IF EXISTS spend_holds;DROP TABLE IF EXISTS support_cases;DROP TABLE IF EXISTS admin_events;DROP TABLE IF EXISTS admin_staff;DROP TABLE IF EXISTS admin_locks;",
    );
    state.sqlite!.exec(readFileSync("drizzle/0057_admin_history.sql", "utf8"));
    state.sqlite!.exec(readFileSync("drizzle/0058_customer_ops.sql", "utf8"));
    state.failInsert = false;
    vi.mocked(captureServerEvent).mockResolvedValue(undefined);
    state.sqlite!.exec(`
      DROP TABLE IF EXISTS user;
      CREATE TABLE user(id TEXT PRIMARY KEY, email TEXT, email_verified INTEGER);
      INSERT INTO user VALUES ('admin','admin@example.com',1);
      DROP TABLE IF EXISTS billing_usage;
      DROP TABLE IF EXISTS billing_customer_status;
      DROP TABLE IF EXISTS billing_reversals;DROP TABLE IF EXISTS billing_settlements;
      DROP TABLE IF EXISTS billing_payments;
      CREATE TABLE billing_customer_status (organization_id TEXT PRIMARY KEY, opening_credits INTEGER,credit_balance INTEGER, updated_at TEXT, is_paying INTEGER,paid_plan_id TEXT,paid_plan_status TEXT,customer_json TEXT,synced_at TEXT,created_at TEXT);
      CREATE TABLE billing_payments (id TEXT PRIMARY KEY,organization_id TEXT,provider TEXT,status TEXT,amount_credits INTEGER,amount_irt INTEGER,amount_usdt_micros INTEGER,provider_ref TEXT,created_at TEXT,updated_at TEXT);
      ${readFileSync("drizzle/0066_payment_evidence.sql", "utf8")}
      CREATE TABLE billing_usage (id TEXT PRIMARY KEY, organization_id TEXT, user_id TEXT, project_id TEXT, feature TEXT, provider TEXT, tariff TEXT,device TEXT,estimated_credits INTEGER,raw_cost_micros INTEGER, charged_credits INTEGER, balance_after INTEGER, created_at TEXT);
      CREATE TABLE billing_reversals(payment_id TEXT PRIMARY KEY,organization_id TEXT,amount_credits INTEGER,balance_after INTEGER,reference TEXT UNIQUE,event_id TEXT UNIQUE,created_at TEXT);
      INSERT INTO billing_customer_status(organization_id,credit_balance,updated_at) VALUES ('o', 100, '2026-10-06');
    `);
  });
  it("logs provider cost without charging the verified administrator's workspace", async () => {
    await trackUsageCreditSpend({
      customer: {
        ...customer,
        userEmail: "admin@example.com",
        userId: "admin",
      },
      customerId: "o",
      creditFeature: "agent",
      costUsd: 0.025,
      monthlyRemaining: 100,
      properties: { provider: "openai" },
    });
    expect(
      state.sqlite!.prepare("SELECT * FROM billing_usage").get(),
    ).toMatchObject({
      user_id: "admin",
      provider: "openai",
      charged_credits: 0,
      tariff: "markup-128-round5-ceil1000-v1",
      raw_cost_micros: 25000,
      balance_after: 100,
    });
    expect(
      state
        .sqlite!.prepare("SELECT credit_balance FROM billing_customer_status")
        .get(),
    ).toMatchObject({ credit_balance: 100 });
  });
  it("applies a manual top-up only once and refuses a changed exchange rate", async () => {
    const operation = {
      id: "operation",
      reason: "fixture",
      expectedBalance: 100,
      adminId: "admin",
      organizationId: "o",
      currency: "IRR" as const,
      amount: 250000,
      expectedRate: 1000000,
    };
    await expect(
      grantAdminWalletCredit({ ...operation, expectedRate: 999999 }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await Promise.all([
      grantAdminWalletCredit(operation),
      grantAdminWalletCredit(operation),
    ]);
    await grantAdminWalletCredit(operation);
    await expect(
      grantAdminWalletCredit({ ...operation, amount: 500000 }),
    ).rejects.toThrow();
    await expect(
      grantAdminWalletCredit({ ...operation, id: "stale" }),
    ).rejects.toThrow();
    expect(
      state
        .sqlite!.prepare("select id,previous,result,reason from admin_events")
        .all(),
    ).toMatchObject([
      { id: "operation", previous: "100", result: "350", reason: "fixture" },
    ]);
    expect(() => state.sqlite!.exec("delete from admin_events")).toThrow();
    expect(() =>
      state.sqlite!.exec("update admin_events set reason='x'"),
    ).toThrow();
    expect(
      state
        .sqlite!.prepare("SELECT credit_balance FROM billing_customer_status")
        .get(),
    ).toMatchObject({ credit_balance: 350 });
  });
  it("rolls back both payment and credit on audit failure", async () => {
    const conn = state.sqlite!;
    conn.exec(
      "CREATE TRIGGER reject_event BEFORE INSERT ON admin_events BEGIN SELECT RAISE(ABORT,'test'); END;",
    );
    await expect(
      grantAdminWalletCredit({
        id: "fail",
        organizationId: "o",
        adminId: "admin",
        reason: "fixture",
        expectedBalance: 100,
        currency: "USD",
        amount: 1,
      }),
    ).rejects.toThrow();
    expect(conn.prepare("select * from billing_payments").all()).toEqual([]);
    expect(
      conn.prepare("select credit_balance from billing_customer_status").get(),
    ).toMatchObject({ credit_balance: 100 });
  });
  settlementCases(state);
  it("resumes a verified callback once without requesting a second payment", async () => {
    state.sqlite!.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,amount_irt,provider_ref) VALUES ('p','o','nextpay','verified',300,1000,'trans')",
    );
    expect(await verifyNextPayTopup("trans")).toBe(true);
    expect(await verifyNextPayTopup("trans")).toBe(true);
    expect(
      state
        .sqlite!.prepare("SELECT credit_balance FROM billing_customer_status")
        .get(),
    ).toMatchObject({ credit_balance: 400 });
  });
  it("AT06-08 authorizes one concurrent reservation, releases unused credits and retains unknowns", async () => {
    const { hold, release, available } = await import("./spend-controls");
    const { inReservation } = await import("./runCredits");
    const limits = { daily: 50, monthly: 100, organization: 100 };
    const result = await Promise.allSettled(
      ["a", "b"].map((id) => hold(customer, 49, id, limits)),
    );
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const id = result[0].status === "fulfilled" ? "a" : "b";
    const step = () =>
      inReservation({ id, customer, cap: 49, seq: 0 }, () =>
        trackUsageCreditSpend({
          customer,
          customerId: "o",
          creditFeature: "agent",
          costUsd: 0.035,
          monthlyRemaining: 100,
        }),
      );
    await step();
    await step();
    expect(
      state
        .sqlite!.prepare("select amount from spend_holds where id=?")
        .get(id),
    ).toMatchObject({ amount: 4 });
    expect(await available(customer)).toBe(51);
    await release(id, customer);
    expect(await available(customer)).toBe(55);
    expect(
      state.sqlite!.prepare("select * from billing_usage").all(),
    ).toHaveLength(1);
  });
  it("serializes concurrent caps and reservations and consumes a hold once", async () => {
    const { hold, release, available } = await import("./spend-controls");
    const conn = state.sqlite!;
    conn.exec(
      "insert into spend_caps values ('a','o','user','u',50),('b','o','project','p',60),('c','o','org','o',80)",
    );
    expect(await available(customer)).toBe(50);
    await hold(customer, 32, "r1");
    expect(await available(customer)).toBe(18);
    await expect(charge()).rejects.toMatchObject({
      code: "INSUFFICIENT_CREDITS",
    });
    await release("r1", { ...customer, userId: "other" });
    expect(await available(customer)).toBe(18);
    await release("r1", customer);
    await hold(customer, 32, "r2");
    const settle = () =>
      trackUsageCreditSpend({
        customer,
        customerId: "o",
        creditFeature: "agent",
        costUsd: 0.025,
        monthlyRemaining: 100,
        holdId: "r2",
      });
    await settle();
    await settle();
    await expect(
      trackUsageCreditSpend({
        customer: { ...customer, userId: "unrelated" },
        customerId: "o",
        creditFeature: "agent",
        costUsd: 0.025,
        monthlyRemaining: 100,
        holdId: "r2",
      }),
    ).rejects.toThrow();
    expect(await available(customer)).toBe(18);
    expect(await available({ ...customer, userId: "system" })).toBe(28);
    expect(
      await available({ ...customer, userId: "system", projectId: "other" }),
    ).toBe(48);
    await expect(hold(customer, 10, "r2")).rejects.toThrow();
    expect(conn.prepare("select * from billing_usage").all()).toHaveLength(1);
  });
  it("never spends beyond a shared cap in competing calls", async () => {
    state.sqlite!.exec("insert into spend_caps values ('c','o','org','o',50)");
    const settled = await Promise.allSettled([charge(), charge()]);
    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(1);
  });
  it("debits once and records the actor, provider and resulting balance", async () => {
    await expect(charge()).resolves.toEqual({
      monthlyCredits: 32,
      topupCredits: 0,
    });
    const row = state.sqlite!.prepare("SELECT * FROM billing_usage").get();
    expect(row).toMatchObject({
      user_id: "u",
      project_id: "p",
      provider: "openrouter",
      charged_credits: 32,
      raw_cost_micros: 25000,
      balance_after: 68,
    });
    expect(
      state
        .sqlite!.prepare(
          "SELECT credit_balance, updated_at FROM billing_customer_status",
        )
        .get(),
    ).toMatchObject({ credit_balance: 68 });
  });
  it("leaves both wallet and ledger unchanged when funds are insufficient", async () => {
    state.sqlite!.exec(
      "UPDATE billing_customer_status SET credit_balance = 10",
    );
    await expect(charge()).rejects.toMatchObject({
      code: "INSUFFICIENT_CREDITS",
    });
    expect(
      state
        .sqlite!.prepare("SELECT credit_balance FROM billing_customer_status")
        .get(),
    ).toMatchObject({ credit_balance: 10 });
    expect(
      state.sqlite!.prepare("SELECT COUNT(*) AS n FROM billing_usage").get(),
    ).toMatchObject({ n: 0 });
  });
  it("counts only committed debits for this automation", async () => {
    await charge();
    await withRunCredits(async () => {
      expect(runCredits()).toBe(0);
      await charge();
      state.failInsert = true;
      await expect(charge()).rejects.toThrow();
      expect(runCredits()).toBe(32);
    });
    expect(runCredits()).toBeUndefined();
  });
  it("rolls the debit back if writing the ledger fails", async () => {
    state.failInsert = true;
    await expect(charge()).rejects.toThrow();
    expect(
      state
        .sqlite!.prepare("SELECT credit_balance FROM billing_customer_status")
        .get(),
    ).toMatchObject({ credit_balance: 100 });
  });
  it("rejects a mismatched customer before changing money", async () => {
    await expect(
      trackUsageCreditSpend({
        customer,
        customerId: "another-org",
        creditFeature: "agent",
        costUsd: 1,
        monthlyRemaining: 100,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("does not fail a committed debit when analytics is down", async () => {
    vi.mocked(captureServerEvent).mockRejectedValueOnce(new Error("offline"));
    const warning = vi
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    await expect(charge()).resolves.toEqual({
      monthlyCredits: 32,
      topupCredits: 0,
    });
    expect(
      state
        .sqlite!.prepare("SELECT credit_balance FROM billing_customer_status")
        .get(),
    ).toMatchObject({ credit_balance: 68 });
    warning.mockRestore();
  });
});
