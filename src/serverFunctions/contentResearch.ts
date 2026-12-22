import { projectSuggestions } from "@/server/features/keywords/services/research/project-suggestions";
import { googleContentIdeas } from "@/shared/googleContentIdeas";
import { projectRivals } from "@/server/features/rank-tracking/services/competitionReport";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ContentResearchService } from "@/server/features/content/ContentResearchService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  readContentClusters,
  readDiscoveredPages,
} from "@/server/features/content/contentClusters";
import {
  selectArticleLinks,
  verifyArticleLinks,
} from "@/server/features/content/articleLinkCandidates";
import {
  sameSitePage,
  clusterLinkTargets,
  mergeDiscoveredPages,
} from "@/shared/contentClusters";
import { discoverWritingPages } from "@/server/features/content/discoverClusterPages";
import { loadLinkRanking } from "@/server/features/content/linkRanking";
import { loadSiteTopicCoverage } from "@/server/features/content/siteTopicCoverage";
import { researchWritingTopic } from "@/server/features/content/researchWritingTopic";
import {
  editorialTerms,
  projectWritingNote,
} from "@/server/features/content/editorialTerms";
import { offTopicComparison } from "@/shared/articleFocus";
import { writingProfiles } from "@/shared/writingProfiles";
import { positionChanges, pageIdentity } from "@/shared/articleCompetition";
import { GscService } from "@/server/features/gsc/services/GscService";
import { readPages } from "@/server/lib/scrape";
import { collectArticleReferences } from "@/server/features/content/articleReferences";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { KeywordResearchService } from "@/server/features/keywords/services/KeywordResearchService";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { searchArticleSources } from "@/server/features/content/searchArticleSources";

export const searchArticleEvidence = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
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
    const [local, international] = await Promise.allSettled([
      serpKey?.trim() || !key?.trim() ? organic() : [],
      key?.trim()
        ? searchArticleSources(
            key.trim(),
            data.keyword,
            project,
            customer,
            rivals.map((r) => r.domain),
          )
        : [],
    ]);
    const google = local.status === "fulfilled" ? local.value : [];
    const web = international.status === "fulfilled" ? international.value : [];
    const rows = [...saved.slice(0, 4), ...web, ...google.slice(0, 10)];
    const translation = web.find((row) => row.translatedTopic)?.translatedTopic;
    const items = [...new Map(rows.map((row) => [row.url, row])).values()]
      .slice(0, 20)
      .map((row) => ({ ...row, translatedTopic: translation }));
    if (!items.length && local.status === "rejected") throw local.reason;
    if (!items.length && international.status === "rejected")
      throw international.reason;
    return {
      source:
        web.length || saved.length ? ("web" as const) : ("google" as const),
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
    return collectArticleReferences(context.project.domain ?? "", {
      ...data,
      deep: true,
      competitors: competitors.map((c) => c.domain),
    });
  });

export const draftResearchOutline = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
      title: z.string().max(180),
      format: z.string().max(100),
      brief: z.string().max(400),
      brand: z.array(z.string().max(400)).max(4),
      evidence: z.string().max(1200),
      currentPageText: z.string().max(1800).optional(),
      sources: z
        .array(
          z.object({
            host: z.string().max(255),
            title: z.string().max(140),
            excerpt: z.string().max(1000),
            commercial: z.boolean(),
          }),
        )
        .min(2)
        .max(5),
    }),
  )
  .handler(async ({ context, data }) => {
    const { projectId, userId, userEmail, organizationId, project } = context;
    const { outlineResearch } =
      await import("@/server/features/content/outlineResearch");
    return outlineResearch(
      { projectId, userId, userEmail, organizationId },
      {
        ...data,
        language: project.languageCode,
        projectNote: projectWritingNote(project.domain, data.keyword),
      },
      {
        keyword: data.keyword,
        synonyms: editorialTerms(project.domain, data.keyword),
        comparison: data.format === writingProfiles.comparison.label,
      },
    );
  });

export const getKeywordOpportunities = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context }) => {
    const { keywordOpportunities } =
      await import("@/server/features/content/keywordOpportunities");
    return keywordOpportunities(context.project);
  });

export const generateWritingTopic = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1), blog: z.boolean() }))
  .handler(({ context, data }) =>
    researchWritingTopic(context.project, data.blog, {
      organizationId: context.organizationId,
      userId: context.userId,
      userEmail: context.userEmail,
      projectId: context.projectId,
    }),
  );

