import { observeDay } from "@/server/billing/product-days";
import { startProjectBrain } from "@/server/features/content/startProjectBrain";
import { createServerFn } from "@tanstack/react-start";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { AuthRepository } from "@/server/auth/repositories/AuthRepository";
import { ProjectService } from "@/server/features/projects/services/ProjectService";
import {
  requireAuthenticatedContext,
  requireProjectContext,
} from "@/serverFunctions/middleware";
import {
  archiveProjectSchema,
  createProjectSchema,
  restoreProjectSchema,
  setProjectWebsiteSchema,
  updateProjectSchema,
} from "@/types/schemas/projects";
import { z } from "zod";

const projectScopedSchema = z.object({ projectId: z.string().min(1) });

export const getProjects = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) =>
    ProjectService.listProjectsEnsuringOne(context.organizationId),
  );

export const getProjectLanding = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const [projects, savedProjectId] = await Promise.all([
      ProjectService.listProjectsEnsuringOne(context.organizationId),
      AuthRepository.getLastActiveProjectId(context.userId),
    ]);

    return {
      projects,
      savedProjectId: projects.some((project) => project.id === savedProjectId)
        ? savedProjectId
        : null,
    };
  });

export const createProject = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(createProjectSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { project: ["create"] });
    const project = await ProjectService.createProject(
      context.organizationId,
      data,
    );
    if (project.domain) await observeDay(context.userId, "domain_added");
    await startProjectBrain(project, context);
    return project;
  });

export const updateProject = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(updateProjectSchema)
  .handler(async ({ data, context }) => {
    const project = await ProjectService.updateProject(
      context.organizationId,
      data,
    );
    if (project.domain && !context.project.domain)
      await observeDay(context.userId, "domain_added");
    await startProjectBrain(project, context, context.project.domain);
    return project;
  });

export const archiveProject = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(archiveProjectSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { project: ["delete"] });
    return ProjectService.archiveProject(context.organizationId, data);
  });

export const getArchivedProjects = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) =>
    ProjectService.listArchivedProjects(context.organizationId),
  );

export const restoreProject = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(restoreProjectSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { project: ["delete"] });
    return ProjectService.restoreProject(context.organizationId, data);
  });

export const getProjectAccess = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(projectScopedSchema)
  .handler(async ({ data, context }) => {
    return ProjectService.getProjectForOrganization(
      context.organizationId,
      data.projectId,
    );
  });

export const rememberProject = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScopedSchema)
  .handler(async ({ context }) => {
    await AuthRepository.setLastActiveProject(
      context.userId,
      context.projectId,
    );
  });

export const setProjectWebsite = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(setProjectWebsiteSchema)
  .handler(async ({ data, context }) => {
    const project = await ProjectService.setProjectWebsite(
      context.organizationId,
      data,
    );
    if (project.domain && !context.project.domain)
      await observeDay(context.userId, "domain_added");
    await startProjectBrain(project, context, context.project.domain);
    return project;
  });
