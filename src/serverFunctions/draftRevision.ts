import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as rows } from "@/db/schema";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { draftTransport } from "@/server/features/wordpress/WordPressService";
import {
  version,
  changeDraft,
  draft,
} from "@/server/features/wordpress/draftRevision";
import {
  validateArticleHtml,
  validateArticleDraftStructure,
} from "@/server/features/wordpress/articleHtml";
import { AppError } from "@/server/lib/errors";
const input = z.object({
  projectId: z.string().min(1),
  kind: z.enum(["post", "page"]),
  id: z.number().int().positive(),
});
export const previewDraft = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const remote = await draftTransport(context.projectId, data.kind, data.id);
    const before = await remote.read();
    return {
      title: before.title,
      content: before.content,
      expected: version(before),
    };
  });
export const reviseDraft = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    input.extend({
      expected: z.string().length(64),
      approved: z.literal(true),
      edit: z.discriminatedUnion("type", [
        z.object({
          type: z.literal("edit"),
          title: z.string().min(5).max(180),
          content: z.string().min(200).max(20000),
        }),
        z.object({ type: z.literal("rollback"), backup: z.string().uuid() }),
      ]),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const projectId = context.projectId;
    const remote = await draftTransport(projectId, data.kind, data.id);
    const current = await remote.read();
    if (version(current) !== data.expected) {
      setResponseStatus(409);
      throw new AppError("CONFLICT");
    }
    const prefix = "system:wp-revision:" + data.kind + ":" + data.id + ":";
    const rowKey = (key: string) =>
      and(eq(rows.projectId, projectId), eq(rows.key, prefix + key));
    let next;
    if (data.edit.type === "rollback") {
      const [row] = await db
        .select({ content: rows.content })
        .from(rows)
        .where(rowKey(data.edit.backup));
      if (!row) throw new AppError("CONFLICT");
      const saved = z
        .object({ before: draft, after: z.string() })
        .parse(JSON.parse(row.content));
      if (
        saved.after !== data.expected ||
        saved.before.site !== current.site ||
        saved.before.id !== current.id
      )
        throw new AppError("CONFLICT");
      next = saved.before;
    } else {
      validateArticleHtml(data.edit.content);
      validateArticleDraftStructure(data.edit.content);
      next = data.edit;
    }
    const backup = crypto.randomUUID();
    const at = new Date().toISOString();
    const payload = {
      before: current,
      actor: context.userId,
      at,
      operation: data.edit.type,
      backup,
    };
    const claim = await db
      .insert(rows)
      .values({
        projectId,
        key: prefix + data.expected,
        content: JSON.stringify(payload),
        updatedBy: "user",
        updatedAt: at,
      })
      .onConflictDoNothing()
      .returning({ key: rows.key });
    if (!claim.length) {
      setResponseStatus(409);
      throw new AppError("CONFLICT");
    }
    const { after } = await changeDraft({
      ...remote,
      expected: data.expected,
      approved: data.approved,
      next,
    });
    const expected = version(after);
    await db
      .update(rows)
      .set({
        key: prefix + backup,
        content: JSON.stringify({ ...payload, after: expected }),
      })
      .where(rowKey(data.expected));
    return { expected, backup };
  });
