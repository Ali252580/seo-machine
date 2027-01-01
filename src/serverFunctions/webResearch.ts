import {
  optionalBrain,
  brainEvidence,
} from "@/server/features/content/brainContext";
import { projectRivals } from "@/server/features/rank-tracking/services/competitionReport";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { editorialTerms } from "@/server/features/content/editorialTerms";
import { collectArticleReferences } from "@/server/features/content/articleReferences";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { AppError } from "@/server/lib/errors";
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
    const rivals = await ProjectContextRepository.listCompetitors(
      projectId,
    ).catch(() => []);
    const domains = rivals.map((r) => r.domain);
    // Explicit web research is a single provider operation. Never mask a failed
    // OpenAI call with an older rank observation or a paid Google query.
    if (!data.projectOnly) {
      const key = (await getOptionalEnvValue("OPENAI_API_KEY"))?.trim();
      if (!key) throw new AppError("OPENAI_SEARCH_CONFIG");
      const memory = brainEvidence(
        await optionalBrain(projectId, project.domain),
        data.keyword,
      );
      const web = await searchArticleSources(
        key,
        data.keyword,
        project,
        customer,
        {
          rivals: domains,
          memory: { aliases: memory.aliases, terms: memory.terms },
        },
      );
      return {
        source: "web" as const,
        provider: "openai" as const,
        items: mergeResearchResults(
          web,
          web.find((row) => row.translatedTopic)?.translatedTopic,
        ),
      };
    }
    const [tracked, candidates] = await Promise.all([
      projectRivals(projectId, {
        keyword: data.keyword,
        site: project.domain ?? undefined,
      }).catch(() => []),
      discoverCompetitorArticles(
        project.domain ?? "",
        data.keyword,
        domains,
      ).catch(() => []),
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
    return {
      source: "web" as const,
      provider: "project" as const,
      items: mergeResearchResults([...saved.slice(0, 4), ...candidates]),
    };
  });

export const readArticleReferences = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
      selected: z.array(z.string().url().max(2048)).max(3),
      translatedTopic: z.string().trim().max(90).optional(),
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
        breadth: data.results.length >= 8 ? 8 : 5,
        competitors: competitors.map((c) => c.domain),
      },
    );
    const references = distinctReferences(result.references);
    const memory = brainEvidence(
      await optionalBrain(context.projectId, context.project.domain),
      data.keyword,
    );
    const aliases = [
      ...new Set([
        ...editorialTerms(context.project.domain, data.keyword),
        ...memory.aliases,
      ]),
    ];
    const topics = researchDigest(
      data.keyword,
      references,
      aliases,
      data.translatedTopic ||
        data.results.find((r) => r.translatedTopic)?.translatedTopic,
    );
    const { attest } =
      await import("@/server/features/content/writingV2/policy");
    return {
      ...result,
      references: await attest(context.projectId, "source", references),
      topics,
    };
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
    const memory = brainEvidence(
      await optionalBrain(projectId, project.domain),
      data.keyword,
    );
    const terms = [
      ...new Set([
        ...editorialTerms(project.domain, data.keyword),
        ...memory.aliases,
      ]),
    ];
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
