import { and, eq, gt, lte } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/db";
import {
  directoryExports as jobs,
  directoryParts as parts,
  adminEvents,
} from "@/db/schema";
import { runBatch } from "@/db/runBatch";
import { cell } from "@/shared/adminUsage";
import {
  exportSchema,
  partSize,
  readSchema,
  type Actor,
} from "@/shared/teamAdmin";
import { platformRole, event } from "./admin-actions";
import { directoryPage } from "./admin-directory";
import { reportRange } from "./admin-http";
import { getAdminBillingOverview } from "./admin-overview";
import { AppError } from "@/server/lib/errors";
async function authorize(actor: Actor) {
  if ((await platformRole(actor)) !== "owner") throw new AppError("FORBIDDEN");
}
type Input = z.infer<typeof exportSchema>;
export function exportCells(
  data: Awaited<ReturnType<typeof getAdminBillingOverview>>,
  filters: Input["filters"],
) {
  const { users, workspaces } = directoryPage(
    data,
    { ...filters, page: 1 },
    true,
  );
  const csv = (cells: (string | number)[]) => cells.map(cell).join(",");
  return filters.view === "users"
    ? {
        header: csv([
          "Row",
          "Account",
          "Platform role",
          "Organizations",
          "Domain configured",
          "Calls",
          "Joined month",
          "From UTC",
          "To UTC",
        ]),
        rows: users.map((u, i) =>
          csv([
            i + 1,
            u.blocked.includes("account")
              ? "disabled"
              : u.emailVerified
                ? "enabled"
                : "pending",
            u.liveRankAdmin ? "owner" : u.staffRole,
            u.workspaces.length,
            u.milestones.includes("domain") ? "yes" : "no",
            u.calls,
            u.createdAt.slice(0, 7),
            data.range.from,
            data.range.to,
          ]),
        ),
      }
    : {
        header: csv([
          "Row",
          "Members",
          "Active projects",
          "Purchases",
          "Created month",
          "From UTC",
          "To UTC",
        ]),
        rows: workspaces.map((o, i) =>
          csv([
            i + 1,
            o.memberCount,
            o.projectCount,
            o.successfulPayments,
            o.createdAt.slice(0, 7),
            data.range.from,
            data.range.to,
          ]),
        ),
      };
}
async function generate(
  id: string,
  range: Input["range"],
  filters: Input["filters"],
) {
  try {
    const { header, rows } = exportCells(
      await getAdminBillingOverview(range),
      filters,
    );
    const count = Math.max(1, Math.ceil(rows.length / partSize));
    for (let i = 0; i < count; i++) {
      const lines = rows.slice(i * partSize, (i + 1) * partSize);
      if (i === 0) lines.unshift(header);
      await db.insert(parts).values({
        id: id + ":" + i,
        job: id,
        body: lines.join("\r\n") + "\r\n",
      });
    }
    await db
      .update(jobs)
      .set({ status: "ready", total: rows.length })
      .where(eq(jobs.id, id));
  } catch {
    await db.update(jobs).set({ status: "failed" }).where(eq(jobs.id, id));
  }
}
export async function beginExport(
  actor: Actor,
  input: Input,
  background: (job: Promise<void>) => void,
) {
  await authorize(actor);
  const { filters } = exportSchema.parse(input);
  const range = reportRange.parse(input.range);
  const id = crypto.randomUUID(),
    owner = actor.userId,
    scope = filters.view;
  const expires = new Date(Date.now() + 900000).toISOString();
  const entry = event({
    actor: owner,
    target: owner,
    action: "export:" + scope,
    previous: "new",
    result: "queued",
    reason: "خروجی آماری فیلترشده",
    details: JSON.stringify({
      id,
      range,
      group: filters.group,
      status: filters.status,
      role: filters.role,
    }),
  });
  await runBatch((tx) => [
    tx.delete(jobs).where(lte(jobs.expires, new Date().toISOString())),
    tx
      .insert(jobs)
      .values({ id, owner, scope, expires, total: 0, status: "queued" }),
    tx.insert(adminEvents).values(entry),
  ]);
  background(generate(id, range, filters));
  return id;
}
export async function readExport(
  actor: Actor,
  input: z.infer<typeof readSchema>,
) {
  await authorize(actor);
  const { id, part } = readSchema.parse(input);
  const [job] = await db
    .select()
    .from(jobs)
    .where(
      and(
        eq(jobs.id, id),
        eq(jobs.owner, actor.userId),
        gt(jobs.expires, new Date().toISOString()),
      ),
    );
  if (!job) throw new AppError("NOT_FOUND");
  const count = Math.max(1, Math.ceil(job.total / partSize));
  let body = "";
  if (part !== undefined) {
    if (job.status !== "ready" || part >= count)
      throw new AppError("NOT_FOUND");
    const [row] = await db
      .select()
      .from(parts)
      .where(and(eq(parts.job, id), eq(parts.id, id + ":" + part)));
    if (!row) throw new AppError("NOT_FOUND");
    body = row.body;
  }
  return { status: job.status, total: job.total, count, body };
}
