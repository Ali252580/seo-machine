import { requireOrgPermission } from "@/server/auth/org-gate";
import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { ProjectContextService } from "@/server/features/project-context/services/ProjectContextService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  getProjectContextSchema,
  updateProjectContextSchema,
} from "@/types/schemas/projectContext";

export const getProjectContext = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getProjectContextSchema)
  .handler(async ({ context }) =>
    ProjectContextService.getProjectContext(context.projectId, true),
  );

export const initializeProjectContext = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getProjectContextSchema)
  .handler(async ({ context }) =>
    ProjectContextService.initializeProjectContextFromSite(context.project),
  );

export const updateProjectContext = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(updateProjectContextSchema)
  .handler(async ({ data, context }) =>
    // Everything reaching this entry point is a person editing their own
    // project's memory; SAM and MCP writes go through the same service with
    // their own author.
    ProjectContextService.applyContextUpdates(
      context.projectId,
      data.updates,
      "user",
    ),
  );

export const analyzeProjectSite = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1), refresh: z.boolean() }))
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { projectId, project, userId, userEmail, organizationId } = context;
    const { analyzeSite } =
      await import("@/server/features/content/siteIntake");
    await analyzeSite(
      { projectId, userId, userEmail, organizationId },
      project.domain,
      data.refresh,
    );
    return ProjectContextService.getProjectContext(projectId, true);
  });

export const readRevisionPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({ projectId: z.string().min(1), url: z.string().url().max(2000) }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { reviewPage } = await import("@/server/features/content/reviewPage");
    return reviewPage(
      context.projectId,
      context.project.domain ?? "",
      data.url,
    );
  });

export const getSavedReviews = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getProjectContextSchema)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return (await import("@/server/features/content/reviewPage")).savedReviews(
      context.projectId,
      context.project.domain ?? "",
    );
  });
export const approvePageRevision = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      url: z.string().url().max(2000),
      snapshot: z.string().max(650000),
      edit: z.object({
        start: z.number().int().nonnegative(),
        end: z.number().int().positive(),
        before: z.string().min(1).max(4000),
        after: z.string().min(1).max(4000),
        reason: z.string().max(150),
        url: z.string().max(3000).optional(),
      }),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return (await import("@/server/features/content/reviewPage")).saveReview(
      context.projectId,
      context.project.domain ?? "",
      data.url,
      data.snapshot,
      data.edit,
    );
  });
