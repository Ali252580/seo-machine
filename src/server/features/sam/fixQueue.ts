import { and, asc, desc, eq, isNull, like, lte } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as sections, projects } from "@/db/schema";
import { fixSchema, decide, propose, type Fix } from "@/shared/seoFix";
import { checkFix, inspectFix, nextCheck } from "./fixMonitor";

import type { PeriodicRecommendations } from "./recommendationSnapshot";

const prefix = "system:seo-fix:";
const active = prefix + "active:";
const select = {
  projectId: sections.projectId,
  key: sections.key,
  content: sections.content,
};
type Row = { projectId: string; key: string; content: string };
function parse(row: Row) {
  return fixSchema.parse(JSON.parse(row.content));
}
function allowed(domain: string | null, page: string) {
  if (!domain) return false;
  try {
    const u = new URL(page);
    return (
      !u.username &&
      !u.password &&
      !u.port &&
      ["http:", "https:"].includes(u.protocol) &&
      u.hostname.replace(/^www\./, "") ===
        new URL(
          domain.includes("://") ? domain : "https://" + domain,
        ).hostname.replace(/^www\./, "")
    );
  } catch {
    return false;
  }
}
function keyFor(page: string) {
  const url = new URL(page);
  url.hash = "";
  return active + url.href.replace(/\/$/u, "");
}
export async function queueFixes(
  projectId: string,
  items: PeriodicRecommendations["items"],
) {
  return storeFixes(
    projectId,
    items.flatMap((item) => {
      if (
        item.auditId &&
        (!item.origin || (item.validity && item.validity !== "valid"))
      )
        return [];
      const fix = propose(item, new Date().toISOString(), crypto.randomUUID());
      return fix ? [fix] : [];
    }),
  );
}
async function storeFixes(projectId: string, fixes: Fix[]) {
  if (!fixes.length) return false;
  const [project] = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project?.domain) return false;
  const history = await listFixes(projectId, project.domain);
  let added = false;
  for (const fix of fixes) {
    if (!allowed(project.domain, fix.page) || fix.page.length > 600) continue;
    if (
      history.some(
        (old) =>
          keyFor(old.page) === keyFor(fix.page) &&
          JSON.stringify(old.titles) === JSON.stringify(fix.titles) &&
          old.originalTitle === fix.originalTitle &&
          old.title === fix.title &&
          JSON.stringify(old.rewrite) === JSON.stringify(fix.rewrite),
      )
    )
      continue;
    const inserted = await db
      .insert(sections)
      .values({
        projectId,
        key: keyFor(fix.page),
        title: null,
        content: JSON.stringify(fix),
        updatedAt: fix.created,
        updatedBy: "sam",
      })
      .onConflictDoNothing()
      .returning({ key: sections.key });
    if (inserted.length) added = true;
  }
  return added;
}
export function titleConflict(page: string, titles: string[]): Fix | null {
  if (
    titles.length < 2 ||
    titles.length > 10 ||
    titles.some((value) => !value || value.length > 240 || /[<>]/u.test(value))
  )
    return null;
  const title = titles.reduce((a, b) => (a.length <= b.length ? a : b));
  return {
    page,
    titles,
    id: crypto.randomUUID(),
    created: new Date().toISOString(),
    title,
    originalTitle: titles[0],
    rewrite: null,
    state: "review",
    results: [],
    evidence:
      "در سربرگ صفحه " +
      titles.length.toLocaleString("fa-IR") +
      " تگ عنوان وجود دارد.",
    reason:
      "کوتاه‌ترین عنوان موجود برای بررسی انتخاب شده است. در قالب یا افزونه فقط یک تگ عنوان نگه دارید.",
  };
}
export async function scanTitles(
  projectId: string,
  domain: string | null,
  page: string,
) {
  if (!allowed(domain, page) || page.length > 600) return "outside";
  const source = await inspectFix(page);
  if (!source?.titles) return "offline";
  const fix = titleConflict(page, source.titles);
  if (!fix) return source.titles.length > 1 ? "uncertain" : "clear";
  return (await storeFixes(projectId, [fix])) ? "added" : "known";
}
export async function scanPriorityPage(
  projectId: string,
  rows: { page: string }[],
) {
  return scanOne(
    projectId,
    rows.map((row) => row.page),
  ).catch((error) => console.error("[title scan]", error));
}
async function scanOne(projectId: string, pages: string[]) {
  const [project] = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project?.domain) return;
  const urls = [
    ...new Set(pages.filter((page) => allowed(project.domain, page))),
  ].slice(0, 20);
  const origin = project.domain.includes("://")
    ? project.domain
    : "https://" + project.domain;
  const index = Math.floor(Date.now() / 604800000) % Math.max(1, urls.length);
  return scanTitles(projectId, project.domain, urls[index] ?? origin);
}
export async function listFixes(projectId: string, domain: string | null) {
  const rows = await db
    .select(select)
    .from(sections)
    .where(
      and(eq(sections.projectId, projectId), like(sections.key, prefix + "%")),
    )
    .orderBy(asc(sections.key), desc(sections.updatedAt));
  return rows.map(parse).filter((fix) => allowed(domain, fix.page));
}
async function save(row: Row, fix: Fix, now: Date, by: "user" | "sam") {
  const closed = ["complete", "dismissed", "stale"].includes(fix.state);
  const result = await db
    .update(sections)
    .set({
      key: closed ? prefix + "history:" + fix.id : row.key,
      title: nextCheck(fix, now),
      content: JSON.stringify(fix),
      updatedAt: now.toISOString(),
      updatedBy: by,
    })
    .where(
      and(
        eq(sections.projectId, row.projectId),
        eq(sections.key, row.key),
        eq(sections.content, row.content),
      ),
    )
    .returning({ key: sections.key });
  return result.length > 0;
}
async function monitor(row: Row, domain: string, fix: Fix, now: Date) {
  try {
    return await checkFix(row.projectId, fix, domain, now);
  } catch {
    return {
      ...fix,
      note: "بررسی انجام نشد. اتصال سایت و سرچ کنسول را بررسی کنید.",
    };
  }
}
export async function actOnFix(
  projectId: string,
  domain: string | null,
  userId: string,
  id: string,
  action: "approve" | "dismiss" | "check",
) {
  const rows = await db
    .select(select)
    .from(sections)
    .where(
      and(eq(sections.projectId, projectId), like(sections.key, active + "%")),
    );
  const row = rows.find((entry) => parse(entry).id === id);
  if (!row || !domain) return "changed";
  const fix = parse(row);
  if (
    !allowed(domain, fix.page) ||
    (action === "approve" && fix.state !== "review")
  )
    return "changed";
  const now = new Date();
  let next: Fix;
  if (action === "check") {
    if (!["draft", "tracking"].includes(fix.state)) return "changed";
    next = await monitor(row, domain, fix, now);
  } else {
    const source =
      action === "approve" ? await inspectFix(fix.page) : undefined;
    if (action === "approve" && !source) return "offline";
    next = decide(fix, action, userId, now.toISOString(), source);
  }
  if (!(await save(row, next, now, "user"))) return "changed";
  return next.state === "stale" ? "stale" : "ok";
}
export async function runFixMonitor() {
  const now = new Date();
  const rows = await db
    .select({ ...select, domain: projects.domain })
    .from(sections)
    .innerJoin(projects, eq(projects.id, sections.projectId))
    .where(
      and(
        isNull(projects.archivedAt),
        like(sections.key, active + "%"),
        lte(sections.title, now.toISOString()),
      ),
    )
    .orderBy(asc(sections.title))
    .limit(8);
  const results = await Promise.allSettled(
    rows.map(async (row) => {
      const fix = parse(row);
      const next =
        row.domain && allowed(row.domain, fix.page)
          ? await monitor(row, row.domain, fix, now)
          : { ...fix, state: "stale" as const };
      return save(row, next, now, "sam");
    }),
  );
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}
