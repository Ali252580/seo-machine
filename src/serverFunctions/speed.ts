import { createServerFn } from "@tanstack/react-start";
import { waitUntil } from "cloudflare:workers";
import { z } from "zod";
import { withPgClient } from "@/db";
import { requireProjectContext } from "./middleware";
import { hasOrgPermission } from "@/lib/org-permissions";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { AppError } from "@/server/lib/errors";
import { checkScope } from "@/server/features/accountPolicy";
import { schedule, devices } from "@/shared/speed/model";
import { selectPages } from "@/shared/speed/monitor";
import { scopeFor, load, update } from "@/server/features/speed/storage";
import { report, storeArchive, today } from "@/server/features/speed/report";
import { catalog } from "@/server/features/speed/inventory";
import { configure, manual, prepare } from "@/server/features/speed/jobs";
import { drain } from "@/server/features/speed/runner";
import { config } from "@/server/features/speed/provider";
import { saveActions, changeAction } from "@/server/features/speed/actions";
const ref = z.string().min(1).max(100);
const device = z.enum(devices);
const project = z.object({ projectId: ref });
const input = project.extend({
  pageId: ref.optional(),
  device: device.optional(),
  shot: ref.optional(),
});
const op = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("run"),
    page: ref,
    device,
    explicit: z.boolean(),
    request: z.string().uuid(),
    consent: z.literal(true),
  }),
  z.object({ op: z.literal("preview") }),
  z.object({
    op: z.literal("quick"),
    page: ref,
    device,
    request: z.string().uuid(),
    consent: z.literal(true),
  }),
  z.object({
    op: z.literal("settings"),
    settings: schedule,
    consent: z.boolean(),
    selection: z.array(ref).max(10),
  }),
  z.object({ op: z.literal("seen"), id: ref }),
  z.object({
    op: z.literal("save"),
    proof: z
      .array(z.object({ shot: ref, finding: ref }))
      .min(1)
      .max(10),
    archive: z.object({ page: ref, device }).optional(),
  }),
  z.object({
    op: z.literal("action"),
    id: ref,
    revision: z.number().int(),
    action: z.enum(["assign", "done", "verify", "cancel"]),
  }),
]);
export type SpeedOp = z.infer<typeof op>;
function access(context: { blocked?: string[]; role: string }) {
  checkScope(context.blocked, "audit");
  checkScope(context.blocked, "recommendations");
  return hasOrgPermission(context.role, { integration: ["manage"] });
}
export const readSpeed = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ context, data }) =>
    report({ ...data, projectId: context.projectId }, context, access(context)),
  );
export const getSpeedSummary = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(project)
  .handler(async ({ context }) => {
    access(context);
    const { projectSummary } = await import("@/server/features/speed/summary");
    return projectSummary(context.projectId);
  });
export const speedToday = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(project)
  .handler(async ({ context }) => {
    const canManage = access(context);
    const s = await scopeFor(context.projectId);
    const [actions, v] = await Promise.all([today(s), load(s)]);
    const alerts = v.alerts.filter((a) => a.state === "open");
    return {
      actions,
      canManage,
      openCount: alerts.length,
      unread: alerts.filter((a) => !a.seen).length,
    };
  });
export const speedCommand = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(project.extend({ command: op }))
  .handler(async ({ context, data }) => {
    access(context);
    requireOrgPermission(context, { integration: ["manage"] });
    const s = await scopeFor(context.projectId),
      actor = context.userId,
      cmd = data.command;
    const c = await config();
    const now = Date.now();
    if (cmd.op === "run" || cmd.op === "quick") {
      const inv = await catalog(s, await load(s));
      const page = inv.pages.find((p) => p.id === cmd.page);
      if (!page || inv.denied.has(cmd.page)) throw new AppError("NOT_FOUND");
      if (cmd.op === "run" && !c.enabled && !c.crux)
        throw new AppError("FORBIDDEN");
      const id = await update(s, (v) =>
        manual(
          v,
          page,
          cmd.op === "quick" ? { ...cmd, quick: true, explicit: false } : cmd,
          actor,
          now,
        ),
      );
      waitUntil(
        withPgClient(() => drain(s, c, 3, true)).catch(() => undefined),
      );
      return { id };
    }
    if (cmd.op === "preview")
      await prepare(
        s,
        c,
        now,
        !context.blocked?.includes("search-performance"),
      );
    if (cmd.op === "settings") {
      const inv = await catalog(s, await load(s));
      const chosen = selectPages(inv.pages, cmd.settings).map((x) => x.id);
      if (
        cmd.settings.enabled &&
        (!cmd.consent ||
          !chosen.length ||
          (!c.enabled && !c.crux) ||
          JSON.stringify(chosen) !== JSON.stringify(cmd.selection) ||
          cmd.settings.pins.some((id) => !chosen.includes(id)))
      )
        throw new AppError("VALIDATION_ERROR");
      await update(s, (v) => configure(v, cmd.settings, actor, now));
      if (!cmd.settings.enabled)
        waitUntil(withPgClient(() => drain(s, c)).catch(() => undefined));
    }
    if (cmd.op === "seen")
      await update(s, (v) => {
        const alert = v.alerts.find((a) => a.id === cmd.id);
        if (!alert) throw new AppError("NOT_FOUND");
        alert.seen = true;
      });
    if (cmd.op === "save") {
      if (cmd.archive)
        await storeArchive(
          s,
          cmd.archive.page,
          cmd.archive.device,
          cmd.proof[0].shot,
        );
      await saveActions(s, cmd.proof, actor);
    }
    if (cmd.op === "action")
      await changeAction(s, cmd.id, cmd.revision, actor, cmd.action);
    return { id: null };
  });
