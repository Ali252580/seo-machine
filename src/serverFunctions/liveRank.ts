import { accessDays } from "@/shared/accessWindow";
import { reasonSchema } from "@/shared/adminActions";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { and, eq, like, desc, notLike, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as table } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import {
  liveAllowed,
  requireLive,
  grantLive,
} from "@/server/features/liveRankAccess";
import {
  requireAuthenticatedContext,
  requireProjectContext,
} from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import { belongsTo, targetSchema, scope, type Run } from "@/shared/liveRank";
import {
  connect,
  connection,
  prefix,
  parseStoredRun,
} from "@/server/features/liveRankQueue";
export const getLiveAccess = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(({ context }) => liveAllowed(context.userId));
export const setLiveAccess = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      accountId: z.string().min(1).max(255),
      enabled: z.boolean(),
      days: accessDays.optional(),
      reason: reasonSchema,
    }),
  )
  .handler(({ context, data }) =>
    grantLive(context, data.accountId, data.enabled, data.reason, data.days),
  );
const base = z.object({ projectId: z.string().min(1) });
export const pairRankWorker = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    base.extend({
      fingerprint: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .nullable(),
    }),
  )
  .handler(async ({ context: c, data }) => {
    await requireLive(c.userId);
    requireOrgPermission(c, { integration: ["manage"] });
    await connect(c.projectId, c.userId, data.fingerprint);
    return { ok: true };
  });
export const liveHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    base.extend({ page: z.number().int().min(0).max(100000).optional() }),
  )
  .handler(async ({ context: c, data }) => {
    await requireLive(c.userId);
    const domain = c.project.domain ?? "";
    const rows = await db
      .select({ content: table.content })
      .from(table)
      .where(
        and(
          eq(table.projectId, c.projectId),
          like(table.key, prefix(c.userId) + "%"),
        ),
      )
      .orderBy(desc(table.updatedAt), desc(table.key))
      .limit(101)
      .offset(100 * (data.page ?? 0));
    const runs = rows
      .slice(0, 100)
      .map(({ content }): Run => parseStoredRun(content))
      .filter((r) => belongsTo(domain, r.target))
      .map(
        (r): Run => ({
          ...r,
          ...(!r.finished && Date.now() - Date.parse(r.created) > 86400000
            ? {
                finished: new Date(
                  Date.parse(r.created) + 86400000,
                ).toISOString(),
                error: "TIMEOUT" as const,
              }
            : {}),
          lease: undefined,
        }),
      );
    return {
      domain,
      country: "IR",
      language: "fa",
      worker: await connection(c.projectId, c.userId),
      runs,
      hasMore: rows.length > 100,
      editable: hasOrgPermission(c.role, { integration: ["manage"] }),
    };
  });
const request = base.extend({
  id: z.string().uuid(),
  action: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("start"),
      target: targetSchema,
      extra: z
        .array(
          z.object({ id: z.string().uuid(), query: targetSchema.shape.query }),
        )
        .max(14)
        .optional(),
    }),

    z.object({ kind: z.literal("cancel") }),
  ]),
});
export const changeLiveRun = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(request)
  .handler(async ({ context: c, data }): Promise<Run | null> => {
    await requireLive(c.userId);
    requireOrgPermission(c, { integration: ["manage"] });
    const projectId = c.projectId,
      domain = c.project.domain ?? "",
      key = prefix(c.userId) + data.id;
    const where = and(eq(table.projectId, projectId), eq(table.key, key));
    const { id, action } = data;
    if (action.kind === "start") {
      if (
        action.target.country !== "IR" ||
        action.target.city !== "تهران" ||
        !belongsTo(domain, action.target)
      )
        throw new AppError("VALIDATION_ERROR");
      const run: Run = {
        id,
        target: action.target,
        created: new Date().toISOString(),
      };
      const pending = [
        run,
        ...(action.extra ?? []).map((item) => ({
          ...run,
          id: item.id,
          target: { ...run.target, query: item.query },
        })),
      ];
      const fence = crypto.randomUUID(),
        slot = "system:limit:" + prefix(c.userId);
      const [lock] = await db
        .insert(table)
        .values({
          projectId,
          key: slot,
          content: fence,
          updatedBy: "user",
          updatedAt: run.created,
        })
        .onConflictDoUpdate({
          target: [table.projectId, table.key],
          set: { content: fence, updatedAt: run.created },
          setWhere: lt(
            table.updatedAt,
            new Date(Date.now() - 60000).toISOString(),
          ),
        })
        .returning({ key: table.key });
      if (!lock) throw new AppError("CONFLICT");
      try {
        const open = await db
          .select({ key: table.key })
          .from(table)
          .where(
            and(
              eq(table.projectId, projectId),
              like(table.key, prefix(c.userId) + "%"),
              gt(
                table.updatedAt,
                new Date(Date.now() - 86400000).toISOString(),
              ),
              notLike(table.content, '%"finished":%'),
            ),
          )
          .limit(101);
        if (
          new Set([
            ...open.map((r) => r.key),
            ...pending.map((r) => prefix(c.userId) + r.id),
          ]).size > 100
        )
          throw new AppError("RATE_LIMITED", "سقف صف ۱۰۰ بررسی است.");
        await db
          .insert(table)
          .values(
            pending.map((r) => ({
              projectId,
              key: prefix(c.userId) + r.id,
              updatedBy: "user" as const,
              updatedAt: r.created,
              content: JSON.stringify(r),
            })),
          )
          .onConflictDoNothing();
      } finally {
        await db
          .delete(table)
          .where(
            and(
              eq(table.projectId, projectId),
              eq(table.key, slot),
              eq(table.content, fence),
            ),
          );
      }
    }
    const [row] = await db
      .select({ content: table.content })
      .from(table)
      .where(where)
      .limit(1);
    if (!row) throw new AppError("NOT_FOUND");
    const run: Run = parseStoredRun(row.content);
    if (!belongsTo(domain, run.target)) throw new AppError("NOT_FOUND");
    if (action.kind === "start") {
      if (scope(run.target) !== scope(action.target))
        throw new AppError("CONFLICT");
      return run;
    }
    const current = and(where, eq(table.content, row.content));
    if (run.snapshot || run.finished || run.lease)
      throw new AppError("CONFLICT");
    const deleted = await db
      .delete(table)
      .where(current)
      .returning({ key: table.key });
    if (!deleted.length) throw new AppError("CONFLICT");
    return null;
  });
