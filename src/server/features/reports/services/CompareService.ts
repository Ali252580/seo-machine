import { and, desc, eq, inArray } from "drizzle-orm";
import { reports } from "@/db/schema";
import { db } from "@/db";
import { AppError } from "@/server/lib/errors";
import { compareFinals } from "../compareFinals";

const scope = (projectId: string) =>
  and(
    eq(reports.projectId, projectId),
    eq(reports.skill, "seo-final"),
    eq(reports.createdBy, "OpenSEO"),
  );
const order = [desc(reports.createdAt), desc(reports.id)];
export async function versions(projectId: string, offset: number) {
  const data = await db
    .select({
      id: reports.id,
      title: reports.title,
      createdAt: reports.createdAt,
    })
    .from(reports)
    .where(scope(projectId))
    .orderBy(...order)
    .limit(101)
    .offset(offset);
  return { items: data.slice(0, 100), more: data.length > 100 };
}
export async function compare(projectId: string, ids: string[]) {
  // Only two project-owned snapshots (each capped at REPORT_MAX_HTML_BYTES).
  const items = await db
    .select({ id: reports.id, html: reports.html })
    .from(reports)
    .where(and(scope(projectId), inArray(reports.id, ids)))
    .orderBy(...order)
    .limit(2);
  if (items.length !== 2) throw new AppError("NOT_FOUND");
  const [recent, prior] = items;
  return compareFinals(prior.html, recent.html);
}
