import type { DatabaseSync } from "node:sqlite";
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
    db: drizzle(async (query, params) => {
      state.select();
      const statement = sqlite.prepare(query);
      statement.setReturnArrays(true);
      return { rows: statement.all(...params) };
    }),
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
