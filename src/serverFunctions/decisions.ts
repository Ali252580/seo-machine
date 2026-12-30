import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  commitDecision,
  listDecisions,
  readDecision,
} from "@/server/features/sam/decisionStore";
import { decisionInput } from "@/shared/decisionInput";
import { sameSitePage } from "@/shared/contentClusters";
export const actOnDecision = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(decisionInput)
  .handler(({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return commitDecision(
      { ...data, projectId: context.projectId },
      context.project.domain,
      context.userId,
    );
  });
export const decisionBrief = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      ref: z.string().regex(/^[a-f0-9]{64}$/),
    }),
  )
  .handler(async ({ data, context }) => {
    const d = await readDecision(context.projectId, data.ref);
    if (
      !d ||
      d.state !== "approved" ||
      !context.project.domain ||
      !sameSitePage(d.page, context.project.domain)
    )
      return null;
    return { page: d.page, title: d.title, brief: d.brief };
  });

export const getDecisions = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(({ context }) => listDecisions(context.projectId));
