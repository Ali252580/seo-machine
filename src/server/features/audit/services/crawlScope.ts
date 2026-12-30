import { AppError } from "@/server/lib/errors";
import { initialNodeCrawlState, enqueueNodePage } from "./nodeCrawlState";
import { savedCrawl } from "./auditCoverage";
import { db } from "@/db";
import { audits, projectKeyPages } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
export type CrawlScope = "full" | "sitemap" | "key" | "resume" | "list";
export function scopeQueue(
  startUrl: string,
  scope: CrawlScope,
  urls: string[],
) {
  const state = initialNodeCrawlState(startUrl);
  if (scope === "full") return state;
  state.scope = scope;
  state.seen = [];
  state.pending = [];
  if (scope === "sitemap") return state;
  state.sitemaps = [];
  const origin = new URL(startUrl).origin;
  for (const raw of urls) {
    if (!URL.canParse(raw)) continue;
    const u = new URL(raw);
    if (u.username || u.password || u.origin !== origin || u.search) continue;
    enqueueNodePage(state, u.href, origin, null, false);
  }
  if (
    !state.pending.length ||
    (scope === "list" && new Set(urls).size !== state.pending.length)
  )
    throw new AppError(
      "VALIDATION_ERROR",
      "فهرست خالی یا نامعتبر است. نشانی‌های کامل و بدون پارامتر از همین سایت وارد کنید.",
    );
  return state;
}
export async function prepareCrawl(
  projectId: string,
  startUrl: string,
  scope: CrawlScope = "full",
  urls: string[] = [],
) {
  if (scope === "key") {
    const keys = await db
      .select({ url: projectKeyPages.url })
      .from(projectKeyPages)
      .where(eq(projectKeyPages.projectId, projectId));
    return scopeQueue(
      startUrl,
      scope,
      keys.map((k) => k.url),
    );
  }
  if (scope === "resume") {
    const [last] = await db
      .select({ config: audits.config })
      .from(audits)
      .where(
        and(eq(audits.projectId, projectId), eq(audits.status, "completed")),
      )
      .orderBy(desc(audits.startedAt))
      .limit(1);
    const pending = last && savedCrawl(last.config)?.pending;
    if (!pending?.length)
      throw new AppError(
        "VALIDATION_ERROR",
        "در آخرین ممیزی صفحه‌ای در انتظار نیست.",
      );
    return scopeQueue(
      startUrl,
      scope,
      pending.map((p) => p.url),
    );
  }
  return scopeQueue(startUrl, scope, urls);
}