export const checkTopicCoverage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
      title: z.string().trim().min(5).max(180).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const check = await loadSiteTopicCoverage(context.project);
    const terms = [
      ...new Set([data.keyword, ...(data.title ? [data.title] : [])]),
    ];
    const results = await Promise.all(terms.map(check));
    const pages = results.flatMap((result) => result.pages);
    const { metrics, gscStatus } = results[0];
    let changes = new Map<string, number>();
    if (metrics.length) {
      try {
        const daily = await GscService.getPerformance({
          projectId: context.projectId,
          dateRange: "last_28_days",
          dimensions: ["date", "page"],
          filters: [
            {
              dimension: "query",
              operator: "equals",
              expression: data.keyword,
            },
          ],
          rowLimit: 1000,
          type: "web",
          dataState: "final",
        });
        if (daily.rows.length < 1000)
          changes = positionChanges(daily.rows, daily.request.endDate);
      } catch {
        /* Leave trends unknown when the daily report cannot be read. */
      }
    }
    return {
      metrics: metrics.map((row) => ({
        ...row,
        change: changes.get(row.url) ?? null,
      })),
      gscStatus,
      checked: results.every((result) => result.checked),
      pages: [...new Map(pages.map((page) => [page.url, page])).values()],
      sources: results[0].sources,
    };
  });

export const readMergeSource = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      source: z.string().url(),
      primary: z.string().url(),
    }),
  )
  .handler(async ({ context, data }) => {
    const domain = context.project.domain ?? "";
    if (
      ![data.source, data.primary].every((url) => sameSitePage(url, domain)) ||
      pageIdentity(data.source) === pageIdentity(data.primary)
    )
      throw new Error("دو صفحهٔ متفاوت از همین سایت انتخاب کنید.");
    const page = (await readPages([data.source], 1)).pages[0];
    if (!page?.text.trim())
      throw new Error("متن صفحهٔ دوم خوانده نشد. ادغام انجام نشد.");
    return { title: page.title, text: page.text.slice(0, 2300) };
  });

export const researchContentTarget = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(100),
      title: z.string().trim().min(5).max(180),
      targetPage: z.string().url().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const evidence = await ContentResearchService.research({
      projectId: context.projectId,
      keyword: data.keyword,
      title: data.title,
      targetPage: data.targetPage,
    });
    const clusters = await readContentClusters(context.projectId);
    const cluster = clusters.find(
      (item) =>
        item.pillar.url === data.targetPage ||
        item.pages.some((page) => page.url === data.targetPage),
    );
    const clusterPlan = cluster
      ? {
          role:
            cluster.pillar.url === data.targetPage
              ? ("pillar" as const)
              : ("cluster" as const),
          targets: clusterLinkTargets(cluster, data.targetPage ?? "").filter(
            (page) =>
              page.url !== data.targetPage &&
              sameSitePage(page.url, context.project.domain ?? ""),
          ),
        }
      : null;
    const [phrases, stored, fresh, ranking, competition] = await Promise.all([
      projectSuggestions(
        {
          projectId: context.projectId,
          locationCode: context.project.locationCode,
          languageCode: context.project.languageCode,
        },
        data.keyword,
      ).catch(() => []),
      readDiscoveredPages(context.projectId),
      discoverWritingPages({
        id: context.projectId,
        domain: context.project.domain,
      }),
      loadLinkRanking(context.projectId),
      import("@/server/features/rank-tracking/services/competitionReport")
        .then(({ articleRivals }) =>
          articleRivals(
            context.projectId,
            data.keyword,
            context.project.domain ?? undefined,
          ),
        )
        .catch(() => []),
    ]);
    const discovered = mergeDiscoveredPages([...stored, ...fresh.pages]);
    const synonyms = editorialTerms(context.project.domain, data.keyword);
    const projectNote = projectWritingNote(
      context.project.domain,
      data.keyword,
    );
    const googleIdeas = googleContentIdeas({
      seed: data.keyword,
      phrases: phrases.filter(
        (q) => !offTopicComparison(data.keyword, q, synonyms),
      ),
      domain: context.project.domain ?? "",
      target: data.targetPage,
      title: data.title,
      text: evidence.existingPage?.text,
      pages: mergeDiscoveredPages([
        ...discovered,
        ...clusters.flatMap(({ pillar, pages }) => [pillar, ...pages]),
        ...evidence.pages
          .filter((page) => page.status === "publish")
          .map((page) => ({ url: page.link, title: page.title.rendered })),
      ]),
    });
    const candidates = selectArticleLinks({
      domain: context.project.domain ?? "",
      topic: `${data.keyword} ${data.title}`,
      target: data.targetPage,
      mapped: clusterPlan?.targets ?? [],
      rankRows: ranking.rows,
      queries: ranking.queries,
      pages: [
        ...discovered,
        ...clusters.flatMap(({ pillar, pages }) =>
          [pillar, ...pages].map(({ url, title }) => ({ url, title })),
        ),
        ...evidence.pages
          .filter((page) => page.status === "publish")
          .map((page) => ({
            url: page.link,
            title: page.title.rendered,
            kind: page.kind === "post" ? "article" : undefined,
          })),
      ],
    });
    const internalLinks = await verifyArticleLinks(candidates, data.keyword);
    return {
      ...evidence,
      ...(projectNote ? { projectNote } : {}),
      ...(synonyms.length ? { synonyms } : {}),
      ...(googleIdeas.length ? { googleIdeas } : {}),
      ...(competition.length ? { competition } : {}),
      clusterPlan,
      internalLinks,
      discoveredPageCount: discovered.length,
      articleDiscoveryUnavailable: fresh.unavailable,
      linkRankingStatus: ranking.status,
    };
  });
