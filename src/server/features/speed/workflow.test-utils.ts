import type * as UrlPolicy from "@/server/lib/audit/url-policy";
import type * as StorageModule from "./storage";
import type * as JobsModule from "./jobs";
import type * as RunnerModule from "./runner";
import type * as ReportModule from "./report";
import type * as ActionsModule from "./actions";
import type * as ProviderModule from "./provider";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
const client = createClient({ url: "file::memory:" });
const db = drizzle(client);
const fetchMock = vi.fn<typeof fetch>();
const probe = vi.hoisted(() => vi.fn());
vi.mock("./directProbe", () => ({ measureResponse: probe }));
const rows = vi.fn();
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/server/features/accountAccess", () => ({
  readRestrictions: async () => [],
}));
vi.mock("@/server/lib/posthog", () => ({
  captureServerEvent: async () => undefined,
}));
vi.mock("@/server/features/content/pillarSearchConsole", () => ({
  projectSearch: async () => ({ status: "connected", fetchRows: rows }),
}));
vi.mock("@/server/features/sam/automationJournal", () => ({
  policyFor: async () => ({ mode: "shadow" }),
}));
vi.mock("@/server/lib/audit/url-policy", async (importOriginal) => ({
  ...(await importOriginal<typeof UrlPolicy>()),
  normalizeAndValidateStartUrl: async (url: string) => url,
}));
vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "1.1.1.1" }],
}));
let store: typeof StorageModule,
  jobs: typeof JobsModule,
  runner: typeof RunnerModule,
  api: typeof ReportModule,
  actions: typeof ActionsModule,
  provider: typeof ProviderModule;
let scope: StorageModule.Scope;
const now = Date.parse("2026-12-04T10:00Z");
const user = {
  userId: "u",
  userEmail: "u@example.org",
  organizationId: "org",
  projectId: "p",
};

const show = () => api.report({ projectId: "p" }, user, true);
beforeAll(async () => {
  vi.doMock("@/db", () => ({ db }));
  vi.doMock("@/db/runBatch", () => ({
    runBatch: async (fn: (tx: typeof db) => Promise<unknown>[]) => {
      for (const task of fn(db)) await task;
    },
  }));
  await client.executeMultiple(schemaSql);
  store = await import("./storage");
  jobs = await import("./jobs");
  runner = await import("./runner");
  api = await import("./report");
  actions = await import("./actions");
  provider = await import("./provider");
}, 60000);
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("CRUX_API_KEY", "test-only-crux");
  vi.stubEnv("PSI_API_KEY", "test-only-psi");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  probe.mockReset();
  await client.executeMultiple(`DELETE FROM project_context_sections;DELETE FROM admin_locks;DELETE FROM billing_usage;DELETE FROM spend_holds;DELETE FROM spend_caps;DELETE FROM gsc_connections;DELETE FROM project_key_pages;DELETE FROM audits;DELETE FROM audit_pages;DELETE FROM audit_lighthouse_results;
 DELETE FROM billing_customer_status;INSERT INTO billing_customer_status(organization_id,credit_balance) VALUES('org',30);UPDATE projects SET domain='example.org',archived_at=NULL WHERE id='p';UPDATE member SET role='owner';`);
  scope = await store.scopeFor("p");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
afterAll(() => client.close());

export {
  client,
  fetchMock,
  probe,
  rows,
  store,
  jobs,
  runner,
  api,
  actions,
  provider,
  scope,
  now,
  user,
  show,
};
import { expect } from "vitest";
import type { SlowSummary } from "@/shared/speed/summary";
const schemaSql = `
 CREATE TABLE project_context_sections(project_id TEXT,key TEXT,title TEXT,content TEXT,updated_at TEXT,updated_by TEXT,PRIMARY KEY(project_id,key));
 CREATE TABLE admin_locks(target TEXT PRIMARY KEY,stamp TEXT NOT NULL);
 CREATE TABLE projects(id TEXT PRIMARY KEY,organization_id TEXT,domain TEXT,archived_at TEXT);
 CREATE TABLE member(user_id TEXT,organization_id TEXT,role TEXT);
 CREATE TABLE user(id TEXT,email TEXT);
 CREATE TABLE gsc_connections(id TEXT,project_id TEXT,site_url TEXT,gsc_account_id TEXT,connected_by_user_id TEXT);
 CREATE TABLE project_key_pages(project_id TEXT,url TEXT);
 CREATE TABLE audits(id TEXT,project_id TEXT,started_at TEXT,status TEXT);
 CREATE TABLE audit_pages(id TEXT,audit_id TEXT,url TEXT,status_code INTEGER,redirect_url TEXT,robots_meta TEXT);
 CREATE TABLE audit_lighthouse_results(page_id TEXT,audit_id TEXT,strategy TEXT,performance_score INTEGER,lcp_ms REAL,cls REAL,r2_key TEXT,error_message TEXT);
 CREATE TABLE billing_customer_status(organization_id TEXT PRIMARY KEY,is_paying INTEGER,paid_plan_id TEXT,paid_plan_status TEXT,opening_credits INTEGER,credit_balance INTEGER,customer_json TEXT,synced_at TEXT,created_at TEXT,updated_at TEXT);
 CREATE TABLE billing_usage(id TEXT PRIMARY KEY,organization_id TEXT,user_id TEXT,project_id TEXT,feature TEXT,provider TEXT,tariff TEXT,device TEXT,estimated_credits INTEGER,raw_cost_micros INTEGER,charged_credits INTEGER,balance_after INTEGER,created_at TEXT);
 CREATE TABLE spend_holds(id TEXT PRIMARY KEY,org TEXT,actor TEXT,project TEXT,amount INTEGER,expires TEXT);
 CREATE TABLE spend_caps(id TEXT,org TEXT,scope TEXT,subject TEXT,amount INTEGER);
 INSERT INTO projects VALUES ('p','org','example.org',NULL),('other','org','other.org',NULL);
 INSERT INTO user VALUES ('u','u@example.org');
 INSERT INTO member VALUES ('u','org','owner');
 `;
export async function verifyCruxReport(summary: SlowSummary) {
  const { summaryHtml } = await import("./summaryHtml");
  expect(summaryHtml(summary)).toContain("۴٬۰۰۰");
  const { finalDocument, section } = await import("../reports/finalDocument");
  const { snapshotView } = await import("../reports/snapshotView");
  const { html } = finalDocument(
    "example.org",
    new Date(now).toISOString(),
    [
      section(
        "سرعت سایت و تجربهٔ کاربر",
        summary.quality,
        "بررسی تجربهٔ کاربران",
      ),
    ],
    summary,
  );
  const view = snapshotView(html);
  expect(view).toContain('class="field-data"');
  expect(view).toContain("در ۷۵٪ بارگذاری‌ها");
  expect(view).not.toContain("صدک");
  expect(view).toContain("۴٬۰۰۰");
  expect(view).not.toContain("test-only-crux");
}
