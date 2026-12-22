import type * as Discovery from "@/server/features/content/researchDiscovery";
import { it, vi, expect } from "vitest";
import { searchArticleEvidence, answerResearchQuestion } from "./webResearch";
const mock = vi.hoisted(() => ({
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
  getOptionalEnvValue: async () => "configured",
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
const base = { projectId: "active", keyword: "روف گاردن" };
it("uses the authorized project's competitors without paid requests in project-only mode", async () => {
  await searchArticleEvidence({ data: { ...base, projectOnly: true } });
  expect(mock.list).toHaveBeenCalledWith("active");
  expect(mock.discover).toHaveBeenCalledWith("chekadbam.com", base.keyword, [
    "rival.ir",
  ]);
  expect(mock.organic).not.toHaveBeenCalled();
  expect(mock.web).not.toHaveBeenCalled();
  expect(mock.answer).not.toHaveBeenCalled();
});
it("keeps a successful citation when organic results fail and does not fabricate a position", async () => {
  mock.organic.mockRejectedValueOnce(new Error("provider unavailable"));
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
