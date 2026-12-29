import { beforeEach, expect, it, vi } from "vitest";
import { researchWritingTopic } from "./researchWritingTopic";
import { writingTopicSchema } from "@/shared/writingTopic";

const mock = vi.hoisted(() => ({
  suggest: vi.fn(),
  model: vi.fn(),
  getTextModel: vi.fn(),
  research: vi.fn(),
  serp: vi.fn(),
  coverage: vi.fn<(term: string) => Promise<unknown>>(),
  home: vi.fn(),
}));
vi.mock(
  "@/server/features/keywords/services/research/project-suggestions",
  () => ({ projectSuggestions: mock.suggest }),
);
vi.mock("ai", () => ({ generateText: mock.model }));
vi.mock("@/server/lib/text-model", () => ({
  getTextModel: mock.getTextModel,
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: () => "configured",
}));
vi.mock("@/server/billing/subscription", () => ({
  checkUsageCreditsDepleted: () => ({ depleted: false, monthlyRemaining: 10 }),
  trackUsageCreditSpend: vi.fn(),
}));
vi.mock(
  "@/server/features/project-context/services/ProjectContextService",
  () => ({
    ProjectContextService: {
      getProjectContext: () => ({
        sections: [],
        keyPages: [],
        competitors: [],
      }),
    },
  }),
);
vi.mock("@/server/features/keywords/services/KeywordResearchService", () => ({
  KeywordResearchService: {
    getSavedKeywords: () => ({ rows: [] }),
    research: mock.research,
    getSerpAnalysis: mock.serp,
  },
}));
vi.mock("@/server/lib/scrape", () => ({ readPages: mock.home }));
vi.mock("./siteTopicCoverage", () => ({
  loadSiteTopicCoverage: () => mock.coverage,
}));

const modelAnswer = (data: unknown) => ({
  text: JSON.stringify(data),
  providerMetadata: { openai: { costUsd: 0 } },
});
const keyword = "آبیاری باغچه";
const title = "چگونه باغچه را در تابستان آبیاری کنیم؟";
const page = {
  title: "راهنمای آبیاری باغچه",
  url: "https://garden.example/guide",
};
const clear = {
  checked: true,
  pages: [],
  nearby: [],
  sources: { discovery: true, wordpress: false, searchConsole: false },
};
const run = () =>
  researchWritingTopic(
    {
      id: "garden",
      domain: "garden.example",
      locationCode: 2364,
      languageCode: "fa",
    },
    true,
    { userId: "u", organizationId: "o", userEmail: "u@example.com" },
  );

beforeEach(() => {
  mock.suggest.mockResolvedValue([]);
  mock.getTextModel.mockResolvedValue({
    provider: "apinex",
    model: () => ({}),
  });
  mock.home.mockResolvedValue({
    pages: [{ title: "باغبانی", text: "نگهداری باغچه" }],
  });
  mock.model.mockImplementation(async ({ system }: { system: string }) => {
    const task = system.split("Current task: ").at(-1) ?? "";
    const answer = task.startsWith("Choose one")
      ? { seed: "باغچه" }
      : task.startsWith("Choose up to")
        ? { indices: [0] }
        : {
            proposal: { title, angle: "زمان و مقدار آبیاری در تابستان" },
            existingIndex: null,
          };
    return {
      text: JSON.stringify(answer),
      providerMetadata: { apinex: { costUsd: 0 } },
    };
  });
  mock.research.mockResolvedValue({
    rows: [
      {
        keyword,
        searchVolume: null,
        fromGoogleSuggest: true,
        intent: "unknown",
      },
    ],
    source: "google_ads",
  });
  mock.serp.mockResolvedValue({
    items: [{ title, description: "", url: "https://other.example/guide" }],
  });
  mock.coverage.mockResolvedValue(clear);
});

