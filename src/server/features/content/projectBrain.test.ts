vi.mock("./siteIntake", () => ({ analyzeSite: vi.fn() }));
import { AppError } from "@/server/lib/errors";
import type * as BrainService from "./projectBrain";
import { readFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { it, expect, vi, beforeAll, afterAll } from "vitest";
import { compress, dimensions } from "./semanticIndex";
import { brainEvidence } from "./brainContext";
import { weeklyBrain } from "../sam/weeklyBrain";
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("./keywordPillar", () => ({
  inspectClusterBatch: async (pages: unknown[]) => pages,
}));
const state = vi.hoisted(() => ({
  urls: ["https://example.ir/راهنمای-کاشت/", "https://unrelated.ir/never/"],
  domain: "example.ir",
}));
vi.mock("@/server/features/projects/repositories/ProjectRepository", () => ({
  ProjectRepository: {
    getProjectForOrganization: async () => ({ domain: state.domain }),
  },
}));
vi.mock("./projectSiteIndex", () => ({
  projectSiteIndex: async () => ({ urls: state.urls }),
}));
vi.mock("@/server/features/keywords/services/research/saved-keywords", () => ({
  getSavedKeywords: async () => ({
    rows: [
      { keyword: "آبیاری", projectId: "one" },
      { keyword: "تأسیسات", projectId: "two" },
    ],
  }),
}));
vi.mock("./embedProject", () => ({
  embedProject: vi.fn(async (inputs: string[]) => ({
    tokens: 80,
    credits: 1,
    costUsd: 0.0000016,
    vectors: new Map(
      inputs.map((text) => [
        text,
        compress(Array.from({ length: dimensions }, () => 1)),
      ]),
    ),
  })),
}));
const client = createClient({ url: "file::memory:" });
let service: typeof BrainService;
beforeAll(async () => {
  vi.doMock("@/db", () => ({ db: drizzle(client) }));
  await client.executeMultiple(
    [
      "CREATE TABLE projects (id text PRIMARY KEY);",
      "INSERT INTO projects (id) VALUES ('one'),('two');",
      ...readFileSync("drizzle/0042_project_memory.sql", "utf8")
        .split("--> statement-breakpoint")
        .filter((s) => !s.includes("DROP TABLE")),
    ].join("\n"),
  );
  service = await import("./projectBrain");
});
afterAll(() => client.close());
const customer = {
  projectId: "one",
  organizationId: "org",
  userId: "u",
  userEmail: "a@example.org",
};
const domain = "example.ir";
it("persists reusable vectors only in the active project, rejects stale saves and preserves prior data", async () => {
  const { embedProject } = await import("./embedProject");
  const result = await service.updateBrain(
    customer,
    domain,
    "آبیاری = آبدهی",
    "",
    "index",
  );
  expect(result).toMatchObject({
    pages: 1,
    keywords: 1,
    indexed: 2,
    credits: 1,
    runs: 1,
  });
  expect(await service.readBrain("two", domain)).toBeUndefined();
  expect(await service.readBrain("one", "unrelated.ir")).toBeUndefined();
  const index = await service.readBrain("one", domain);
  expect(index?.docs.some((d) => d.title === "تأسیسات")).toBe(false);
  expect(brainEvidence(index, "آبیاری").pages[0].semantic).toBe(true);
  expect(brainEvidence(index, "آبدهی").aliases).toContain("آبیاری");
  await expect(
    service.updateBrain(customer, domain, "", "", "rules"),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  const again = await service.updateBrain(
    customer,
    domain,
    result.rules,
    result.updated,
    "index",
  );
  expect(again.runs).toBe(1);
  expect(embedProject).toHaveBeenCalledTimes(1);
  const page = "https://example.ir/راهنمای-کاشت/";
  const items = weeklyBrain(
    index,
    {
      sources: { gsc: "connected", ga4: "connected", rank: "connected" },
      gscRows: [
        {
          query: "آبیاری",
          page,
          clicks: 10,
          impressions: 100,
          ctr: 0.1,
          position: 5,
        },
      ],
      joinedRows: [
        {
          page,
          clicks: 10,
          impressions: 100,
          position: 5,
          score: 1,
          sessions: 0,
          keyEvents: 0,
          hasAnalytics: false,
        },
      ],
      rankRows: [{ keyword: "آبیاری", page, current: 2, previous: 4 }],
    },
    [page, "https://other.ir/x"].map((url) => ({
      id: "a",
      page: url,
      title: "آبیاری",
      action: "",
      skill: "seo-coach",
      evidence: "",
    })),
  );
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    analytics: null,
    relatedPages: [],
    rank: [{ current: 2 }],
    queries: [{ position: 5 }],
  });
  await service.updateBrain(customer, domain, "", again.updated, "clear");
  expect(await service.readBrain("one", domain)).toBeUndefined();
});
it("indexes a new project in bounded batches and skips repeat initialization", async () => {
  const { embedProject } = await import("./embedProject");
  vi.mocked(embedProject).mockClear();
  const jobs: Promise<void>[] = [];
  const target = { ...customer, projectId: "two" };
  const oldUrls = state.urls;
  state.urls = Array.from(
    { length: 450 },
    (_, i) => "https://example.ir/topic-" + i,
  );
  try {
    await service.initializeBrain(target, domain, (job) => jobs.push(job));
    await Promise.all(jobs);
    const index = await service.readBrain("two", domain);
    expect(service.overview(index)).toMatchObject({
      indexed: 451,
      runs: 2,
      credits: 2,
    });
    expect(await service.brainSetupStatus("two", domain)).toBeNull();
    await service.initializeBrain(target, domain, (job) => jobs.push(job));
    await Promise.all(jobs);
    expect(embedProject).toHaveBeenCalledTimes(2);
    expect(await service.readBrain("one", domain)).toBeUndefined();
  } finally {
    state.urls = oldUrls;
    await client.execute(
      "DELETE FROM project_context_sections WHERE project_id='two'",
    );
  }
});

it("keeps the project usable on provider failure and releases the lock for retry", async () => {
  const { embedProject } = await import("./embedProject");
  vi.mocked(embedProject).mockRejectedValueOnce(
    new AppError("OPENAI_SEARCH_QUOTA"),
  );
  const jobs: Promise<void>[] = [];
  await service.initializeBrain(customer, domain, (job) => jobs.push(job));
  await Promise.all(jobs);
  expect(await service.readBrain("one", domain)).toBeUndefined();
  expect(await service.brainSetupStatus("one", domain)).toBe(
    "OPENAI_SEARCH_QUOTA",
  );
  expect(await service.brainSetupStatus("one", "other.ir")).toBeNull();
  const saved = await service.updateBrain(customer, domain, "", "", "index");
  expect(saved.indexed).toBe(2);
  expect(await service.brainSetupStatus("one", domain)).toBeNull();
  await service.updateBrain(customer, domain, "", saved.updated, "clear");
});
