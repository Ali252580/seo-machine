import { z } from "zod";
import { PROJECT_CONTEXT_SECTION_KEYS as keys } from "@/types/schemas/projectContext";
import { clusterLinkUrlKey, sameSitePage } from "./contentClusters";

const routes = [
  /about|درباره|معرفی شرکت/,
  /contact|تماس/,
  /services?|خدمات|اجرا/,
  /products?|محصول|فروشگاه/,
  /portfolio|projects?|gallery|نمونه کار|گالری/,
  /blog|article|مقال|چیست|راهنما/,
];
export function selectSources(domain: string, urls: string[]) {
  const home =
    new URL(domain.includes("://") ? domain : "https://" + domain).origin + "/";
  const unique = new Map<string, string>();
  for (const raw of [home, ...urls]) {
    try {
      const u = new URL(raw);
      if (
        !sameSitePage(u.href, domain) ||
        u.username ||
        u.password ||
        !/^https?:$/.test(u.protocol) ||
        u.search ||
        /\.(png|webp|jpg|pdf|svg|xml|zip|gif)$/i.test(u.pathname)
      )
        continue;
      if (
        /^\/(?:hello-world|sample-page|سلام-دنیا|برگه-نمونه|wp-admin|wp-login\.php|feed|cart|checkout)(?:\/|$)/i.test(
          decodeURIComponent(u.pathname),
        )
      )
        continue;
      u.hash = "";
      const k = clusterLinkUrlKey(u.href);
      if (k && !unique.has(k)) unique.set(k, u.href);
    } catch {
      continue;
    }
  }
  const pool = [...unique.values()];
  const chosen = new Set([home]);
  for (const pattern of routes) {
    const hits = pool.filter((url) => {
      try {
        return (
          !chosen.has(url) &&
          pattern.test(
            decodeURIComponent(new URL(url).pathname)
              .toLowerCase()
              .replace(/[-_\u200c]/g, " "),
          )
        );
      } catch {
        return false;
      }
    });
    const match = hits.find((x) => /[آ-ی]/.test(decodeURI(x))) ?? hits[0];
    if (match) chosen.add(match);
  }
  return [...new Set([...chosen, ...pool])].slice(0, 10);
}
const role = z.enum([
  "معرفی",
  "خدمات",
  "محصول",
  "مقاله",
  "نمونه کار",
  "تماس",
  "دسته‌بندی",
  "نامشخص",
]);
const excerpt = z.object({
  id: z.number().int(),
  quote: z.string().min(6).max(220),
});
export const profileOutput = z.object({
  pages: z.array(
    excerpt.extend({
      primary: role,
      secondary: z.array(role),
      uncertain: z.boolean(),
    }),
  ),
  fields: z.array(
    z.object({
      key: z.enum(keys),
      summary: z.string().max(800),
      question: z.string().max(240),
      choices: z.array(z.string().max(250)).max(3),
      conflict: z.boolean(),
      sources: z.array(excerpt),
    }),
  ),
});
type Sample = { url: string; title: string | null; text: string };
type Section = {
  key: (typeof keys)[number];
  content: string;
  updatedAt: string;
  updatedBy: "user" | "sam" | "mcp";
};
const clean = (v: string) => v.replace(/\s+/g, " ").trim();
export function groundProfile(
  domain: string,
  samples: Sample[],
  sections: Section[],
  result: z.infer<typeof profileOutput>,
) {
  function source({ id, quote }: z.infer<typeof excerpt>) {
    const p = samples[id];
    return p &&
      sameSitePage(p.url, domain) &&
      clean(quote).length >= 6 &&
      clean(p.text).includes(clean(quote))
      ? [{ url: p.url, title: p.title || new URL(p.url).hostname, quote }]
      : [];
  }
  const pages = result.pages.flatMap((p) =>
    source(p).map((s) => ({
      ...s,
      primary: p.primary,
      secondary: p.secondary.filter((r) => r !== p.primary),
      uncertain: p.uncertain || p.primary === "نامشخص",
    })),
  );
  const fields = keys.map((key) => {
    const field = result.fields.find((f) => f.key === key);
    const sources = field?.sources.flatMap(source) ?? [];
    const current = sections.find((s) => s.key === key);
    const valid =
      !!sources.length &&
      sources.length === field?.sources.length &&
      sources.every((s) => pages.some((p) => p.url === s.url && !p.uncertain));
    return {
      key,
      version: current?.updatedAt ?? "",
      sources,
      summary: valid ? field.summary : "",
      conflict: !!field?.conflict && sources.length > 0,
      question: field?.question ?? "",
      choices: field?.choices ?? [],
    };
  });
  return { domain, pages, fields, updated: new Date().toISOString() };
}
export type SiteProfile = ReturnType<typeof groundProfile>;
export function resolved(field: SiteProfile["fields"][number], row?: Section) {
  return (
    row?.updatedBy === "user" &&
    (!field.conflict || field.version !== row.updatedAt)
  );
}
export function reliableSections(rows: Section[], profile?: SiteProfile) {
  if (!profile) return rows;
  return profile.fields.flatMap<Section>((f) => {
    const row = rows.find((r) => r.key === f.key);
    if (row && resolved(f, row)) return [row];
    if (f.conflict || !f.summary) return [];
    return [
      {
        key: f.key,
        content: f.summary,
        updatedAt: profile.updated,
        updatedBy: "sam" as const,
      },
    ];
  });
}

const citation = z.object({
  url: z
    .string()
    .url()
    .regex(/^https?:\/\//i),
  title: z.string(),
  quote: z.string(),
});
export const storedProfile = z.object({
  domain: z.string(),
  updated: z.string(),
  pages: z.array(
    citation.extend({
      primary: role,
      secondary: z.array(role),
      uncertain: z.boolean(),
    }),
  ),
  fields: z.array(
    profileOutput.shape.fields.element.extend({
      version: z.string(),
      sources: z.array(citation),
    }),
  ),
});