it("skips a forced comparison and uses the next distinct, focused idea", async () => {
  mock.getTextModel.mockResolvedValue({
    provider: "openai",
    model: () => ({}),
  });
  mock.model
    .mockResolvedValueOnce(
      modelAnswer({
        seed: "باغچه",
        ideas: ["باغچه چیه", "باغچه چیست", keyword],
      }),
    )
    .mockResolvedValueOnce(
      modelAnswer({
        existingIndex: null,
        proposal: {
          title: "باغچه چیست؟",
          angle: "باغچه چه تفاوتی با باغ دارد؟",
        },
      }),
    )
    .mockResolvedValueOnce(
      modelAnswer({
        existingIndex: null,
        proposal: { title, angle: "پای ریشه چه زمانی به آب نیاز دارد؟" },
      }),
    );
  expect(await run()).toMatchObject({ status: "ready", keyword, title });
  expect(mock.coverage.mock.calls.map(([term]) => term)).toEqual([
    "باغچه چیه",
    keyword,
    title,
  ]);
});

it("finds a topic for a homepage-only project and preserves the qualitative source", async () => {
  expect(await run()).toMatchObject({
    status: "ready",
    keyword,
    title,
    demand: { source: "google_suggest" },
  });
  expect(mock.coverage.mock.calls.map(([term]) => term)).toEqual([
    keyword,
    title,
  ]);
});

it("returns an existing article even when only the proposed headline overlaps", async () => {
  mock.coverage
    .mockResolvedValueOnce(clear)
    .mockResolvedValueOnce({ ...clear, pages: [page] });
  expect(await run()).toEqual({ status: "covered", pages: [page] });
});

it("blocks a topic when the site's blog subdomain already ranks", async () => {
  const subdomain = { ...page, url: "https://blog.garden.example/guide" };
  mock.serp.mockResolvedValue({ items: [subdomain] });
  expect(await run()).toEqual({ status: "covered", pages: [subdomain] });
});

it("holds back a proposal when inventory is unavailable", async () => {
  mock.coverage.mockResolvedValue({ ...clear, checked: false });
  expect(await run()).toEqual({ status: "unverified" });
  expect(mock.serp).not.toHaveBeenCalled();
});

it("uses OpenAI and site evidence without buying keyword data or inventing demand", async () => {
  mock.getTextModel.mockResolvedValue({
    provider: "openai",
    model: () => ({}),
  });
  mock.model
    .mockResolvedValueOnce({
      text: JSON.stringify({ seed: "باغچه", ideas: [keyword] }),
      providerMetadata: { openai: { costUsd: 0 } },
    })
    .mockResolvedValueOnce({
      text: JSON.stringify({
        proposal: { title, angle: "آبیاری در تابستان" },
        existingIndex: null,
      }),
      providerMetadata: { openai: { costUsd: 0 } },
    });

  mock.suggest.mockRejectedValueOnce(new Error("offline"));
  const topic = writingTopicSchema.parse(await run());
  expect(topic).toMatchObject({
    status: "ready",
    title,
    keyword,
    demand: { source: "project_context" },
    results: [],
  });
  expect(mock.research).not.toHaveBeenCalled();
  expect(mock.serp).not.toHaveBeenCalled();
  expect(mock.coverage.mock.calls.map(([term]) => term)).toEqual([
    keyword,
    title,
  ]);
});
it("automatically checks a relevant autocomplete idea against the project before proposing it with OpenAI", async () => {
  mock.getTextModel.mockResolvedValue({
    provider: "openai",
    model: () => ({}),
  });
  mock.suggest.mockResolvedValue([
    "قیمت باغچه هتل دور",
    "آموزش باغچه",
    "روف گاردن",
  ]);
  mock.model
    .mockResolvedValueOnce({
      text: JSON.stringify({ seed: "باغچه", ideas: [keyword] }),
      providerMetadata: { openai: { costUsd: 0 } },
    })
    .mockResolvedValueOnce({
      text: JSON.stringify({
        proposal: { title, angle: "آبیاری" },
        existingIndex: null,
      }),
      providerMetadata: { openai: { costUsd: 0 } },
    });
  expect(writingTopicSchema.parse(await run())).toMatchObject({
    status: "ready",
    keyword: "آموزش باغچه",
    demand: { source: "google_suggest" },
    results: [],
  });
  expect(mock.suggest).toHaveBeenCalledWith(
    { projectId: "garden", locationCode: 2364, languageCode: "fa" },
    "باغچه",
  );
  expect(mock.coverage).toHaveBeenCalledWith("آموزش باغچه");
  expect(mock.serp).not.toHaveBeenCalled();
});
