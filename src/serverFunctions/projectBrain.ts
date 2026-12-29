import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import { AppError } from "@/server/lib/errors";
import {
  readBrain,
  brainSetupStatus,
  updateBrain,
  overview,
  brainEvidence,
} from "@/server/features/content/projectBrain";
const base = z.object({ projectId: z.string().min(1) });
export const getBrain = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base.extend({ keyword: z.string().trim().max(180).default("") }))
  .handler(async ({ context, data }) => {
    const [setup, index] = await Promise.all([
      data.keyword
        ? null
        : brainSetupStatus(context.projectId, context.project.domain),
      readBrain(context.projectId, context.project.domain),
    ]);
    const { pages: pageCount, ...summary } = overview(index);
    return {
      setup,
      domain: context.project.domain,
      canEdit: hasOrgPermission(context.role, { integration: ["manage"] }),
      ...summary,
      pageCount,
      ...brainEvidence(index, data.keyword),
    };
  });
export const saveBrain = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    base.extend({
      mode: z.enum(["index", "rules", "clear"]),
      rules: z.string().trim().max(2000),
      version: z.string().max(50),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { projectId, userId, userEmail, organizationId, project } = context;
    if (!project.domain) throw new AppError("VALIDATION_ERROR");
    const { pages: pageCount, ...summary } = await updateBrain(
      { projectId, userId, userEmail, organizationId },
      project.domain,
      data.rules,
      data.version,
      data.mode,
    );
    return { ...summary, pageCount };
  });
