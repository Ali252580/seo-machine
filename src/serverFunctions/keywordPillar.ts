import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  clusterPageSchema,
  sameSitePage,
  isEditorialPage,
} from "@/shared/contentClusters";
import { findPillars } from "@/server/features/content/keywordPillar";
import { registerPillar } from "@/server/features/content/contentClusters";
const input = z.object({
  projectId: z.string().min(1),
  keyword: z.string().trim().min(1).max(100),
});
export const getPillarSuggestions = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ data, context }) => {
    const domain = context.project.domain;
    if (!domain) return null;
    return findPillars(context.projectId, domain, data.keyword);
  });

export const approvePillar = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      page: clusterPageSchema,
      aliases: z.array(z.string().url().max(1000)).max(20),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const domain = context.project.domain ?? "";
    if (
      ![data.page.url, ...data.aliases].every(
        (url) => sameSitePage(url, domain) && isEditorialPage(url),
      )
    )
      return "invalid" as const;
    return registerPillar(
      context.projectId,
      data.keyword,
      data.page,
      data.aliases,
    );
  });
