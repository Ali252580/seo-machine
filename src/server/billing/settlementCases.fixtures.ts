import type { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { verifyNextPayTopup } from "./payments";
export function settlementCases(state: { sqlite: DatabaseSync | null }) {
  it("rolls back on receipt failure and resumes only verified bank orders after backoff", async () => {
    const { resumeSettlements, hasSettlement } = await import("./settlement");
    const db = state.sqlite!;
    db.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,amount_irt,provider_ref,verified_at,quoted_at,payment_kind) VALUES ('a','o','nextpay','verified',10000,1000,'X','2026-01-01','2026-01-01','purchase'),('b','o','usdt_trc20','verified',10000,1000,'Y','2026-01-01','2026-01-01','purchase'); CREATE TRIGGER fail_receipt BEFORE INSERT ON billing_settlements BEGIN SELECT RAISE(ABORT,'injected'); END;",
    );
    const now = new Date("2026-01-02");
    await expect(resumeSettlements(now)).rejects.toThrow();
    expect(
      db.prepare("select credit_balance from billing_customer_status").get(),
    ).toEqual({ credit_balance: 100 });
    db.exec("DROP TRIGGER fail_receipt");
    await resumeSettlements(now);
    expect(await hasSettlement("a", "o")).toBe(false);
    await resumeSettlements(new Date(now.getTime() + 70000));
    expect(await hasSettlement("a", "o")).toBe(true);
    expect(await hasSettlement("a", "other")).toBe(false);
    expect(await hasSettlement("b", "o")).toBe(false);
    expect(
      db.prepare("select credit_balance from billing_customer_status").get(),
    ).toEqual({ credit_balance: 10100 });
  });
  it("keeps the original receipt on independent reversal, refuses self-approval or held funds", async () => {
    const { requestReversal, decideReversal } =
      await import("./finance-control");
    const db = state.sqlite!;
    db.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,amount_irt,provider_ref) VALUES ('p','o','nextpay','verified',10000,1000,'trans')",
    );
    await verifyNextPayTopup("trans");
    const id = crypto.randomUUID(),
      reason = "bank receipt confirmed";
    await requestReversal("finance", {
      id,
      reason,
      paymentId: "p",
      reference: "bank1234",
      org: "o",
      before: 10100,
    });
    const command = { id, approve: true, reason };
    await expect(decideReversal("finance", command)).rejects.toThrow();
    db.exec(
      "insert into spend_holds values ('held','o','u',null,200,'9999-01-01')",
    );
    await expect(decideReversal("admin", command)).rejects.toThrow();
    db.exec("delete from spend_holds where id='held'");
    await decideReversal("admin", command);
    await decideReversal("admin", command);
    expect(
      db.prepare("select credit_balance from billing_customer_status").get(),
    ).toEqual({ credit_balance: 100 });
    expect(db.prepare("select * from billing_reversals").all()).toHaveLength(1);
    expect(await verifyNextPayTopup("trans")).toBe(true);
  });
  it("rejects expired leases without debiting the wallet", async () => {
    const { hold } = await import("./spend-controls");
    const { trackUsageCreditSpend } = await import("./subscription");
    const customer = {
      organizationId: "o",
      userId: "u",
      userEmail: "u@example.com",
    };
    await hold(customer, 20, "expired");
    state.sqlite!.exec("UPDATE spend_holds SET expires='2000-01-01'");
    await expect(
      trackUsageCreditSpend({
        customer,
        customerId: "o",
        costUsd: 0.01,
        monthlyRemaining: 100,
        creditFeature: "agent",
        holdId: "expired",
      }),
    ).rejects.toThrow();
    expect(
      state
        .sqlite!.prepare("select credit_balance from billing_customer_status")
        .get(),
    ).toEqual({ credit_balance: 100 });
  });
  it("requires an independent decision for finance, prevents replay after rejection", async () => {
    const { submitCredit, decideCredit, pending } =
      await import("./credit-requests");
    const conn = state.sqlite!;
    conn.exec(
      "CREATE TABLE IF NOT EXISTS organization(id TEXT PRIMARY KEY,name TEXT); INSERT OR IGNORE INTO organization VALUES ('o','Demo')",
    );
    const data = {
      id: crypto.randomUUID(),
      organizationId: "o",
      currency: "USD" as const,
      kind: "manual_grant" as const,
      reference: "",
      expectedBalance: 100,
      amount: 10,
      reason: "fixture",
    };
    await expect(submitCredit("support", "support", data)).rejects.toThrow();
    expect(await submitCredit("staff", "finance", data)).toEqual({
      queued: true,
    });
    expect(await pending()).toHaveLength(1);
    const decision = { id: data.id, approve: true, reason: "verified" };
    await expect(decideCredit("staff", decision)).rejects.toThrow();
    await decideCredit("admin", decision);
    await decideCredit("admin", decision);
    expect(await pending()).toHaveLength(0);
    const second = { ...data, id: crypto.randomUUID(), expectedBalance: 10100 };
    await submitCredit("staff", "finance", second);
    await decideCredit("admin", { ...decision, id: second.id, approve: false });
    await expect(
      decideCredit("admin", { ...decision, id: second.id }),
    ).rejects.toThrow();
    expect(
      conn.prepare("select credit_balance from billing_customer_status").get(),
    ).toEqual({ credit_balance: 10100 });
  });
  it("preserves a verified payment until its wallet exists and serializes concurrent retries", async () => {
    const conn = state.sqlite!;
    conn.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,amount_irt,provider_ref) VALUES ('late','other','nextpay','verified',10000,1000,'missing')",
    );
    expect(await verifyNextPayTopup("missing")).toBe(false);
    expect(
      conn.prepare("SELECT status,settled_at FROM billing_payments").get(),
    ).toEqual({ status: "verified", settled_at: null });
    conn.exec(
      "INSERT INTO billing_customer_status(organization_id,credit_balance) VALUES ('other',4000)",
    );
    await Promise.all([
      verifyNextPayTopup("missing"),
      verifyNextPayTopup("missing"),
    ]);
    expect(
      conn.prepare("SELECT status,balance_after FROM billing_payments").get(),
    ).toEqual({ status: "credited", balance_after: 14000 });
    expect(
      conn
        .prepare(
          "SELECT credit_balance FROM billing_customer_status WHERE organization_id='other'",
        )
        .get(),
    ).toMatchObject({ credit_balance: 14000 });
  });
  it("binds an expiring single-use quote to organization, amount, method and rate", async () => {
    const { quotePayment, claimQuote } = await import("./checkout-quote");
    const quote = await quotePayment("o", 10, "zarinpal");
    const args = { organizationId: "o", amountUsd: 10, quoteId: quote.id };
    await expect(
      claimQuote({ ...args, organizationId: "other" }, "zarinpal"),
    ).rejects.toThrow();
    await expect(
      claimQuote({ ...args, amountUsd: 50 }, "zarinpal"),
    ).rejects.toThrow();
    await expect(claimQuote(args, "zarinpal")).resolves.toMatchObject({
      amountIrt: 1000000,
    });
    await expect(claimQuote(args, "zarinpal")).rejects.toThrow();
    const second = await quotePayment("o", 10, "zarinpal");
    state.sqlite!.exec("UPDATE billing_payments SET rate_rials=1");
    await expect(
      claimQuote({ ...args, quoteId: second.id }, "zarinpal"),
    ).rejects.toThrow();
    state.sqlite!.exec(
      "UPDATE billing_payments SET rate_rials=1000000,quote_expires_at='2000-01-01'",
    );
    await expect(
      claimQuote({ ...args, quoteId: second.id }, "zarinpal"),
    ).rejects.toThrow();
  });
}
