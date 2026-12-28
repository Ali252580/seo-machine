import { it, expect, vi } from "vitest";
import { skillRunSchema } from "@/shared/automaticSkills";
import { runProjectSetup } from "./runProjectSetup";
const mocks = vi.hoisted(() => ({
  generateText: vi.fn(),
  trackUsageCreditSpend: vi.fn(),
  getTextModel: vi.fn(),
}));
vi.mock("ai", () => mocks);
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/db/schema", () => ({ projectKeyPages: {} }));
vi.mock(
  "@/server/features/project-context/services/ProjectContextService",
  () => ({
    ProjectContextService: {
      getProjectContext: async () => ({ keyPages: [], competitors: [] }),
    },
  }),
);
vi.mock("@/server/features/project-context/services/contextUpdateOps", () => ({
  normalizeKeyPageUrl: vi.fn(),
}));
vi.mock("@/server/features/content/pillarSearchConsole", () => ({
  projectSearch: async () => ({
    status: "connected",
    fetchRows: async () =>
      Array.from({ length: 16 }, (_, i) => ({
        keys: ["https://8.8.8.8/service-" + i],
      })),
  }),
}));
vi.mock("@/server/billing/subscription", () => mocks);
vi.mock("@/server/lib/text-model", () => mocks);
vi.mock("@/server/lib/openrouter-cost", () => ({ textModelCostUsd: vi.fn() }));
vi.mock("@/server/lib/clusterSiteIndex", () => ({
  clusterSiteIndex: async () => ({ urls: [] }),
}));
it("retains all 16 HTTP failures in the persisted report without a model call or debit", async () => {
  const used: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 403 })),
  );
  try {
    const result = await runProjectSetup({
      projectId: "p",
      domain: "8.8.8.8",
      customer: {
        organizationId: "o",
        userEmail: "a@example.org",
        userId: "u",
      },
      used,
      beforeCall: async () => {},
      canSave: async () => true,
    });
    const stored = skillRunSchema.parse(
      JSON.parse(
        JSON.stringify({
          ...result,
          name: "seo-project-setup",
          tools: used,
          updatedAt: new Date().toISOString(),
        }),
      ),
    );
    expect(stored.status).toBe("partial");
    expect(stored.diagnostics).toHaveLength(16);
    expect(stored.diagnostics?.every((d) => d.status === 403)).toBe(true);
    expect(mocks.generateText).not.toHaveBeenCalled();
    expect(mocks.trackUsageCreditSpend).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("explains insufficient credits separately from a successful read", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          "<main><h1>Title</h1><p>" + "a".repeat(90) + "</p></main>",
        ),
    ),
  );
  try {
    const result = await runProjectSetup({
      projectId: "p",
      domain: "8.8.8.8",
      customer: {
        organizationId: "o",
        userEmail: "a@example.org",
        userId: "u",
      },
      used: [],
      beforeCall: async () => {
        throw new Error("INSUFFICIENT_CREDITS");
      },
      canSave: async () => true,
    });
    expect(result.report).toContain("اعتبار سازمان");
    expect(result.diagnostics?.filter((d) => d.status === 200)).toHaveLength(
      16,
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
