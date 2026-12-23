import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { getSavedKeywords } from "@/server/features/keywords/services/research/saved-keywords";
import { projectSuggestions } from "@/server/features/keywords/services/research/project-suggestions";
import { findPillars } from "@/server/features/content/keywordPillar";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { publicTitles } from "@/server/features/content/opportunityPages";
import { clusterSearchTopic } from "@/shared/contentClusters";
import { getActiveSamSkillSource } from "@/server/features/sam/samSkills";
import { runResearchModel } from "@/server/features/content/outlineResearch";
import {
  blueprintInput,
  parseDecision,
  decisionInstructions,
} from "@/shared/clusterBlueprint";
const text = z.string().trim().max(100);
export const prepareBlueprint = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: text,
      plans: z.array(text).max(100),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { projectId, project } = context;
    const domain = project.domain;
    if (!domain) return null;
    const [saved, pages, keys] = await Promise.all([
      getSavedKeywords({
        projectId,
        page: 1,
        pageSize: 250,
        sort: "createdAt",
        order: "desc",
      }).catch(() => null),
      publicTitles(domain).catch(() => []),
      ProjectContextRepository.listKeyPages(projectId).catch(() => []),
    ]);
    const keywords =
      saved?.rows
        .filter(
          (r) =>
            r.projectId === projectId &&
            r.locationCode === project.locationCode &&
            r.languageCode === project.languageCode,
        )
        .map((r) => r.keyword) ?? [];
    const result = await findPillars(
      projectId,
      domain,
      data.keyword,
      [...data.plans, ...keywords],
      [
        ...pages,
        ...keys.map((k) => ({
          url: k.url,
          title: k.topic || clusterSearchTopic(k.url) || domain,
        })),
      ]
        .filter((p) => p.title)
        .map((p) => ({ url: p.url, title: p.title!.slice(0, 180) })),
    );
    return {
      ...result,
      domain,
      keywords,
      storedCount: saved?.totalCount ?? null,
      wpCount: pages.length,
      knownPages: pages.map((p) => ({
        url: p.url,
        title: p.title?.slice(0, 180) ?? "",
      })),
    };
  });
export const decideBlueprint = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(blueprintInput)
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { projectId, organizationId, userId, userEmail, project } = context;
    const skills = await getActiveSamSkillSource();
    const [cluster, rivals, google] = await Promise.all([
      skills.load("keyword-clustering"),
      skills.load("competitor-analysis"),
      projectSuggestions(
        {
          projectId,
          languageCode: project.languageCode,
          locationCode: project.locationCode,
        },
        data.keyword,
      ).catch(() => []),
    ]);
    if (!cluster || !rivals) return null;
    const { projectId: _, ...evidence } = data;
    const raw = await runResearchModel(
      { projectId, organizationId, userId, userEmail },
      { ...evidence, google: google.slice(0, 32) },
      "article_outline",
      cluster.body + "\n" + rivals.body + "\n" + decisionInstructions,
      "cluster",
    );
    return parseDecision(raw);
  });
