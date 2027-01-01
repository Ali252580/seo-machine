import type { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { getAdminBillingOverview } from "./admin-overview";
export function reportCases(state: { sqlite: DatabaseSync | null }) {
  it("keeps the directory payload bounded with 10k organizations, 50k projects and 100k billable entries", async () => {
    const db = state.sqlite!;
    db.exec("SAVEPOINT sample");
    try {
      db.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<10000) INSERT INTO organization(id,name,slug,created_at) SELECT 'org-load-'||i,'Duplicate','org-load-'||i,1764676800000 FROM n;
 WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<50000) INSERT INTO projects(id,organization_id,name,domain) SELECT 'p-load-'||i,'o','Fixture','site-'||i||'.test' FROM n;
 WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<100000) INSERT INTO billing_usage(id,organization_id,user_id,feature,provider,raw_cost_micros,charged_credits,balance_after,created_at) SELECT 'bill-'||i,'o','u','scheduled','fixture',0,1,100,'2026-12-17' FROM n;`);
      const range = { from: "2026-12-17", to: "2026-12-17" };
      const { directoryInput, buildDirectory } =
        await import("./admin-directory");
      const q = "site-49999.test";
      const source = await getAdminBillingOverview(range, false, undefined, q);
      const page = await buildDirectory(
        source,
        directoryInput.parse({ view: "users", q }),
      );
      expect(page.users[0]).toMatchObject({ calls: 100000, id: "u" });
      expect(page.workspaces[0].projectCount).toBe(50001);
      expect(page.projects).toHaveLength(75);
      expect(page.workspaces[0].projectCount).toBeGreaterThan(
        page.projects.length,
      );
      expect(page.usage).toHaveLength(0);
      expect(source.report.byFeature[0].billable).toBe(100000);
    } finally {
      db.exec("ROLLBACK TO sample; RELEASE sample");
    }
  }, 30000);
  it("groups historical speed receipts separately and finds Persian service labels in reports, CSV and wallet", async () => {
    const { walletHistory, usagePage } = await import("./ledger-query");
    const { billingUsageCsv } = await import("@/shared/adminUsage");
    const range = { from: "2026-12-18", to: "2026-12-18" };
    const db = state.sqlite!;
    db.exec("SAVEPOINT speedrows");
    try {
      db.exec(
        `INSERT INTO billing_usage(id,organization_id,user_id,feature,provider,raw_cost_micros,charged_credits,balance_after,created_at,device) VALUES ('spd1','o','u','site_audit','pagespeed',0,1,101,'2026-12-18T04:00:00Z','mobile'),('spd2','o','u','site_audit','direct_speed',0,1,100,'2026-12-18T05:00:00Z',null),('audit-only','o','u','site_audit','fixture',0,2,98,'2026-12-18T03:00:00Z',null)`,
      );
      const report = await getAdminBillingOverview(range);
      expect(report.report.byFeature).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: "speed", calls: 2 }),
          expect.objectContaining({ id: "site_audit", calls: 1 }),
        ]),
      );
      expect(report.report.chargedUsd).toBe(0.004);
      expect(report.users.find((x) => x.id === "u")?.lastFeature).toBe("speed");
      const page = await usagePage({ range, search: "سرعت سایت", page: 0 });
      expect(page.total).toBe(2);
      expect(billingUsageCsv(page.items)).toContain("سرعت سایت");
      expect((await usagePage({ range, search: "موبایل" })).total).toBe(1);
      expect((await usagePage({ range, search: "ممیزی" })).total).toBe(1);
      const args = {
        org: "o",
        owner: true,
        actor: "u",
        days: 7,
        asOf: "2026-12-19T00:00:00Z",
      };
      expect(await walletHistory({ ...args, search: "سرعت" })).toHaveLength(2);
      expect(
        await walletHistory({
          ...args,
          search: "سرعت",
          actor: "other",
          owner: false,
        }),
      ).toHaveLength(0);
    } finally {
      db.exec("ROLLBACK TO speedrows; RELEASE speedrows");
    }
  });
  it("attributes late sales to the correct local date in Tehran", async () => {
    const db = state.sqlite!;
    db.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,created_at,settled_at) VALUES('boundary','o','nextpay','credited',10000,'2026-12-11T18:00:00.000Z','2026-12-11T21:30:00.000Z')",
    );
    const day = { from: "2026-12-12", to: "2026-12-12" };
    expect((await getAdminBillingOverview(day)).summary.salesUsd).toBe(0);
    expect(
      (await getAdminBillingOverview({ ...day, zone: "Asia/Tehran" })).summary
        .salesUsd,
    ).toBe(10);
    db.exec("DELETE FROM billing_payments WHERE id='boundary'");
  });
  it("deduplicates internal alerts and enforces their revision", async () => {
    const { operationalIssues, manageAlert } = await import("./operations");
    const db = state.sqlite!;
    db.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits) VALUES ('stuck','o','nextpay','verified',1000)",
    );
    const command = {
      id: "payment:stuck",
      version: null,
      action: "snooze",
      reason: "test alert",
    };
    expect(
      (await operationalIssues()).filter((i) => i.id === command.id),
    ).toHaveLength(1);
    await manageAlert("owner", command);
    await expect(manageAlert("owner", command)).rejects.toThrow();
    expect(
      (await operationalIssues()).find((i) => i.id === command.id)?.until,
    ).toBeTruthy();
    expect(
      (await operationalIssues(new Date(Date.now() + 90000000))).find(
        (i) => i.id === command.id,
      )?.until,
    ).toBeNull();
    db.exec("DELETE FROM billing_payments WHERE id='stuck'");
  });
  it("exports filtered system usage beyond the visible page", async () => {
    state.sqlite!.exec(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<502) INSERT INTO billing_usage(id,organization_id,user_id,feature,provider,raw_cost_micros,charged_credits,balance_after,created_at) SELECT 'run'||i,'o','system','scheduled','fixture',0,1,100,'2026-12-09' FROM n;`,
    );
    const range = { from: "2026-12-09", to: "2026-12-09" };
    const { billingUsageCsv, matchesUsage } =
      await import("@/shared/adminUsage");
    expect((await getAdminBillingOverview(range)).usage).toHaveLength(500);
    const full = await getAdminBillingOverview(range, true);
    expect(full.actorCounts.system).toBe(full.usageCount);
    expect(
      billingUsageCsv(
        full.usage.filter((row) => matchesUsage(row, "سیستم")),
      ).split("\r\n"),
    ).toHaveLength(503);
  });

  it("filters across pages, escapes wildcards and isolates member history", async () => {
    const { walletHistory, usagePage } = await import("./ledger-query");
    const db = state.sqlite!;
    db.exec(
      "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<503) INSERT INTO billing_usage(id,organization_id,user_id,feature,provider,raw_cost_micros,charged_credits,balance_after,created_at) SELECT 'entry'||i,'o','system','scheduled','fixture',0,1,100,'2026-12-10' FROM n",
    );
    const range = { from: "2026-12-10", to: "2026-12-10" };
    expect(
      (await usagePage({ range, search: "entry501", page: 0 })).total,
    ).toBe(1);
    expect((await usagePage({ range, search: "%", page: 0 })).total).toBe(0);
    expect(
      (await usagePage({ range, search: "سیستم", page: 20 })).items,
    ).toHaveLength(3);
    expect(
      await walletHistory({
        org: "o",
        actor: "other",
        owner: false,
        days: 9000,
      }),
    ).toEqual([]);
    const args = {
      org: "o",
      actor: "u",
      owner: true,
      days: 9000,
      page: 0,
      search: "entry",
    };
    const first = await walletHistory(args),
      second = await walletHistory({ ...args, cursor: first[24] });
    expect(second[0].id).toBe(first[25].id);
    expect(
      new Set([...first.slice(0, 25), ...second.slice(0, 25)].map((x) => x.id))
        .size,
    ).toBe(50);
    db.exec("DELETE FROM billing_usage WHERE id LIKE 'entry%'");
  });
  it("attributes money to settlement and keeps unknown history explicit", async () => {
    const day = (from: string) => getAdminBillingOverview({ from, to: from });
    expect((await day("2026-12-03")).summary.salesUsd).toBe(0);
    const settled = await day("2026-12-04");
    expect(settled.report.paidIrt).toBe(250000);
    expect(settled.payments[0]).toMatchObject({
      amountCredits: 10000,
      balanceAfter: 14000,
    });
    state.sqlite!.exec(
      "INSERT INTO billing_payments(id,organization_id,provider,status,amount_credits,created_at) VALUES ('legacy','o','nextpay','credited',1000,'2026-12-03')",
    );
    expect((await day("2026-12-03")).summary).toMatchObject({
      salesUsd: 0,
      undated: 1,
      undatedCredits: 1000,
    });
    state.sqlite!.exec("DELETE FROM billing_payments WHERE id='legacy'");
  });
}
