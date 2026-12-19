import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  clusterPageSchema,
  contentClustersSchema,
  sameSitePage,
  isEditorialPage,
} from "@/shared/contentClusters";
import { getSavedKeywords } from "@/server/features/keywords/services/research/saved-keywords";
import { findPillars } from "@/server/features/content/keywordPillar";
import { registerPillar } from "@/server/features/content/contentClusters";
const input = z.object({
  projectId: z.string().min(1),
  keyword: z.string().trim().min(1).max(100),
});
export const getPillarSuggestions = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input.extend({ keyword: z.string().trim().max(100) }))
  .handler(async ({ data, context }) => {
    const domain = context.project.domain;
    if (!domain) return null;
    const saved = data.keyword
      ? []
      : await getSavedKeywords({
          projectId: context.projectId,
          page: 1,
          pageSize: 250,
          sort: "createdAt",
          order: "desc",
        })
          .then(({ rows }) =>
            rows
              .filter((r) => r.projectId === context.projectId)
              .map((r) => r.keyword),
          )
          .catch(() => []);
    return findPillars(context.projectId, domain, data.keyword, saved);
  });

export const approvePillar = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      page: clusterPageSchema,
      members: z.array(clusterPageSchema).max(10),
      expected: contentClustersSchema.element.nullable(),
      aliases: z.array(z.string().url().max(1000)).max(20),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const domain = context.project.domain ?? "";
    if (
      data.page.bodyKind !== "text" ||
      data.members.some((p) => p.bodyKind !== "text") ||
      ![
        data.page.url,
        ...data.aliases,
        ...data.members.map((p) => p.url),
      ].every((url) => sameSitePage(url, domain) && isEditorialPage(url))
    )
      return "invalid" as const;
    return registerPillar(
      context.projectId,
      data.keyword,
      data.page,
      data.aliases,
      { members: data.members, expected: data.expected },
    );
  });
