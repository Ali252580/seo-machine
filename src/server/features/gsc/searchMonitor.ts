import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withPgClient } from "@/db";
import { gscConnections as connections } from "@/db/schema";
import { GscConnectionRepository } from "./repositories/GscConnectionRepository";
import { GscService, isExpectedGrantFailure } from "./services/GscService";
import { GSC_MAX_ROW_LIMIT } from "./searchAnalytics";
import {
  completeWeeks,
  dayOffset,
  googleDay,
  searchSignals,
} from "./searchSignals";

const totals = z.object({ clicks: z.number(), impressions: z.number() });
const cache = z.object({
  successAt: z.string().optional(),
  checkedAt: z.string(),
  status: z.enum(["ok", "incomplete", "access", "failed"]),
  snapshot: z
    .object({
      start: z.string(),
      end: z.string(),
      previousStart: z.string(),
      previousEnd: z.string(),
      totals: totals.optional(),
      previous: totals.optional(),
      compared: z.number(),
      limited: z.boolean(),
      signals: z.array(
        z.object({
          kind: z.enum(["position", "clicks", "impressions"]),
          query: z.string().nullable(),
          before: z.number(),
          after: z.number(),
        }),
      ),
    })
    .nullable(),
});
type State = z.infer<typeof cache>;
export function decodeSearchMonitor(value: string | null) {
  if (!value) return null;
  try {
    return cache.safeParse(JSON.parse(value)).data ?? null;
  } catch {
    return null;
  }
}
function due(now: string) {
  return or(
    isNull(connections.monitorNextAt),
    lte(connections.monitorNextAt, now),
  );
}

async function collectSearchSnapshot(
  projectId: string,
  siteUrl: string,
  now: Date,
) {
  const today = googleDay(now);
  async function read(
    startDate: string,
    endDate: string,
    dimension: "query" | "date",
  ) {
    const result = await GscService.getPerformance({
      projectId,
      startDate,
      endDate,
      dimensions: [dimension],
      type: "web",
      dataState: "final",
      rowLimit: dimension === "date" ? 24 : GSC_MAX_ROW_LIMIT,
    });
    if (result.siteUrl !== siteUrl) throw new Error("Property changed");
    return result.rows;
  }
  const daily = await read(dayOffset(today, -21), dayOffset(today, -1), "date");
  const weeks = completeWeeks(daily, today);
  if (!weeks) return null;
  const [current, previous] = await Promise.all([
    read(weeks.start, weeks.end, "query"),
    read(weeks.previousStart, weeks.previousEnd, "query"),
  ]);
  return {
    ...searchSignals(weeks, current, previous, GSC_MAX_ROW_LIMIT),
    totals: weeks.totals,
    previous: weeks.previous,
  };
}

// A conditional claim also covers a dashboard refresh racing the daily cron.
// Switching accounts resets the claim; an earlier response cannot update it.
export async function monitorProject(
  projectId: string,
  now = new Date(),
): Promise<State | null> {
  const row = await GscConnectionRepository.getByProjectId(projectId);
  if (!row) return null;
  const checkedAt = now.toISOString(),
    old = decodeSearchMonitor(row.monitorState);
  if (row.monitorNextAt && row.monitorNextAt > checkedAt) return old;
  const lease = new Date(now.getTime() + 300_000).toISOString();
  const same = and(
    eq(connections.id, row.id),
    eq(connections.projectId, projectId),
    eq(connections.siteUrl, row.siteUrl),
    eq(connections.organizationId, row.organizationId),
    eq(connections.updatedAt, row.updatedAt),
  );
  const [claim] = await db
    .update(connections)
    .set({ monitorNextAt: lease })
    .where(and(same, due(checkedAt)))
    .returning({ id: connections.id });
  if (!claim) return old;
  const result: State = {
    checkedAt,
    status: "failed",
    successAt: old?.status === "ok" ? old.checkedAt : old?.successAt,
    snapshot: old?.snapshot ?? null,
  };
  try {
    const next = await collectSearchSnapshot(projectId, row.siteUrl, now);
    if (next && (!result.snapshot || next.end >= result.snapshot.end)) {
      result.snapshot = next;
      result.status = "ok";
      result.successAt = checkedAt;
    } else result.status = "incomplete";
  } catch (error) {
    result.status = isExpectedGrantFailure(error) ? "access" : "failed";
  }
  const nextRun =
    result.status === "ok"
      ? dayOffset(checkedAt.slice(0, 10), 1) + "T03:00:00.000Z"
      : new Date(now.getTime() + 3 * 3600_000).toISOString();
  const [stored] = await db
    .update(connections)
    .set({ monitorNextAt: nextRun, monitorState: JSON.stringify(result) })
    .where(and(same, eq(connections.monitorNextAt, lease)))
    .returning({ id: connections.id });
  return stored ? result : null;
}

export async function monitorDueProjects() {
  const rows = await db
    .select({ projectId: connections.projectId })
    .from(connections)
    .where(due(new Date().toISOString()))
    .orderBy(
      asc(sql`coalesce(${connections.monitorNextAt}, '')`),
      asc(connections.id),
    );
  const queue = rows.slice();
  const start = Date.now();
  async function work() {
    while (Date.now() - start < 210000) {
      const item = queue.shift();
      if (!item) break;
      try {
        await monitorProject(item.projectId);
      } catch {
        console.warn("Search Console monitor could not update a connection");
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, rows.length) }, work));
  if (queue.length)
    console.warn("Search Console monitor deferred projects", queue.length);
}

export function scheduledSearchMonitor() {
  return withPgClient(monitorDueProjects).catch(() =>
    console.warn("Search Console monitor unavailable"),
  );
}
