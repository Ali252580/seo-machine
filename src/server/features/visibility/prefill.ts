import { eq, and, desc } from "drizzle-orm";
import { db } from "@/db";
import { projects, projectKeyPages, audits, auditPages } from "@/db/schema";
import { getPersianCountryName } from "@/shared/keyword-locations";
import { publicUrl, type Scope } from "./scope";

function text(value: string | null | undefined, limit = 140) {
  const raw = value?.trim() ?? "";
  if (/https?:\/\/|@|(?:token|secret|password)\s*[:=]/i.test(raw)) return "";
  return raw.replace(/[<>|]/g, " ").replace(/\s+/g, " ").trim().slice(0, limit);
}
const aboutPath = /^(?:about(?:-us)?|درباره(?:[-‌ ]?ما)?)$/i;
const contactPath = /^(?:contact(?:-us)?|تماس(?:[-‌ ]?(?:با[-‌ ]?)?ما)?)$/i;
function path(url: string) {
  return decodeURIComponent(new URL(url).pathname).replace(/^\/|\/$/g, "");
}
function brand(title: string | null | undefined) {
  return (
    title
      ?.split(/\s*[|»«–—]\s*|\s+-\s+/)
      .map((v) => text(v))
      .find(
        (v) =>
          v &&
          v.length <= 45 &&
          !aboutPath.test(v) &&
          !contactPath.test(v) &&
          !/^(?:خانه|صفحه اصلی|home)$/i.test(v),
      ) ?? ""
  );
}
export async function prefill(c: Scope) {
  if (!c.manage) return null;
  const [project] = await db
    .select({
      name: projects.name,
      locale: projects.languageCode,
      market: projects.locationCode,
    })
    .from(projects)
    .where(
      and(
        eq(projects.id, c.projectId),
        eq(projects.organizationId, c.organizationId),
      ),
    );
  if (!project) return null;
  const items = await db
    .select({ id: audits.id, start: audits.startUrl })
    .from(audits)
    .where(
      and(eq(audits.projectId, c.projectId), eq(audits.status, "completed")),
    )
    .orderBy(desc(audits.startedAt))
    .limit(30);
  const audit = items.find((a) => publicUrl(a.start, c.host));
  const t = auditPages;
  const rows = audit
    ? await db
        .select({
          url: t.url,
          title: t.title,
          og: t.ogTitle,
          description: t.metaDescription,
          summary: t.ogDescription,
          meta: t.robotsMeta,
          header: t.xRobotsTag,
        })
        .from(t)
        .where(and(eq(t.auditId, audit.id), eq(t.statusCode, 200)))
        .orderBy(t.url)
        .limit(2000)
    : [];
  const visible = rows.filter(
    (p) =>
      publicUrl(p.url, c.host) &&
      !/\b(noindex|none)\b/i.test([p.meta, p.header].join(" ")),
  );
  const home = visible.find((p) => path(p.url) === "");
  const keys = await db
    .select({ url: projectKeyPages.url, topic: projectKeyPages.topic })
    .from(projectKeyPages)
    .where(eq(projectKeyPages.projectId, c.projectId))
    .limit(50);
  const valid = keys.filter(
    (k) =>
      publicUrl(k.url, c.host) &&
      (!audit || visible.some((p) => p.url === k.url)),
  );
  const all = [...visible, ...valid];
  const about = visible.find((p) => aboutPath.test(path(p.url)));
  const title = home?.title || home?.og;
  const name =
    brand(about?.title || about?.og) || brand(title) || text(project.name);
  const description = text(
    home?.description || home?.summary || about?.description || title,
    600,
  );
  const activity =
    text(title)
      .replace(name, "")
      .replace(/^[\s»«–—-]+|[\s»«–—-]+$/g, "")
      .trim() || description.slice(0, 140);
  const pages = valid
    .flatMap((k) => {
      const topic = text(
        k.topic || visible.find((p) => p.url === k.url)?.title,
      );
      return topic &&
        path(k.url) &&
        !aboutPath.test(path(k.url)) &&
        !contactPath.test(path(k.url))
        ? [{ url: k.url, topic, question: "" }]
        : [];
    })
    .slice(0, 47);
  return {
    name,
    latin: /^[a-z][a-z0-9 .-]*$/i.test(project.name) ? text(project.name) : "",
    locale: project.locale === "fa" ? "fa-IR" : project.locale,
    market: getPersianCountryName(project.market) ?? "",
    activity,
    description,
    about: all.find((p) => aboutPath.test(path(p.url)))?.url ?? "",
    contact: all.find((p) => contactPath.test(path(p.url)))?.url ?? "",
    pages,
  };
}
