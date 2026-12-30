import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { AppError } from "@/server/lib/errors";
export const retestAudit = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      auditId: z.string().min(1),
      offset: z.number().int().nonnegative().max(100000),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { domain } = context.project;
    if (!domain) throw new AppError("FORBIDDEN");
    const { retest } = await import("@/server/features/audit/services/retest");
    return retest(context.projectId, domain, data.auditId, data.offset);
  });
