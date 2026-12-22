import type * as Discovery from "@/server/features/content/researchDiscovery";
import { it, vi, expect } from "vitest";
import { searchArticleEvidence, answerResearchQuestion } from "./webResearch";
const mock = vi.hoisted(() => ({
  env: vi.fn(async (_key: string) => "configured"),
  organic: vi.fn(),
  web: vi.fn(),
  discover: vi.fn(async () => []),
  answer: vi.fn(),
  list: vi.fn(async () => [{ domain: "rival.ir" }]),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: { parse: (x: unknown) => unknown }) => ({
        handler:
          (handler: (x: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                projectId: "active",
                userId: "u",
                organizationId: "org",
                project: {
                  domain: "chekadbam.com",
                  languageCode: "fa",
                  locationCode: 2364,
                },
              },
            }),
      }),
    }),
  }),
}));
vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: mock.env,
}));
vi.mock(
  "@/server/features/project-context/repositories/ProjectContextRepository",
  () => ({ ProjectContextRepository: { listCompetitors: mock.list } }),
);
vi.mock("@/server/features/rank-tracking/services/competitionReport", () => ({
  projectRivals: async () => [],
}));
vi.mock("@/server/features/keywords/services/KeywordResearchService", () => ({
  KeywordResearchService: { getSerpAnalysis: mock.organic },
}));
vi.mock("@/server/features/content/searchArticleSources", () => ({
  searchArticleSources: mock.web,
}));
vi.mock(
  "@/server/features/content/researchDiscovery",
  async (importOriginal) => ({
    ...(await importOriginal<typeof Discovery>()),
    discoverCompetitorArticles: mock.discover,
  }),
);
vi.mock("@/server/features/content/outlineResearch", () => ({
  runResearchModel: mock.answer,
}));
vi.mock("@/server/features/content/projectBrain", () => ({
  readBrain: vi.fn(async () => undefined),
}));
const base = { projectId: "active", keyword: "روف گاردن" };
it("uses the authorized project's competitors without paid requests in project-only mode", async () => {
  await searchArticleEvidence({ data: { ...base, projectOnly: true } });
  expect(mock.list).toHaveBeenCalledWith("active");
  expect(mock.discover).toHaveBeenCalledWith("chekadbam.com", base.keyword, [
    "rival.ir",
  ]);
  expect(mock.env).not.toHaveBeenCalled();
  expect(mock.organic).not.toHaveBeenCalled();
  expect(mock.web).not.toHaveBeenCalled();
  expect(mock.answer).not.toHaveBeenCalled();
});
it("uses OpenAI web search alone with the current project and never invents a position", async () => {
  mock.discover.mockClear();
  mock.web.mockResolvedValueOnce([
    {
      url: "https://first.ir/page",
      title: base.keyword,
      referringDomains: null,
    },
  ]);
  const found = await searchArticleEvidence({ data: base });
  expect(found.items).toHaveLength(1);
  expect(found.items[0].rank).toBeUndefined();
  expect(found.source).toBe("web");
  expect(found.provider).toBe("openai");
  expect(mock.web).toHaveBeenCalledWith(
    "configured",
    base.keyword,
    expect.objectContaining({ languageCode: "fa" }),
    expect.objectContaining({ organizationId: "org", projectId: "active" }),
    { rivals: ["rival.ir"], memory: { aliases: [], terms: [] } },
  );
  expect(mock.organic).not.toHaveBeenCalled();
  expect(mock.discover).not.toHaveBeenCalled();
});
it("checks quotes before displaying model answers and refuses repeated domains before billing", async () => {
  const sources = [
    {
      url: "https://first.ir/a",
      title: "زهکشی",
      excerpt:
        "آب اضافی باید از میان لایه‌های بام عبور کند و به مسیر تخلیه برسد.",
    },
    {
      url: "https://second.ir/b",
      title: "آبیاری",
      excerpt:
        "نیاز آبی هر گیاه، شرایط آب و هوا و نوع بستر بر برنامه آبیاری اثر می‌گذارد.",
    },
  ];
  const findings = sources.map((s, i) => ({
    source: i + 1,
    quote: s.excerpt,
    answer: i
      ? "برنامه آبیاری به گیاه و اقلیم بستگی دارد."
      : "مسیر تخلیه برای خروج آب اضافی است.",
  }));
  mock.answer.mockResolvedValueOnce(JSON.stringify(findings));
  expect(await answerResearchQuestion({ data: { ...base, sources } })).toEqual(
    findings,
  );
  expect(mock.answer).toHaveBeenCalledWith(
    expect.objectContaining({ projectId: "active", organizationId: "org" }),
    expect.objectContaining({ synonyms: ["روف گاردن", "بام سبز"] }),
    "research_answer",
    expect.any(String),
  );
  expect(
    await answerResearchQuestion({
      data: {
        ...base,
        sources: [sources[0], { ...sources[1], url: "https://first.ir/b" }],
      },
    }),
  ).toEqual([]);
  expect(mock.answer).toHaveBeenCalledTimes(1);
});

it("does not substitute rival or paid organic data for a missing key or rejected OpenAI search", async () => {
  mock.env.mockResolvedValueOnce("  ");
  await expect(searchArticleEvidence({ data: base })).rejects.toMatchObject({
    code: "OPENAI_SEARCH_CONFIG",
  });
  mock.web.mockRejectedValueOnce(new Error("INSUFFICIENT_CREDITS"));
  await expect(searchArticleEvidence({ data: base })).rejects.toThrow(
    "INSUFFICIENT_CREDITS",
  );
  expect(mock.organic).not.toHaveBeenCalled();
});
