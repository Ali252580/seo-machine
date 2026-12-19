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

export const getKeywordPlans = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(project)
  .handler(async ({ context }) => {
    const rows = await db
      .select({ content: sections.content })
      .from(sections)
      .where(
        and(
          eq(sections.projectId, context.projectId),
          like(sections.key, prefix + "%"),
        ),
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
    const deleted = await db
      .delete(sections)
      .where(
        and(
          eq(sections.projectId, context.projectId),
          eq(sections.key, prefix + data.id),
          eq(sections.updatedAt, data.createdAt),
        ),
      )
      .returning({ key: sections.key });
    return { removed: deleted.length > 0 };
  });
