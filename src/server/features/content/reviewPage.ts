import { load } from "cheerio";
import { readSetupPage } from "@/server/lib/scrape";
import {
  clusterLinkUrlKey,
  sameSitePage,
  clusterLinkTargets,
} from "@/shared/contentClusters";
import { AppError } from "@/server/lib/errors";
import { readContentClusters } from "./contentClusters";
import { ProjectContextService } from "../project-context/services/ProjectContextService";
import { clusterLinkEvidence } from "./clusterLinkEvidence";
import { linkChanges } from "@/shared/siteRevisions";

import { and, eq, like } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as table } from "@/db/schema";
import { applyRevision, factChanges, type Edit } from "@/shared/siteRevisions";
const prefix = "system:semantic-index-revision:";
type Version = { url: string; original: string; html: string; applied: Edit[] };
export async function savedReviews(id: string, domain: string) {
  const rows = await db
    .select({ content: table.content })
    .from(table)
    .where(and(eq(table.projectId, id), like(table.key, prefix + "%")));
  return rows.flatMap((r) => {
    const v = JSON.parse(r.content) as Version;
    return sameSitePage(v.url, domain)
      ? v.applied.map((e) => ({ ...e, source: v.url }))
      : [];
  });
}
async function version(id: string, url: string) {
  const key = prefix + clusterLinkUrlKey(url);
  const [row] = await db
    .select({ content: table.content })
    .from(table)
    .where(and(eq(table.projectId, id), eq(table.key, key)))
    .limit(1);
  return { key, raw: row?.content ?? null };
}
export async function saveReview(
  id: string,
  domain: string,
  url: string,
  snapshot: string,
  edit: Edit,
) {
  const page = await reviewPage(id, domain, url);
  const { raw, key } = await version(id, url);
  if (raw !== page.raw) throw new AppError("CONFLICT");
  const prev: Version = raw
    ? JSON.parse(raw)
    : { original: page.html, html: page.html, url, applied: [] };
  if (prev.original !== page.html || prev.html !== snapshot)
    throw new AppError("CONFLICT");
  if (edit.url) {
    if (
      !page.changes.some(
        (e) =>
          e.url === edit.url &&
          e.before === edit.before &&
          e.after === edit.after &&
          e.start +
            prev.applied.reduce(
              (sum, x) =>
                sum +
                (x.start < e.start ? x.after.length - x.before.length : 0),
              0,
            ) ===
            edit.start,
      ) ||
      prev.applied.some((x) => x.url === edit.url)
    )
      throw new AppError("CONFLICT");
  } else {
    const ctx = await ProjectContextService.getProjectContext(id);
    if (
      !factChanges(prev.html, edit.before, edit.after).some(
        (e) =>
          e.start === edit.start &&
          e.before === edit.before &&
          e.after === edit.after,
      ) ||
      /[<>&]/.test(edit.before + edit.after) ||
      !ctx.sections.some(
        (s) => s.updatedBy === "user" && s.content.includes(edit.after),
      )
    )
      throw new AppError("CONFLICT");
  }
  if (edit.end !== edit.start + edit.before.length)
    throw new AppError("VALIDATION_ERROR");
  const content = JSON.stringify({
    ...prev,
    html: applyRevision(prev.html, snapshot, edit),
    applied: [...prev.applied, edit],
  });
  const values = {
    content,
    updatedAt: new Date().toISOString(),
    updatedBy: "user" as const,
  };
  const rows = raw
    ? await db
        .update(table)
        .set(values)
        .where(
          and(
            eq(table.projectId, id),
            eq(table.key, key),
            eq(table.content, raw),
          ),
        )
        .returning({ key: table.key })
    : await db
        .insert(table)
        .values({ ...values, key, projectId: id })
        .onConflictDoNothing()
        .returning({ key: table.key });
  if (!rows.length || (await version(id, url)).raw !== content)
    throw new AppError("CONFLICT");
  return true;
}
// Keep public markup inert. Only exact, plain paragraphs in the main content
// can become patch locations. Nothing from this response is rendered as HTML.
export async function reviewPage(id: string, domain: string, url: string) {
  const groups = await readContentClusters(id);
  const context = await ProjectContextService.getProjectContext(id, true);
  const group = groups.find((g) =>
    [g.pillar, ...g.pages].some((p) => p.url === url),
  );
  if (
    !sameSitePage(url, domain) ||
    (!group &&
      !context.keyPages.some((p) => p.url === url) &&
      !context.profile?.pages.some((p) => p.url === url))
  )
    throw new AppError("VALIDATION_ERROR");
  let raw = "";
  await readSetupPage(url, domain, (html) => {
    raw = html;
  });
  if (!raw) throw new AppError("UPSTREAM_UNAVAILABLE");
  const $ = load(raw);
  $(
    "nav,aside,footer,header,script,style,form,[hidden],[aria-hidden=true],.related-posts,.comments-area,.breadcrumb,.sidebar,.menu,.toc",
  ).remove();
  const main = $(".entry-content,.post-content,[itemprop=articleBody]").first();
  const article = main.length ? main : $("main,article,[role=main]").first();
  const html = article.html() ?? "";
  if (!html || html.length > 600000) throw new AppError("VALIDATION_ERROR");
  const eligible = new Set(
    group
      ? clusterLinkEvidence(raw, group, url)
          ?.filter((t) => t.status === "missing" && t.context)
          .map((t) => clusterLinkUrlKey(t.url))
      : [],
  );
  const targets = group
    ? clusterLinkTargets(group, url).filter((t) =>
        eligible.has(clusterLinkUrlKey(t.url)),
      )
    : [];
  const changes = article
    .find("p")
    .toArray()
    .flatMap((p) => {
      if ($(p).children().length) return [];
      const block = $.html(p);
      const text = $(p).html() ?? "";
      const start = html.indexOf(block);
      if (
        start < 0 ||
        html.lastIndexOf(block) !== start ||
        !text.trim() ||
        text.length > 3000
      )
        return [];
      const pos = start + block.indexOf(">") + 1;
      return linkChanges("<p>" + text + "</p>", targets, domain, url).map(
        (e) => ({ ...e, start: pos + e.start - 3, end: pos + e.end - 3 }),
      );
    });
  return {
    html,
    raw: (await version(id, url)).raw,
    changes: changes
      .filter((e, i) => changes.findIndex((x) => x.url === e.url) === i)
      .slice(0, 6),
  };
}
