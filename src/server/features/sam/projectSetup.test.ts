import { it, expect, vi } from "vitest";
import { runProjectSetup } from "./runProjectSetup";
import { reviewEvidence } from "./reviewEvidence";
const spy = vi.hoisted(() => ({ save: vi.fn(), read: vi.fn() }));
vi.mock("@/db", () => ({ db: { insert: () => ({ values: spy.save }) } }));
vi.mock("@/db/schema", () => ({ projectKeyPages: { id: "id" } }));
vi.mock(
  "@/server/features/project-context/services/ProjectContextService",
  () => ({
    ProjectContextService: {
      getProjectContext: async () => ({
        keyPages: [{ url: "https://site.test" }],
        competitors: [],
      }),
    },
  }),
);
vi.mock("@/server/features/content/pillarSearchConsole", () => ({
  projectSearch: async () => ({
    status: "disconnected",
    fetchRows: async () => null,
  }),
}));
vi.mock("@/server/billing/subscription", () => ({
  checkUsageCreditsDepleted: async () => ({
    depleted: false,
    monthlyRemaining: 500,
  }),
  trackUsageCreditSpend: async () => {},
}));
vi.mock("@/server/lib/scrape", () => ({
  discoverSiteUrls: async () => ({
    urls: ["https://site.test/", "https://site.test/a/"],
  }),
  readSetupPage: async (url: string) => ({
    page: { url, title: "example", text: "A".repeat(90) },
    trace: { url, finalUrl: url, status: 200, ms: 1, reason: "ok" },
  }),
  readPages: spy.read,
}));
vi.mock("ai", () => ({
  generateText: async () => ({
    finishReason: "stop",
    text: JSON.stringify({
      pages: [
        { id: 0, role: "hub" },
        { id: 1, role: "money" },
      ],
    }),
    providerMetadata: { openai: { costUsd: 0.003 } },
  }),
}));
const customer = {
  userEmail: "a@example.org",
  userId: "test",
  organizationId: "test",
};
const config = {
  projectId: "test",
  customer,
  domain: "site.test",
  beforeCall: async () => {},
};
it("suggests pages without writes when off, preserves existing key pages and reports missing GSC", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test");
  try {
    spy.read.mockImplementation(async ([url]: string[]) => ({
      pages: [{ url, title: "example", text: "A".repeat(90) }],
    }));
    spy.save.mockReturnValue({
      onConflictDoNothing: () => ({ returning: async () => [{ id: "test" }] }),
    });
    await runProjectSetup({ ...config, used: [], canSave: async () => false });
    expect(spy.save).not.toHaveBeenCalled();
    const result = await runProjectSetup({
      ...config,
      used: [],
      canSave: async () => true,
    });
    expect(result.status).toBe("partial");
    expect(result.report).toContain("سرچ کنسول");
    expect(spy.save).toHaveBeenCalledWith([
      expect.objectContaining({ url: "https://site.test/a/", role: "money" }),
    ]);
  } finally {
    vi.unstubAllEnvs();
  }
});
it.skipIf(process.env.SEO_SKILLS_API_TEST !== "1")(
  "checks real competitor discovery on public pages without writing to project storage",
  async () => {
    spy.read.mockImplementation(async ([url]: string[]) => ({
      pages: [
        {
          url,
          title: "طراحی و اجرای روف گاردن تهران",
          text: "طراحی و اجرای بام سبز",
        },
      ],
    }));
    const result = await reviewEvidence({
      name: "competitive-landscape",
      customer,
      owner: {
        domain: "chekadbam.com",
        locationCode: 2364,
        languageCode: "fa",
      },
      competitors: [],
      used: [],
      failures: new Set(),
      beforeCall: async () => {},
    });
    if (!result?.candidates) throw Error("No search results");
    console.log(
      result.candidates.map((c) => new URL(c.url).hostname).slice(0, 6),
    );
    expect(result.candidates.length).toBeGreaterThan(0);
  },
  55000,
);
