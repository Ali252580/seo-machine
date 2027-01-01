import {
  optionalBrain,
  brainEvidence,
} from "@/server/features/content/brainContext";
import { projectSuggestions } from "@/server/features/keywords/services/research/project-suggestions";
import { googleContentIdeas } from "@/shared/googleContentIdeas";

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
  clusterLinkUrlKey,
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
    const brain = brainEvidence(
      await optionalBrain(projectId, project.domain),
      data.keyword,
    );
    return outlineResearch(
      { projectId, userId, userEmail, organizationId },
      {
        ...data,
        projectMemory: brain,
        language: project.languageCode,
        projectNote: projectWritingNote(project.domain, data.keyword),
      },
      {
        keyword: data.keyword,
        synonyms: [
          ...new Set([
            ...editorialTerms(project.domain, data.keyword),
            ...brain.aliases,
          ]),
        ],
        comparison: data.format === writingProfiles.comparison.label,
      },
    );
  });

export const getKeywordOpportunities = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      topic: z.string().trim().min(2).max(100).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { keywordOpportunities } =
      await import("@/server/features/content/keywordOpportunities");
    return keywordOpportunities(context.project, data.topic);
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
    return collectCoverage(context, data);
  });
async function collectCoverage(
  context: {
    projectId: string;
    project: Parameters<typeof loadSiteTopicCoverage>[0];
  },
  data: { keyword: string; title?: string },
  verifiedPages?: Parameters<typeof loadSiteTopicCoverage>[1],
) {
  const check = await loadSiteTopicCoverage(context.project, verifiedPages);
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
}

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
    const targetKey = clusterLinkUrlKey(data.targetPage ?? "");
    const isTarget = (page: { url: string }) =>
      !!targetKey && clusterLinkUrlKey(page.url) === targetKey;
    const cluster = clusters.find(
      (item) => isTarget(item.pillar) || item.pages.some(isTarget),
    );
    const clusterPlan = cluster
      ? {
          role: isTarget(cluster.pillar)
            ? ("pillar" as const)
            : ("cluster" as const),
          targets: clusterLinkTargets(cluster, data.targetPage ?? "").filter(
            (page) =>
              !isTarget(page) &&
              sameSitePage(page.url, context.project.domain ?? ""),
          ),
        }
      : null;
    const [
      phrases,
      stored,
      fresh,
      ranking,
      competition,
      memory,
      topicCoverage,
    ] = await Promise.all([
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
      optionalBrain(context.projectId, context.project.domain),
      // Reuse the successful WordPress search for both terms within this request.
      collectCoverage(
        context,
        data,
        evidence.wordpressChecked ? evidence.pages : undefined,
      ).catch((error) => {
        if (!data.targetPage) throw error;
        return null;
      }),
    ]);
    const discovered = mergeDiscoveredPages([...stored, ...fresh.pages]);
    const brain = brainEvidence(memory, data.keyword);
    const synonyms = [
      ...new Set([
        ...editorialTerms(context.project.domain, data.keyword),
        ...brain.aliases,
      ]),
    ];
    const projectNote = [
      projectWritingNote(context.project.domain, data.keyword),
      brain.terms.length
        ? "عبارت‌های مرتبط از حافظهٔ این پروژه، فقط در صورت ارتباط با نیاز خواننده و بدون ادعای حجم جست‌وجو: " +
          brain.terms.join("، ")
        : "",
    ]
      .filter(Boolean)
      .join(" ");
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
      keyword: data.keyword,
      topic: `${data.keyword} ${data.title}`,
      target: data.targetPage,
      mapped: clusterPlan?.targets ?? [],
      semanticUrls: brain.pages.filter((p) => p.semantic).map((p) => p.url),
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
    const { attest } =
      await import("@/server/features/content/writingV2/policy");
    const internalLinks = await attest(
      context.projectId,
      "link",
      await verifyArticleLinks(candidates, data.keyword),
    );
    return {
      ...evidence,
      ...(topicCoverage ? { topicCoverage } : {}),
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
