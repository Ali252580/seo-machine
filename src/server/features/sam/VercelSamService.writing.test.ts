import type * as Ai from "ai";
import { expect, it, vi } from "vitest";
import type { EnsuredProject } from "@/middleware/ensure-user/types";

const project: EnsuredProject = {
  id: "project",
  organizationId: "org",
  name: "Test",
  domain: null,
  createdAt: "2026-01-01",
  archivedAt: null,
  locationCode: 2364,
  languageCode: "fa",
};
const { generate, getModel } = vi.hoisted(() => ({
  generate:
    vi.fn<
      (request: {
        model: string;
        maxOutputTokens?: number;
        system: string;
        tools?: unknown;
        messages: unknown[];
        abortSignal?: AbortSignal;
        onStepFinish?: unknown;
        prompt?: string;
      }) => Promise<unknown>
    >(),
  getModel: vi.fn(),
}));
vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof Ai>()),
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
        project,
        userId: "u",
        userEmail: "u@example.test",
        organizationId: "org",
        role: "owner",
      },
      true,
      profile,
    );
    const request = generate.mock.lastCall![0];
    expect(getModel).toHaveBeenLastCalledWith({ article: true });
    expect(request.maxOutputTokens).toBe(budget);
    expect(request.system).toContain(`Selected writing profile: ${profile}`);
    expect(request.system).toContain("اطلاعات پروژهٔ آزمایشی");
    expect(request.tools).toBeUndefined();
    expect(result.generation).toEqual({
      review: { status: "unavailable", changes: 0 },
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

const turn = (text: string) => ({ text, finishReason: "stop" });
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
  generate
    .mockClear()
    .mockResolvedValueOnce(turn(plumbingPlan))
    .mockResolvedValueOnce(turn(article));

  const result = sendVercelSamMessage(
    "test-session",
    "عنوان و شواهد",
    {
      project,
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

it("commits only the accepted review to the article session", async () => {
  getModel.mockResolvedValue({
    provider: "openai",
    model: (_effort: string, stage: string) => stage ?? "article_write",
  });
  const scores = {
    overall: 7,
    evidence: 9,
    clarity: 7,
    coverage: 8,
    coherence: 8,
  };
  const source =
    "<p>عبارت تکراری</p><h2>موضوع</h2><p>" +
    "متن مستند ".repeat(91) +
    "</p><h2>کاربرد</h2><p>پایان</p>";
  const revised = source.replace("عبارت تکراری", "متن ویرایش‌شده");
  generate
    .mockReset()
    .mockResolvedValueOnce(turn(plumbingPlan))
    .mockResolvedValueOnce(turn(source))
    .mockResolvedValueOnce(
      turn(
        JSON.stringify({ scores, issues: [{ id: "B1", problem: "تکرار" }] }),
      ),
    )
    .mockResolvedValueOnce(
      turn(JSON.stringify({ edits: [{ id: "B1", text: "متن ویرایش‌شده" }] })),
    )
    .mockResolvedValueOnce(
      turn(JSON.stringify({ scores: { ...scores, overall: 8 }, issues: [] })),
    );
  const result = await sendVercelSamMessage(
    "test-session",
    "عنوان و شواهد",
    {
      project,
      userId: "u",
      userEmail: "u@example.test",
      organizationId: "org",
      role: "owner",
    },
    true,
    "reference",
  );
  expect(result.assistantMessage.content).toBe(revised);
  expect(result.generation.review).toEqual({ status: "revised", changes: 1 });
  expect(generate.mock.calls.map(([r]) => r.model)).toEqual([
    "article_plan",
    "article_write",
    "review",
    "review",
    "review",
  ]);
  for (const [request] of generate.mock.calls.slice(2)) {
    expect(request.tools).toBeUndefined();
    expect(request.onStepFinish).toBeTypeOf("function");
    expect(request.prompt).toContain("اطلاعات پروژهٔ آزمایشی");
    expect(request.prompt).toContain("عنوان و شواهد");
  }
});
