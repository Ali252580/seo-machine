import { eq, and, desc } from "drizzle-orm";
import { db } from "@/db";
import { projects, audits, auditPages } from "@/db/schema";
import { getPersianCountryName } from "@/shared/keyword-locations";
import { contextHints, hints } from "./brandHints";
import { urlKey } from "./urls";
import { publicUrl, type Scope } from "./scope";

function text(value: string | null | undefined, limit = 140) {
  const raw =
    value
      ?.replaceAll("&#8230;", "…")
      .replace(/[\u202A-\u202E]/g, "")
      .trim() ?? "";
  if (/https?:\/\/|@|(?:token|secret|password)\s*[:=]/i.test(raw)) return "";
  return raw.replace(/[<>|]/g, " ").replace(/\s+/g, " ").trim().slice(0, limit);
}
const aboutPath = /^(?:about(?:-us)?|درباره(?:[-‌ ]?ما)?)$/i;
const contactPath = /^(?:contact(?:-us)?|تماس(?:[-‌ ]?(?:با[-‌ ]?)?ما)?)$/i;
function normal(url: string) {
  return urlKey(new URL(url).href);
}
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
export async function brandProject(c: Scope) {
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
  return {
    projectName: text(project.name),
    locale: project.locale === "fa" ? "fa-IR" : project.locale,
    market: getPersianCountryName(project.market) ?? "",
  };
}
export async function prefill(c: Scope) {
  const project = await brandProject(c);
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
          status: t.statusCode,
          title: t.title,
          og: t.ogTitle,
          description: t.metaDescription,
          summary: t.ogDescription,
          meta: t.robotsMeta,
          header: t.xRobotsTag,
        })
        .from(t)
        .where(eq(t.auditId, audit.id))
        .orderBy(t.url)
        .limit(2000)
    : [];
  const visible = rows.filter(
    (p) =>
      p.status === 200 &&
      publicUrl(p.url, c.host) &&
      !/\b(noindex|none)\b/i.test([p.meta, p.header].join(" ")),
  );
  const home = visible.find((p) => path(p.url) === "");
  const { keys, overview } = await contextHints(c);
  const allowed = new Set(visible.map((p) => normal(p.url)));
  const seen = new Set(
    rows.filter((p) => publicUrl(p.url, c.host)).map((p) => normal(p.url)),
  );
  const valid = keys.filter(
    (k) =>
      publicUrl(k.url, c.host) &&
      (!seen.has(normal(k.url)) || allowed.has(normal(k.url))),
  );
  const all = [...visible, ...valid];
  const about = visible.find((p) => aboutPath.test(path(p.url)));
  const title = home?.title || home?.og;
  const market = project.market;
  const info = hints(
    overview,
    visible
      .map((p) => [p.title, p.description, p.og].join(" "))
      .join(" ")
      .slice(0, 120000),
    market,
  );
  const name =
    info.name ||
    brand(about?.title || about?.og) ||
    brand(title) ||
    project.projectName;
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
        (
          k.topic ||
          visible.find((p) => normal(p.url) === normal(k.url))?.title ||
          path(k.url).replaceAll("-", " ")
        ).split("»")[0],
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
    projectName: project.projectName,
    name,
    latin: /^[a-z][a-z0-9 .-]*$/i.test(project.projectName)
      ? project.projectName
      : "",
    locale: project.locale,
    market,
    services: info.services,
    regions: info.regions,
    activity,
    description,
    about: all.find((p) => aboutPath.test(path(p.url)))?.url ?? "",
    contact: all.find((p) => contactPath.test(path(p.url)))?.url ?? "",
    pages,
  };
}
