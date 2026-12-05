import { readdirSync, readFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { afterAll, expect, it, vi } from "vitest";

// Use the actual migrated schema, repository, rank client and read model.
// Only the external Google SERP provider and hosting runtime are simulated.
const jobs = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock("@vercel/functions", () => ({
  waitUntil: (job: Promise<unknown>) => jobs.push(job),
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/db/provider", () => ({ getDatabaseProvider: () => "d1" }));
vi.mock("@/db/pg/client", () => ({ pgDb: {} }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) =>
    name === "DATAFORSEO_API_KEY" ? "fixture" : undefined,
  getRequiredEnvValue: async () => "fixture",
  isHostedServerAuthMode: async () => false,
}));
const sqlite = createClient({ url: "file::memory:" });
const db = drizzle(sqlite);
vi.doMock("@/db/d1/client", () => ({ d1Db: db }));

afterAll(() => {
  sqlite.close();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("registers an Iranian domain, deduplicates words, checks Google and reads saved device results", async () => {
  for (const migration of readdirSync("drizzle")
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    await sqlite.executeMultiple(readFileSync("drizzle/" + migration, "utf8"));
  }
  await sqlite.executeMultiple(
    "PRAGMA foreign_keys=OFF; INSERT INTO projects(id,name,organization_id) VALUES ('p','example','org');",
  );
  vi.stubEnv("VERCEL", "1");
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    expect(String(url)).toContain("/serp/google/organic/live/advanced");
    const [{ device, language_code, location_code }] = JSON.parse(
      String(init.body),
    );
    expect(language_code).toBe("fa");
    expect(location_code).toBe(2364);
    return Response.json({
      status_code: 20000,
      tasks: [
        {
          status_code: 20000,
          cost: 0.002,
          path: ["v3", "serp", "google", "organic", "live", "advanced"],
          result: [
            {
              items: [
                {
                  type: "organic",
                  domain:
                    device === "mobile" ? "example.com" : "another.example",
                  rank_group: 3,
                  rank_absolute: 5,
                  url:
                    device === "mobile"
                      ? "https://example.com/roof"
                      : "https://another.example/roof",
                },
              ],
            },
          ],
        },
      ],
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  const { RankTrackingService: service } =
    await import("./RankTrackingService");
  const config = await service.createConfig({
    projectId: "p",
    domain: "example.com",
    projectMarket: { locationCode: 2364, languageCode: "fa" },
    devices: "both",
    serpDepth: 10,
    scheduleInterval: "manual",
  });
  const result = await service.addKeywords(
    config.id,
    "p",
    ["روف گاردن", "روف گاردن"],
    { kind: "direct_user_action" },
  );
  expect(result.added).toBe(1);
  const start = await service.triggerCheck({
    configId: config.id,
    projectId: "p",
    billingCustomer: {
      organizationId: "org",
      userId: "u",
      userEmail: "a@example.com",
    },
    keywordIds: result.addedIds,
  });
  expect(start.ok).toBe(true);
  await Promise.all(jobs);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(await service.getLatestRun(config.id, "p")).toMatchObject({
    status: "completed",
    keywordsChecked: 1,
    errorMessage: null,
  });
  const tracker = await service.getTracker(config.id, "p");
  expect(tracker.results.rows).toEqual([
    expect.objectContaining({
      keyword: "روف گاردن",
      mobile: expect.objectContaining({
        position: 3,
        rankingUrl: "https://example.com/roof",
      }),
      desktop: expect.objectContaining({
        position: null,
        checkedAt: expect.any(String),
      }),
    }),
  ]);
});
