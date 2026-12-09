import { expect, it, vi } from "vitest";
import type { EnsuredProject } from "@/middleware/ensure-user/types";

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("ai", () => ({
  generateText: generate,
  stepCountIs: () => undefined,
  tool: vi.fn(),
}));
vi.mock("@/server/lib/text-model", () => ({
  getTextModel: async () => ({ provider: "apinex", model: () => "test-model" }),
}));
vi.mock("@/server/lib/openrouter-cost", () => ({ textModelCostUsd: vi.fn() }));
vi.mock("@/server/billing/subscription", () => ({
  checkUsageCreditsDepleted: async () => ({
    depleted: false,
    monthlyRemaining: 100,
  }),
  trackUsageCreditSpend: vi.fn(),
}));
vi.mock(
  "@/server/features/project-context/services/ProjectContextService",
  () => ({
    ProjectContextService: {
      getProjectContext: async () => ({}),
      renderProjectContextMarkdown: () => "اطلاعات پروژهٔ آزمایشی",
    },
  }),
);
vi.mock("./SamSessionRepository", () => ({
  SamSessionRepository: {
    getActiveSession: async () => ({ projectId: "project", title: "نوشتن" }),
    claimTurn: async () => true,
    releaseTurn: vi.fn(),
    touch: vi.fn(),
  },
}));
vi.mock("./SamMessageRepository", () => ({
  SamMessageRepository: {
    list: async () => [],
    append: async (_id: string, role: string, content: string) => ({
      role,
      content,
    }),
  },
}));
vi.mock("./samChatTools", () => ({ buildSamMcpTools: vi.fn() }));
vi.mock("@/server/features/wordpress/WordPressService", () => ({
  createWordPressDraft: vi.fn(),
  listWordPressPages: vi.fn(),
}));
import { sendVercelSamMessage } from "./VercelSamService";

it.each(["guide", "service"] as const)(
  "sends the bundled SEO skills and selected %s profile in the actual model request",
  async (profile) => {
    generate.mockResolvedValue({
      text: "<p>پیش‌نویس</p>",
      response: { modelId: "test-model" },
      finishReason: "stop",
    });
    const result = await sendVercelSamMessage(
      "test-session",
      "عنوان و شواهد",
      {
        project: { id: "project" } as EnsuredProject,
        userId: "u",
        userEmail: "u@example.test",
        organizationId: "org",
        role: "owner",
      },
      true,
      profile,
    );
    const request = generate.mock.lastCall?.[0];
    expect(request.system).toContain(`Selected writing profile: ${profile}`);
    expect(request.system).toContain("اطلاعات پروژهٔ آزمایشی");
    expect(request.tools).toBeUndefined();
    expect(result.generation).toEqual({
      skills: [
        "keyword-research",
        "keyword-clustering",
        "seo-audit",
        "seo-content",
      ],
    });
    for (const name of result.generation.skills ?? [])
      expect(request.system).toContain(`<skill name="${name}">`);
    expect(request.messages.at(-1)).toEqual({
      role: "user",
      content: "عنوان و شواهد",
    });
  },
);
