import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections, projectKeyPages } from "@/db/schema";
import type { Scope } from "./scope";
import { clean } from "@/shared/visibility/profile";
export async function contextHints(c: Scope) {
  if (c.blocked?.includes("context")) return { keys: [], overview: "" };
  const keys = await db
    .select({ url: projectKeyPages.url, topic: projectKeyPages.topic })
    .from(projectKeyPages)
    .where(eq(projectKeyPages.projectId, c.projectId))
    .limit(50);
  const [section] = await db
    .select({ content: projectContextSections.content })
    .from(projectContextSections)
    .where(
      and(
        eq(projectContextSections.projectId, c.projectId),
        eq(projectContextSections.key, "business_overview"),
      ),
    )
    .limit(1);
  return { keys, overview: section?.content ?? "" };
}
export function hints(overview: string, evidence: string, market: string) {
  const compact = (s: string) => clean(s).replace(/[\s‌-]/g, "");
  const site = compact(evidence);
  const known = (s: string) =>
    s.length > 1 &&
    s.length < 72 &&
    /^[\p{L}\p{N} ‌-]+$/u.test(s) &&
    site.includes(compact(s));
  const name =
    overview
      .match(/^([\p{L} ‌-]{2,36}?)\s*(?:\(|،| در | شرکت | با | است)/u)?.[1]
      ?.trim() ?? "";
  const list =
    overview.match(
      /(?:خدمات|محصولات)\s+([^.\n]{3,260}?)(?:\s+ارائه|\s+عرضه|[.\n]|$)/,
    )?.[1] ?? "";
  const services = [
    ...new Set(
      list
        .split(/،|,|\/| و /)
        .map((item) => item.trim())
        .filter(known),
    ),
  ].slice(0, 20);
  return {
    name: known(name) ? name : "",
    services,
    regions:
      market && known(market) && overview.includes(market) ? [market] : [],
  };
}
