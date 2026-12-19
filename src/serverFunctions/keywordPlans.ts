import {
  executionAction,
  transitionExecution,
} from "@/shared/keywordExecution";
import { queueInventory } from "@/shared/clusterEvidence";
import { mergeDiscoveredPages } from "@/shared/contentClusters";
import {
  readContentClusters,
  readDiscoveredPages,
} from "@/server/features/content/contentClusters";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { and, desc, eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as sections, savedKeywords } from "@/db/schema";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import {
  assemblePlan,
  keywordPlanInput,
  keywordPlanSchema,
} from "@/shared/keywordPlan";

const prefix = "system:keyword-plan:";
const project = z.object({ projectId: z.string().min(1) });

async function readPlans(projectId: string) {
  const rows = await db
    .select({ content: sections.content })
    .from(sections)
    .where(
      and(eq(sections.projectId, projectId), like(sections.key, prefix + "%")),
    )
    .orderBy(desc(sections.updatedAt));
  const plans = rows.flatMap((row) => {
    try {
      const plan = keywordPlanSchema.safeParse(JSON.parse(row.content));
      return plan.success ? [plan.data] : [];
    } catch {
      return [];
    }
  });
  return { plans };
}
export const getKeywordPlans = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(project)
  .handler(async ({ context }) => {
    const { plans } = await readPlans(context.projectId);
    return {
      plans,
      canManage: hasOrgPermission(context.role, { integration: ["manage"] }),
    };
  });

export const createKeywordPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(keywordPlanInput)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const projectId = context.projectId;
    const ids = data.groups.flatMap((group) => [group.head, ...group.terms]);
    const rows = await db
      .select()
      .from(savedKeywords)
      .where(
        and(
          eq(savedKeywords.projectId, projectId),
          inArray(savedKeywords.id, ids),
        ),
      );
    const plan = assemblePlan(
      { ...data, projectId },
      rows,
      data.groups[0].head,
    );
    if (!plan) return { status: "invalid" as const };
    const result = await db
      .insert(sections)
      .values({
        projectId,
        key: prefix + plan.id,
        content: JSON.stringify(plan),
        updatedAt: plan.createdAt,
        updatedBy: "user",
      })
      .onConflictDoNothing()
      .returning({ key: sections.key });
    return {
      status: result.length ? ("created" as const) : ("exists" as const),
    };
  });

export const removeKeywordPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    project.extend({
      id: keywordPlanSchema.shape.id,
      createdAt: z.string().max(40),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const original = await readPlanContent(context.projectId, data.id);
    if (
      !original ||
      original.plan.createdAt !== data.createdAt ||
      (original.plan.execution &&
        original.plan.execution.history.length < original.plan.pages.length)
    )
      return { removed: false };
    const deleted = await db
      .delete(sections)
      .where(
        and(
          eq(sections.projectId, context.projectId),
          eq(sections.key, prefix + data.id),
          eq(sections.content, original.content),
        ),
      )
      .returning({ key: sections.key });
    return { removed: deleted.length > 0 };
  });

async function readPlanContent(projectId: string, id: string) {
  const [row] = await db
    .select({ content: sections.content })
    .from(sections)
    .where(
      and(eq(sections.projectId, projectId), eq(sections.key, prefix + id)),
    )
    .limit(1);
  if (!row) return;
  const parsed = keywordPlanSchema.safeParse(JSON.parse(row.content));
  if (!parsed.success || parsed.data.id !== id) return;
  return { content: row.content, plan: parsed.data };
}

// The original document is the compare-and-swap token, including on concurrent approvals.
export const advanceKeywordPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    project.extend({
      id: keywordPlanSchema.shape.id,
      createdAt: z.string().max(40),
      revision: z.number().int().nonnegative(),
      action: executionAction,
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const projectId = context.projectId;
    const original = await readPlanContent(projectId, data.id);
    if (
      !original ||
      original.plan.createdAt !== data.createdAt ||
      (original.plan.execution?.revision ?? 0) !== data.revision
    )
      return { status: "stale" as const };
    const plan = original.plan;
    const domain = context.project.domain?.trim() ?? "";
    const [stored, clusters, other] =
      data.action.type === "prepare"
        ? await Promise.all([
            readDiscoveredPages(projectId),
            readContentClusters(projectId),
            readPlans(projectId),
          ])
        : ([[], [], { plans: [] }] as const);
    const inventory = queueInventory(
      mergeDiscoveredPages([
        ...stored,
        ...clusters.flatMap((group) => [group.pillar, ...group.pages]),
      ]),
    );
    const now = new Date().toISOString();
    const execution = transitionExecution(
      { plan, domain, inventory, plans: [...other.plans], now },
      data.action,
    );
    if (!execution) return { status: "invalid" as const };
    const updated = keywordPlanSchema.parse({ ...plan, execution });
    const saved = await db
      .update(sections)
      .set({
        content: JSON.stringify(updated),
        updatedAt: now,
        updatedBy: "user",
      })
      .where(
        and(
          eq(sections.projectId, projectId),
          eq(sections.key, prefix + plan.id),
          eq(sections.content, original.content),
        ),
      )
      .returning({ key: sections.key });
    if (!saved.length) return { status: "stale" as const };
    return { status: "ok" as const, plan: updated };
  });
