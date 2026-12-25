import { cleanPageTitle, pageNameKey } from "@/shared/pageNames";
import { projectSuggestions } from "@/server/features/keywords/services/research/project-suggestions";
import { googleContentIdeas, pillarSeed } from "@/shared/googleContentIdeas";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import {
  readContentClusters,
  removeCluster,
  saveMap,
  rememberDiscoveredPages,
  readDiscoveredPages,
} from "@/server/features/content/contentClusters";
import {
  mergeDiscoveredPages,
  clusterSearchTopic,
  clusterLinkUrlKey,
  isEditorialPage,
  contentClustersSchema,
  sameSitePage,
} from "@/shared/contentClusters";
import { mapProblem } from "@/shared/contentClusterChanges";
import { AppError } from "@/server/lib/errors";
import { discoverContentPages } from "@/server/features/content/discoverClusterPages";
import { parseClusterUpload } from "@/server/features/content/importClusterPages";
import { clusterLinkEvidence } from "@/server/features/content/clusterLinkEvidence";
import { readPublicText } from "@/server/lib/scrape";
const input = z.object({ projectId: z.string().min(1) });

export const getClusterGoogleIdeas = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ pillar: z.string().url().max(1000) }))
  .handler(async ({ context, data }) => {
    const { projectId, project } = context;
    const domain = project.domain ?? "";
    const clusters = await readContentClusters(projectId);
    const selected = clusters.find((item) => item.pillar.url === data.pillar);
    if (
      !selected ||
      !sameSitePage(data.pillar, domain) ||
      !isEditorialPage(data.pillar)
    )
      throw new AppError(
        "VALIDATION_ERROR",
        "صفحهٔ اصلی باید در نقشهٔ همین پروژه ذخیره شده باشد.",
      );
    const stored = await readDiscoveredPages(projectId);
    const known = stored.find(
      (page) => clusterLinkUrlKey(page.url) === clusterLinkUrlKey(data.pillar),
    );
    const seed = pillarSeed({ ...selected.pillar, gsc: known?.gsc });
    const phrases = await projectSuggestions(
      {
        projectId,
        locationCode: project.locationCode,
        languageCode: project.languageCode,
      },
      seed,
    );
    return googleContentIdeas({
      seed,
      phrases,
      domain,
      target: data.pillar,
      pages: mergeDiscoveredPages([
        ...stored,
        ...clusters.flatMap(({ pillar, pages }) => [pillar, ...pages]),
      ]),
    });
  });

export const inspectClusterLinks = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      pillar: z.string().url().max(1000),
      source: z.string().url().max(1000),
    }),
  )
  .handler(async ({ context, data }) => {
    const cluster = (await readContentClusters(context.projectId)).find(
      (item) => item.pillar.url === data.pillar,
    );
    const member =
      cluster &&
      [cluster.pillar, ...cluster.pages].some(
        (page) => page.url === data.source,
      );
    if (
      !cluster ||
      !member ||
      !sameSitePage(data.source, context.project.domain ?? "")
    )
      throw new AppError(
        "VALIDATION_ERROR",
        "صفحه باید عضو گروه ذخیره‌شدهٔ همین سایت باشد.",
      );

    const html = await readPublicText(data.source);
    return html ? clusterLinkEvidence(html, cluster, data.source) : null;
  });
export const importClusterPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      text: z.string().min(1).max(2_000_000),
      format: z.enum(["xml", "csv"]),
      offset: z.number().int().min(0).max(5000).default(0),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    let result;
    try {
      result = parseClusterUpload(
        data.text,
        data.format,
        context.project.domain ?? "",
      );
    } catch (error) {
      // Only this parser's static validation guidance is safe to return.
      if (error instanceof AppError && error.code === "VALIDATION_ERROR")
        return {
          error: error.message,
          pages: [],
          skipped: 0,
          nextOffset: null,
        };
      throw error;
    }
    const pages = result.pages
      .slice(data.offset, data.offset + 100)
      .map((page) => ({ ...page, sources: ["file" as const] }));
    await rememberDiscoveredPages(context.projectId, pages);
    return {
      error: null,
      pages,
      skipped: result.skipped,
      nextOffset:
        data.offset + 100 < result.pages.length ? data.offset + 100 : null,
    };
  });
export const getWritingPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => {
    const [discovered, clusters] = await Promise.all([
      readDiscoveredPages(context.projectId),
      readContentClusters(context.projectId),
    ]);
    return [
      ...new Map(
        [
          ...discovered,
          ...clusters.flatMap((cluster) => [cluster.pillar, ...cluster.pages]),
        ]
          .filter(
            (page) =>
              sameSitePage(page.url, context.project.domain ?? "") &&
              isEditorialPage(page.url),
          )
          .map((page) => [clusterLinkUrlKey(page.url) ?? page.url, page]),
      ).values(),
    ];
  });
export const getProjectPageNames = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => {
    const [pages, groups] = await Promise.all([
      readDiscoveredPages(context.projectId),
      readContentClusters(context.projectId),
    ]);
    const names = new Map<string, string>();
    for (const page of [
      ...pages,
      ...groups.flatMap((g) => [g.pillar, ...g.pages]),
    ]) {
      const title = cleanPageTitle(page.title);
      if (title && sameSitePage(page.url, context.project.domain ?? ""))
        names.set(pageNameKey(page.url), title);
    }
    return Array.from(names, ([key, title]) => ({ key, title }));
  });

export const getContentClusters = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => ({
    clusters: await readContentClusters(context.projectId),
    domain: context.project.domain?.trim() || null,
    pages: (await readDiscoveredPages(context.projectId)).filter(
      (page) =>
        sameSitePage(page.url, context.project.domain ?? "") &&
        isEditorialPage(page.url),
    ),
    canManage: hasOrgPermission(context.role, { integration: ["manage"] }),
  }));
export const discoverClusterPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      source: z.enum(["sitemap", "gsc", "wordpress"]).default("sitemap"),
      search: z
        .string()
        .max(4000)
        .transform(clusterSearchTopic)
        .pipe(z.string().max(100)),
    }),
  )
  .handler(async ({ context, data }) => {
    const pages = await discoverContentPages(
      { id: context.projectId, domain: context.project.domain },
      data.source,
      data.search,
    );
    await rememberDiscoveredPages(context.projectId, pages);
    return pages;
  });
export const removeContentCluster = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ expected: contentClustersSchema.element }))
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return removeCluster(context.projectId, data.expected);
  });

export const saveContentClusters = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      clusters: contentClustersSchema,
      expected: contentClustersSchema,
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const issue = mapProblem(
      data.clusters,
      context.project.domain?.trim() ?? "",
      data.expected,
    );
    if (issue)
      return {
        status: "invalid" as const,
        error: issue,
        clusters: data.expected,
      };
    return saveMap(context.projectId, data.expected, data.clusters);
  });
