import { createServerFn } from "@tanstack/react-start";
import {
  publicIdeaInput,
  deleteSavedKeywordTagSchema,
  researchKeywordsSchema,
  saveKeywordsSchema,
  getSavedKeywordsSchema,
  exportSavedKeywordsSchema,
  removeSavedKeywordsSchema,
  refreshSavedKeywordMetricsSchema,
  serpAnalysisSchema,
  updateSavedKeywordTagSchema,
  updateSavedKeywordTagsSchema,
} from "@/types/schemas/keywords";
import { KeywordResearchService } from "@/server/features/keywords/services/KeywordResearchService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { resolveMarket } from "@/shared/keyword-locations";

function shouldUseKeywordE2eFixtures() {
  return import.meta.env.VITE_E2E_KEYWORD_FIXTURES === "1";
}

async function getKeywordE2eFixtures() {
  return import("../../e2e/fixtures/keyword-research-fixtures");
}

export const getPublicIdeas = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(publicIdeaInput)
  .handler(async ({ data }) => {
    const { analyzePublicTerms } =
      await import("@/server/features/keywords/services/research/publicIdeas");
    try {
      return await analyzePublicTerms(data.terms);
    } catch {
      return { status: "unavailable" as const, items: [] };
    }
  });

export const researchKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(researchKeywordsSchema)
  .handler(async ({ data, context }) => {
    const input = {
      ...data,
      ...resolveMarket(data, context.project),
      projectId: context.projectId,
    };
    if (shouldUseKeywordE2eFixtures()) {
      const fixtures = await getKeywordE2eFixtures();
      return fixtures.getKeywordResearchFixture(input);
    }

    if (input.locationCode !== 2364)
      return KeywordResearchService.research(input, context);
    // Keep private site evidence out of shared vendor caches and keyword metric storage.
    const { mergeIranIdeas, readIranSample } =
      await import("@/server/features/keywords/services/research/iran-research");
    const seed = input.keywords[0].trim();
    const [market, sample] = await Promise.all([
      KeywordResearchService.research(input, context),
      readIranSample(context.projectId, context.project.domain, seed),
    ]);
    const combined = mergeIranIdeas(
      seed,
      market.rows,
      sample,
      input.resultLimit,
    );
    const rows = combined.some(
      (row) => row.fromGoogleAds || row.fromGoogleSuggest || row.siteStats,
    )
      ? combined
      : [];
    return {
      ...market,
      rows,
      iranSample: sample ? { start: sample.start, end: sample.end } : null,
    };
  });

export const getSavedKeywordMatches = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveKeywordsSchema)
  .handler(async ({ data, context }) => {
    const { KeywordResearchRepository } =
      await import("@/server/features/keywords/repositories/KeywordResearchRepository");
    const saved =
      await KeywordResearchRepository.listSavedKeywordRowsByKeywords({
        projectId: context.projectId,
        ...resolveMarket(data, context.project),
        keywords: data.keywords.map((k) => k.trim().toLowerCase()),
      });
    return saved.map((row) => row.keyword);
  });

export const saveKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveKeywordsSchema)
  .handler(async ({ data, context }) => {
    return KeywordResearchService.saveKeywords({
      ...data,
      ...resolveMarket(data, context.project),
      projectId: context.projectId,
    });
  });

export const getSavedKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getSavedKeywordsSchema)
  .handler(async ({ data, context }) => {
    const result = await KeywordResearchService.getSavedKeywords({
      ...data,
      projectId: context.projectId,
    });
    if (
      data.topicView !== undefined &&
      result.rows.some((row) => row.locationCode === 2364)
    ) {
      const { readIranSample, iranSiteStats } =
        await import("@/server/features/keywords/services/research/iran-research");
      const { phraseKey } = await import("@/shared/iranKeywordResearch");
      const stats = iranSiteStats(
        await readIranSample(
          context.projectId,
          context.project.domain,
          result.rows
            .filter((r) => r.locationCode === 2364)
            .map((r) => r.keyword),
        ),
      );
      for (const row of result.rows) {
        if (row.locationCode === 2364)
          row.siteStats = stats.get(phraseKey(row.keyword))?.siteStats;
      }
    }
    return result;
  });

export const exportSavedKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(exportSavedKeywordsSchema)
  .handler(async ({ data, context }) => {
    return KeywordResearchService.exportSavedKeywords({
      ...data,
      projectId: context.projectId,
    });
  });

export const updateSavedKeywordTags = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(updateSavedKeywordTagsSchema)
  .handler(async ({ data, context }) => {
    return KeywordResearchService.updateSavedKeywordTags({
      ...data,
      projectId: context.projectId,
    });
  });

export const updateSavedKeywordTag = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(updateSavedKeywordTagSchema)
  .handler(async ({ data, context }) => {
    return KeywordResearchService.updateSavedKeywordTag({
      ...data,
      projectId: context.projectId,
    });
  });

export const deleteSavedKeywordTag = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(deleteSavedKeywordTagSchema)
  .handler(async ({ data, context }) => {
    return KeywordResearchService.deleteSavedKeywordTag({
      ...data,
      projectId: context.projectId,
    });
  });

export const removeSavedKeywords = createServerFn({
  method: "POST",
})
  .middleware(requireProjectContext)
  .validator(removeSavedKeywordsSchema)
  .handler(async ({ data, context }) => {
    return KeywordResearchService.removeSavedKeywords(context.projectId, data);
  });

export const refreshSavedKeywordMetrics = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(refreshSavedKeywordMetricsSchema)
  .handler(async ({ context }) => {
    return KeywordResearchService.refreshSavedKeywordMetrics(
      { projectId: context.projectId },
      context,
    );
  });

export const getSerpAnalysis = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(serpAnalysisSchema)
  .handler(async ({ data, context }) => {
    // A fixture search can also open its SERP preview automatically. Keep
    // navigation tests offline even when a developer has provider credentials.
    if (shouldUseKeywordE2eFixtures())
      return {
        requestedKeyword: data.keyword,
        relatedSearches: [],
        items: [],
        depth: data.depth,
        reason: "no_organic_results" as const,
      };
    return KeywordResearchService.getSerpAnalysis(
      {
        ...data,
        ...resolveMarket(data, context.project),
        projectId: context.projectId,
      },
      context,
    );
  });
