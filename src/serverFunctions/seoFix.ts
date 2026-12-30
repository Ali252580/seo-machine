import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import {
  actOnFix,
  scanTitles,
  listFixes,
  queueFixes,
} from "@/server/features/sam/fixQueue";
import { getAutomationEnabled } from "@/server/features/sam/automationSettings";
import { getPeriodicRecommendations } from "@/server/features/sam/periodicRecommendations";

const input = z.object({ projectId: z.string().min(1) });
export const getSeoFixes = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context }) => ({
    canManage: hasOrgPermission(context.role, { integration: ["manage"] }),
    enabled: await getAutomationEnabled(context.projectId),
    fixes: await listFixes(context.projectId, context.project.domain),
  }));
export const updateSeoFix = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      action: z.enum(["approve", "dismiss", "check", "sync", "scan"]),
      id: z.string().max(64),
      page: z.string().max(600).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    if (data.action === "scan")
      return scanTitles(
        context.projectId,
        context.project.domain,
        data.page ?? "",
      );
    if (data.action === "sync") {
      const snapshot = await getPeriodicRecommendations(context.projectId);
      if (snapshot.status !== "ready") return "empty";
      await queueFixes(context.projectId, snapshot.items);
      return "synced";
    }
    return actOnFix(
      context.projectId,
      context.project.domain,
      context.userId,
      data.id,
      data.action,
    );
  });
