import { expect, it, vi } from "vitest";
import type { EnsuredProject } from "@/middleware/ensure-user/types";

const { generate, getModel } = vi.hoisted(() => ({
  generate: vi.fn(),
  getModel: vi.fn(),
}));
vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateText: generate,
  stepCountIs: () => undefined,
  tool: vi.fn(),
}));
vi.mock("@/server/lib/text-model", () => ({
  getTextModel: getModel,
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

it.each([
  { profile: "guide", provider: "openai", budget: 8_000 },
  { profile: "service", provider: "apinex", budget: 6_000 },
] as const)(
  "sends the bundled SEO skills and the $profile profile to $provider",
  async ({ profile, provider, budget }) => {
    getModel.mockResolvedValue({ provider, model: () => "test-model" });
    generate.mockClear().mockResolvedValue({
      text: "<h2>موضوع</h2><p>پیش‌نویس</p>",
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
    expect(getModel).toHaveBeenLastCalledWith({ article: true });
    expect(request.maxOutputTokens).toBe(budget);
    expect(request.system).toContain(`Selected writing profile: ${profile}`);
    expect(request.system).toContain("اطلاعات پروژهٔ آزمایشی");
    expect(request.tools).toBeUndefined();
    expect(result.generation).toEqual({
      skills: [
        "keyword-research",
        "keyword-clustering",
        "seo-audit",
        "seo-content",
        "internal-link-architecture",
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

const plumbingPlan = JSON.stringify({
  opening: "رفع نشتی و اجرای لوله‌کشی در غرب تهران",
  sections: [
    {
      heading: "رفع نشتی لولهٔ آب",
      points: ["محل نشتی پیش از تعمیر بررسی می‌شود."],
    },
    {
      heading: "این صفحه برای چه جست‌وجویی ساخته شده است؟",
      points: ["یادداشت سئو"],
    },
    { heading: "برای تماس چه اطلاعاتی آماده باشد؟", points: ["متن بی‌ربط"] },
  ],
});

it.each([
  {
    title: "writes from a filtered private plan",
    article:
      "<h2>رفع نشتی لولهٔ آب</h2><p>در بازدید محل نشتی بررسی می‌شود و هزینهٔ کار پیش از شروع اعلام می‌شود.</p>",
    rejected: false,
  },
  {
    title: "rejects a draft that still shows a contact checklist heading",
    article:
      "<h2>برای تماس چه اطلاعاتی آماده باشد؟</h2><p>نشانه‌ها را توصیف کنید.</p>",
    rejected: true,
  },
])("$title", async ({ article, rejected }) => {
  getModel.mockResolvedValue({
    provider: "openai",
    model: () => "test-model",
  });
  const turn = (text: string) => ({ text, finishReason: "stop" });
  generate
    .mockClear()
    .mockResolvedValueOnce(turn(plumbingPlan))
    .mockResolvedValueOnce(turn(article));

  const result = sendVercelSamMessage(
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
    "service",
  );

  if (rejected) {
    await expect(result).rejects.toThrow("پیش‌نویس قبلی حفظ شده است");
  } else {
    await expect(result).resolves.toMatchObject({
      assistantMessage: { content: article },
    });
  }

  expect(generate).toHaveBeenCalledTimes(2);
  const [planning, writing] = generate.mock.calls.map(([request]) => request);
  expect(writing.abortSignal).toBe(planning.abortSignal);
  expect(writing.onStepFinish).toBe(planning.onStepFinish);
  expect(planning.system).toContain("فعلاً مقاله یا HTML ننویس");
  expect(writing.system).toContain('<skill name="internal-link-architecture">');
  expect(writing.system).toContain('"heading":"رفع نشتی لولهٔ آب"');
  expect(writing.system).not.toContain('"heading":"این صفحه برای چه جست‌وجویی');
  expect(writing.system).not.toContain('"heading":"برای تماس چه اطلاعاتی');
  expect(writing.messages).toEqual([
    { role: "user", content: "عنوان و شواهد" },
  ]);
});
