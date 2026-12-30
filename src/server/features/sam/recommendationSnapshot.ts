import { originSchema } from "./auditValidity";
import { z } from "zod";
import { actionPlanSchema, workflowSchema } from "./seoWorkflow";
const snapshotSchema = z.object({
  status: z.enum(["ready", "no_data", "running", "error"]),
  updatedAt: z.string().nullable(),
  sources: z.object({
    gsc: z.string(),
    ga4: z.string(),
    rank: z.string(),
    audit: z.string().optional(),
  }),
  analysis: z.enum(["skills", "rules"]).nullable(),
  workflow: workflowSchema.optional(),
  items: z.array(
    z.object({
      id: z.string(),
      skill: z.enum(["keyword-research", "seo-audit", "seo-coach"]),
      title: z.string(),
      action: z.string(),
      evidence: z.string(),
      page: z.string().nullable(),
      snapshot: z.string().optional(),
      decision: z.string().optional(),
      revision: z.number().optional(),
      auditId: z.string().optional(),
      auditType: z.string().optional(),
      origin: originSchema.optional(),
      validity: z.enum(["valid", "obsolete", "needs_recheck"]).optional(),
      lastValidatedAt: z.string().optional(),
      pageTitle: z.string().nullable().optional(),
      plan: actionPlanSchema.optional(),
    }),
  ),
});
export type PeriodicRecommendations = z.infer<typeof snapshotSchema>;

export const empty: PeriodicRecommendations = {
  status: "no_data",
  updatedAt: null,
  sources: {
    gsc: "not_connected",
    ga4: "not_connected",
    rank: "not_configured",
  },
  analysis: null,
  items: [],
};

export function parseSnapshot(
  content: string | undefined,
): PeriodicRecommendations {
  if (!content) return empty;
  try {
    return snapshotSchema.parse(JSON.parse(content));
  } catch {
    return empty;
  }
}
