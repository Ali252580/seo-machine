import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { and, eq, like, desc } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as table } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { hasOrgPermission } from "@/lib/org-permissions";
import {
  measure,
  belongsTo,
  record,
  targetSchema,
  observationSchema,
  scope,
  type Run,
} from "@/shared/liveRank";
import { LOCATIONS, getIsoCountryCode } from "@/shared/keyword-locations";
const base = z.object({ projectId: z.string().min(1) });
function prefix(user: string) {
  return (
    "system:live-rank:" +
    Array.from(new TextEncoder().encode(user), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("") +
    ":"
  );
}
export const liveHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(base)
  .handler(async ({ context: c }) => {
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
      .orderBy(desc(table.updatedAt));
    const runs = rows
      .map(({ content }): Run => JSON.parse(content))
      .filter((r) => belongsTo(domain, r.target));
    return {
      domain,
      country: LOCATIONS[c.project.locationCode]
        ? getIsoCountryCode(c.project.locationCode).toUpperCase()
        : "",
      language: c.project.languageCode,
      runs,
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
    z.object({ kind: z.literal("save"), input: observationSchema }),
    z.object({ kind: z.literal("cancel") }),
  ]),
});
export const changeLiveRun = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(request)
  .handler(async ({ context: c, data }): Promise<Run | null> => {
    requireOrgPermission(c, { integration: ["manage"] });
    const projectId = c.projectId,
      domain = c.project.domain ?? "",
      key = prefix(c.userId) + data.id;
    const where = and(eq(table.projectId, projectId), eq(table.key, key));
    const { id, action } = data;
    if (action.kind === "start") {
      if (!belongsTo(domain, action.target))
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
    }
    const [row] = await db
      .select({ content: table.content })
      .from(table)
      .where(where)
      .limit(1);
    if (!row) throw new AppError("NOT_FOUND");
    const run: Run = JSON.parse(row.content);
    if (!belongsTo(domain, run.target)) throw new AppError("NOT_FOUND");
    if (action.kind === "start") {
      if (scope(run.target) !== scope(action.target))
        throw new AppError("CONFLICT");
      return run;
    }
    const current = and(where, eq(table.content, row.content));
    if (action.kind === "cancel") {
      if (run.snapshot) throw new AppError("CONFLICT");
      await db.delete(table).where(current);
      return null;
    }
    if (run.snapshot) {
      try {
        if (
          JSON.stringify(run.snapshot) ===
          JSON.stringify(measure(run.target, action.input))
        )
          return run;
      } catch {
        throw new AppError("VALIDATION_ERROR");
      }
      throw new AppError("CONFLICT");
    }
    let next: Run;
    try {
      next = record(run, action.input);
    } catch {
      throw new AppError("VALIDATION_ERROR");
    }
    const changed = await db
      .update(table)
      .set({ content: JSON.stringify(next), updatedAt: next.finished })
      .where(current)
      .returning({ key: table.key });
    if (!changed.length) throw new AppError("CONFLICT");
    return next;
  });
