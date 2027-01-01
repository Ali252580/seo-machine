import { z } from "zod";
import { sort as sortCopy } from "remeda";
import { readdirSync, readFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

// Use the actual migrated schema, repository, rank client and read model.
// Only the external Google SERP provider and hosting runtime are simulated.
const jobs = vi.hoisted(() => [] as Promise<unknown>[]);
const providerEnv = vi.hoisted(() => ({ keyName: "" }));
vi.mock("@vercel/functions", () => ({
  waitUntil: (job: Promise<unknown>) => jobs.push(job),
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/db/provider", () => ({ getDatabaseProvider: () => "d1" }));
vi.mock("@/db/pg/client", () => ({ pgDb: {} }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) =>
    name === providerEnv.keyName ? "fixture" : undefined,
  getRequiredEnvValue: async () => "fixture",
  isHostedServerAuthMode: async () => false,
}));
const sqlite = createClient({ url: "file::memory:" });
const db = drizzle(sqlite);
vi.doMock("@/db/d1/client", () => ({ getD1Db: () => db }));

afterAll(() => {
  sqlite.close();
});
afterEach(() => {
  jobs.length = 0;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

beforeAll(async () => {
  for (const migration of sortCopy(
    readdirSync("drizzle").filter((name) => name.endsWith(".sql")),
    (a, b) => a.localeCompare(b),
  )) {
    await sqlite.executeMultiple(readFileSync("drizzle/" + migration, "utf8"));
  }
  await sqlite.execute("PRAGMA foreign_keys=OFF");
});

it.each(["DATAFORSEO_API_KEY", "SERPAPI_API_KEY"])(
  "checks and saves both devices for Iran with only %s",
  async (keyName) => {
    providerEnv.keyName = keyName;
    const projectId = keyName;
    await sqlite.execute({
      sql: "INSERT INTO projects(id,name,organization_id) VALUES (?,'example','org')",
      args: [projectId],
    });
    vi.stubEnv("VERCEL", "1");
    const fetchMock = vi.fn(async (url: string | URL, init: RequestInit) => {
      if (keyName === "SERPAPI_API_KEY") {
        const request = new URL(url);
        expect(request.origin + request.pathname).toBe(
          "https://serpapi.com/search.json",
        );
        expect(request.searchParams.get("gl")).toBe("ir");
        expect(request.searchParams.get("hl")).toBe("fa");
        expect(request.searchParams.get("lat")).toBe("35.69439");
        expect(request.searchParams.get("lon")).toBe("51.42151");
        expect(request.searchParams.has("location")).toBe(false);
        const device = request.searchParams.get("device");
        return Response.json({
          search_metadata: { status: "Success" },
          // A verified absence on desktop requires the full requested depth.
          organic_results: Array.from({ length: 10 }, (_, index) => ({
            position: index + 1,
            link:
              device === "mobile" && index === 2
                ? "https://example.com/roof"
                : "https://another.example/roof/" + index,
          })),
        });
      }
      expect(String(url)).toContain("/serp/google/organic/live/advanced");
      if (typeof init.body !== "string")
        throw new Error("Missing request body");
      const [{ device, language_code, location_name, location_code }] = z
        .array(
          z.object({
            device: z.string(),
            language_code: z.string(),
            location_name: z.string(),
            location_code: z.unknown().optional(),
          }),
        )
        .parse(JSON.parse(init.body));
      expect(language_code).toBe("fa");
      expect(location_name).toBe("Tehran,Tehran Province,Iran");
      expect(location_code).toBeUndefined();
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
      projectId,
      domain: "example.com",
      projectMarket: { locationCode: 2364, languageCode: "fa" },
      devices: "both",
      serpDepth: 10,
      scheduleInterval: "manual",
    });
    expect(config).toMatchObject({
      locationCode: 2364,
      locationName: "Tehran,Tehran Province,Iran",
      languageCode: "fa",
    });
    const result = await service.addKeywords(
      config.id,
      projectId,
      ["روف گاردن", "روف گاردن"],
      { kind: "direct_user_action" },
    );
    expect(result.added).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
    const start = await service.triggerCheck({
      configId: config.id,
      projectId,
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
    expect(await service.getLatestRun(config.id, projectId)).toMatchObject({
      // The DataForSEO fixture returns only one non-matching desktop row.
      status: keyName === "DATAFORSEO_API_KEY" ? "partial" : "completed",
      keywordsChecked: keyName === "DATAFORSEO_API_KEY" ? 0 : 1,
      errorMessage: null,
    });
    const tracker = await service.getTracker(config.id, projectId);
    // A rival added later can still be found in the results already fetched.
    await sqlite.execute({
      sql: "INSERT INTO project_competitors(id,project_id,domain,updated_by) VALUES (?,?,'another.example','user')",
      args: [projectId, projectId],
    });
    const { articleRivals, reportRankNotes } =
      await import("./competitionReport");
    const notes = await articleRivals(projectId, "روف گاردن", "example.com");
    expect(notes.join(" ")).toContain("another.example");
    expect(
      await articleRivals(projectId, "روف گاردن", "unrelated.test"),
    ).toEqual([]);
    const date = new Date().toISOString().slice(0, 10);
    const saved = await reportRankNotes(
      projectId,
      "sc-domain:example.com",
      true,
      {
        current: {
          startDate: date,
          endDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        },
        previous: {
          startDate: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
        },
      },
      [
        {
          keys: ["روف گاردن", "https://example.com/roof"],
          clicks: 12,
          impressions: 82,
          ctr: 0.146,
          position: 3,
        },
      ],
    );
    expect(saved).toHaveLength(2);
    expect(saved.join(" ")).toContain("۱۲ کلیک");
    expect(saved.join(" ")).toContain("another.example");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(tracker.results.rows).toMatchObject([
      {
        keyword: "روف گاردن",
        mobile: {
          position: 3,
          rankingUrl: "https://example.com/roof",
        },
        desktop: {
          position: null,
          checkedAt: expect.any(String) as unknown,
        },
      },
    ]);
  },
  30_000,
);
