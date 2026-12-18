import { projectSuggestions } from "@/server/features/keywords/services/research/project-suggestions";
import { googleContentIdeas, pillarSeed } from "@/shared/googleContentIdeas";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import {
  readContentClusters,
  writeContentClusters,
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
          .map((page) => [page.url, page]),
      ).values(),
    ];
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
export const saveContentClusters = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ clusters: contentClustersSchema }))
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const pillars = new Set<string>();
    for (const cluster of data.clusters) {
      const key = clusterLinkUrlKey(cluster.pillar.url);
      if (!key || pillars.has(key))
        throw new AppError(
          "VALIDATION_ERROR",
          "برای هر صفحهٔ پیلار فقط یک گروه بسازید.",
        );
      pillars.add(key);
      const urls = [cluster.pillar, ...cluster.pages].map((page) => page.url);
      if (
        new Set(urls.map((url) => clusterLinkUrlKey(url))).size !==
          urls.length ||
        urls.some((url) => !sameSitePage(url, context.project.domain ?? ""))
      )
        throw new AppError(
          "VALIDATION_ERROR",
          "صفحات باید یکتا و متعلق به همین سایت باشند.",
        );
    }
    await writeContentClusters(context.projectId, data.clusters);
    return { ok: true, clusters: data.clusters };
  });
