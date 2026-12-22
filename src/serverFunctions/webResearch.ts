import { projectRivals } from "@/server/features/rank-tracking/services/competitionReport";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { editorialTerms } from "@/server/features/content/editorialTerms";
import { collectArticleReferences } from "@/server/features/content/articleReferences";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { KeywordResearchService } from "@/server/features/keywords/services/KeywordResearchService";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import {
  discoverCompetitorArticles,
  mergeResearchResults,
} from "@/server/features/content/researchDiscovery";
import { distinctReferences, researchDigest } from "@/shared/researchDigest";
import { searchArticleSources } from "@/server/features/content/searchArticleSources";

export const searchArticleEvidence = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
      projectOnly: z.boolean().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { projectId, userId, userEmail, organizationId, project } = context;
    const customer = { projectId, userId, userEmail, organizationId };
    const [key, serpKey, rivals, tracked] = await Promise.all([
      getOptionalEnvValue("OPENAI_API_KEY"),
      getOptionalEnvValue("SERPAPI_API_KEY"),
      ProjectContextRepository.listCompetitors(projectId).catch(() => []),
      projectRivals(projectId, {
        keyword: data.keyword,
        site: project.domain ?? undefined,
      }).catch(() => []),
    ]);
    const saved = tracked.flatMap((r) =>
      r.hit
        ? [
            {
              url: r.hit.url,
              title: r.hit.title || r.keyword,
              referringDomains: null,
            },
          ]
        : [],
    );
    // Keep web citations separate from organic positions, and reuse observed competitor URLs.
    const organic = async () =>
      (
        await KeywordResearchService.getSerpAnalysis(
          {
            projectId,
            locationCode: project.locationCode,
            languageCode: project.languageCode,
            keyword: data.keyword,
            depth: 10,
          },
          customer,
        )
      ).items;
    const [local, international, discovered] = await Promise.allSettled([
      !data.projectOnly && (serpKey?.trim() || !key?.trim()) ? organic() : [],
      !data.projectOnly && key?.trim()
        ? searchArticleSources(
            key.trim(),
            data.keyword,
            project,
            customer,
            rivals.map((r) => r.domain),
          )
        : [],
      discoverCompetitorArticles(
        project.domain ?? "",
        data.keyword,
        rivals.map((r) => r.domain),
      ),
    ]);
    const google = local.status === "fulfilled" ? local.value : [];
    const web = international.status === "fulfilled" ? international.value : [];
    const candidates =
      discovered.status === "fulfilled" ? discovered.value : [];
    const rows = [
      ...saved.slice(0, 4),
      ...web,
      ...google.slice(0, 10),
      ...candidates,
    ];
    const translation = web.find((row) => row.translatedTopic)?.translatedTopic;
    const items = mergeResearchResults(rows, translation);
    if (!items.length && local.status === "rejected") throw local.reason;
    if (!items.length && international.status === "rejected")
      throw international.reason;
    return {
      source:
        web.length || saved.length || candidates.length
          ? ("web" as const)
          : ("google" as const),
      items,
    };
  });

export const readArticleReferences = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
      selected: z.array(z.string().url().max(2048)).max(3),
      results: z
        .array(
          z.object({
            url: z.string().url().max(2048),
            title: z.string().max(200),
            referringDomains: z.number().nonnegative().nullable(),
            rank: z.number().int().nonnegative().optional(),
            description: z.string().max(400).optional(),
            translatedTopic: z.string().max(90).optional(),
          }),
        )
        .max(20),
    }),
  )
  .handler(async ({ context, data }) => {
    const competitors = await ProjectContextRepository.listCompetitors(
      context.projectId,
    );
    const result = await collectArticleReferences(
      context.project.domain ?? "",
      {
        ...data,
        deep: true,
        competitors: competitors.map((c) => c.domain),
      },
    );
    const references = distinctReferences(result.references);
    const aliases = editorialTerms(context.project.domain, data.keyword);
    const topics = researchDigest(
      data.keyword,
      references,
      aliases,
      data.results.find((r) => r.translatedTopic)?.translatedTopic,
    );
    return { ...result, references, topics };
  });

export const answerResearchQuestion = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
      sources: z
        .array(
          z.object({
            url: z.string().url().max(2048),
            title: z.string().max(140),
            excerpt: z.string().min(60).max(1800),
          }),
        )
        .min(2)
        .max(5),
    }),
  )
  .handler(async ({ data, context }) => {
    const { projectId, userId, userEmail, organizationId, project } = context;
    const sources = distinctReferences(data.sources);
    if (sources.length !== data.sources.length) return [];
    const { runResearchModel } =
      await import("@/server/features/content/outlineResearch");
    const { answerInstructions, parseResearchAnswer } =
      await import("@/server/features/content/researchAnswer");
    const terms = editorialTerms(project.domain, data.keyword);
    const text = await runResearchModel(
      { projectId, userId, userEmail, organizationId },
      {
        keyword: data.keyword,
        language: project.languageCode,
        synonyms: terms,
        sources: sources.map(({ title, excerpt }, i) => ({
          source: i + 1,
          title,
          excerpt,
        })),
      },
      "research_answer",
      answerInstructions,
    );
    return parseResearchAnswer(
      text,
      sources.map((s) => s.excerpt),
      data.keyword,
      terms,
    );
  });
