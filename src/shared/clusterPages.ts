import { pageTypeSchema } from "./clusterPageType";
import { z } from "zod";

const pillarTopicsSchema = z
  .array(z.string().trim().min(1).max(100))
  .max(50)
  .optional();
export const clusterPageSchema = z.object({
  bodyWords: z.number().int().nonnegative().optional(),
  bodyTerms: z.array(z.string().max(48)).max(160).optional(),
  bodyKind: z.enum(["text", "visual", "thin"]).optional(),
  pageType: pageTypeSchema.optional(),
  url: z.string().url().max(1000),
  title: z.string().min(1).max(180),
});
export const contentClustersSchema = z
  .array(
    z.object({
      pillar: clusterPageSchema.extend({ pillarTopics: pillarTopicsSchema }),
      pages: z.array(clusterPageSchema).max(20),
      planned: z.array(z.string().trim().min(2).max(100)).max(20).optional(),
    }),
  )
  .max(20);
export type ContentCluster = z.infer<typeof contentClustersSchema>[number];
const discoverySource = z.enum([
  "gsc",
  "sitemap",
  "home",
  "wordpress",
  "navigation",
  "category",
  "file",
]);
export const discoveryLabels: Record<
  z.infer<typeof discoverySource>,
  string
> = {
  gsc: "سرچ کنسول",
  sitemap: "نقشهٔ سایت",
  home: "صفحهٔ شروع سایت",
  wordpress: "وردپرس",
  navigation: "منوی سایت",
  category: "دسته‌بندی سایت",
  file: "فایل واردشده",
};
export const discoveredClusterPageSchema = clusterPageSchema.extend({
  pillarTopics: pillarTopicsSchema,
  canonicalUrl: z.string().url().max(1000).optional(),
  sources: z.array(discoverySource).optional(),
  gsc: z
    .object({
      terms: z.array(z.string()).max(500),
      start: z.string(),
      end: z.string(),
    })
    .optional(),
  kind: z.enum(["category", "navigation", "article"]).optional(),
  categoryLevel: z.enum(["root", "child"]).optional(),
  parentUrl: z.string().url().optional(),
  categoryUrls: z.array(z.string().url()).optional(),
});
export type DiscoveredClusterPage = z.infer<typeof discoveredClusterPageSchema>;

export function mergeDiscoveredPages(pages: DiscoveredClusterPage[]) {
  const merged = new Map<string, DiscoveredClusterPage>();
  for (const page of pages) {
    const previous = merged.get(page.url);
    merged.set(page.url, {
      ...previous,
      ...page,
      ...(page.pageType || previous?.pageType
        ? { pageType: page.pageType ?? previous?.pageType }
        : {}),
      ...(previous?.sources || page.sources
        ? {
            sources: [
              ...new Set([
                ...(previous?.sources ?? []),
                ...(page.sources ?? []),
              ]),
            ],
          }
        : {}),
      kind:
        previous?.kind === "category"
          ? "category"
          : previous?.kind === "article" && page.kind === "navigation"
            ? "article"
            : (page.kind ?? previous?.kind),
      ...(previous?.categoryUrls?.length || page.categoryUrls?.length
        ? {
            categoryUrls: [
              ...new Set([
                ...(previous?.categoryUrls ?? []),
                ...(page.categoryUrls ?? []),
              ]),
            ],
          }
        : {}),
    });
  }
  return [...merged.values()];
}

export function clusterSearchTopic(input: string): string {
  const value = input.trim();
  if (!/^https?:\/\//i.test(value)) return value;
  try {
    const url = new URL(value);
    const slug = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
    return decodeURIComponent(slug).replace(/[-_]+/g, " ").trim();
  } catch {
    return value;
  }
}

export function sameSitePage(raw: string, domain: string): boolean {
  try {
    const url = new URL(raw);
    const site = new URL(domain.includes("://") ? domain : `https://${domain}`);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.hostname.replace(/^www\./, "") === site.hostname.replace(/^www\./, "")
    );
  } catch {
    return false;
  }
}

// Ignore CMS internals in automatic content planning without removing stored data.
export function isEditorialPage(raw: string) {
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password)
      return false;
    const path = decodeURI(url.pathname);
    if (
      /(?:^|\/)(?:fusion_tb_category|fusion_tb_section|fusion_template|element_category|elementor_library|wp-json|wp-admin|wp-login\.php|wp-includes|wp-content\/(?:themes|plugins)|xmlrpc\.php)(?:\/|$)/i.test(
        path,
      )
    )
      return false;
    if (/\/(?:feed|checkout|cart|my-account|login)(?:-\d+)?\/?$/i.test(path))
      return false;
    return (
      !url.searchParams.has("elementor-preview") &&
      !url.searchParams.has("add-to-cart") &&
      url.searchParams.get("preview") !== "true"
    );
  } catch {
    return false;
  }
}

export function matchesClusterPage(
  page: DiscoveredClusterPage,
  search: string,
) {
  const raw = search.trim().toLowerCase();
  if (!raw || page.url.toLowerCase().includes(raw)) return true;
  const term = normalizeTopicText(raw);
  if (!term) return false;
  return [
    page.title,
    clusterSearchTopic(page.url),
    ...(page.gsc?.terms ?? []),
  ].some((value) => normalizeTopicText(value).includes(term));
}

export const titleStopWords = new Set(
  "برای درباره راهنمای مقاله بهترین چیست چگونه های است با از در به و the and for with guide how".split(
    " ",
  ),
);
export function normalizeTopicText(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/<[^>]*>/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\p{M}\u0640]/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function sameTopicTitle(keyword: string, label: string) {
  const target = normalizeTopicText(keyword);
  const value = normalizeTopicText(label);
  if (!target || !value) return false;
  if (` ${value} `.includes(` ${target} `)) return true;
  const targetTerms = new Set(
    target.split(" ").filter((word) => !titleStopWords.has(word)),
  );
  const pageTerms = new Set(
    value.split(" ").filter((word) => !titleStopWords.has(word)),
  );
  // Sharing the head term (e.g. «روف گاردن») still allows distinct questions
  // about cost and irrigation. Reordered modifiers can describe the same intent.
  return (
    targetTerms.size >= 2 &&
    [...targetTerms].every((word) => pageTerms.has(word))
  );
}
const words = (title: string) =>
  new Set(
    title
      .replace(/<[^>]*>/g, " ")
      .replace(/[ي]/g, "ی")
      .replace(/ك/g, "ک")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2 && !titleStopWords.has(word)),
  );
// shortcut: title words only; use content evidence when semantic relevance is required.
export function titleOverlap(left: string, right: string) {
  const terms = words(left);
  return [...words(right)].filter((word) => terms.has(word)).length;
}
export function clusterLinkUrlKey(
  value: string,
  base?: string,
): string | undefined {
  try {
    const url = new URL(value, base);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password)
      return undefined;
    for (const name of Array.from(url.searchParams.keys())) {
      if (/^(utm_|gclid$|fbclid$|msclkid$)/i.test(name))
        url.searchParams.delete(name);
    }
    return `${url.host.replace(/^www\./, "")}${decodeURI(url.pathname.replace(/%[\da-f]{2}/gi, (escape) => escape.toUpperCase())).replace(/\/+$/, "")}${url.search}`;
  } catch {
    return undefined;
  }
}

export function clusterLinkSources(cluster: ContentCluster) {
  const seen = new Set<string>();
  return [cluster.pillar, ...cluster.pages].filter((page) => {
    const key = clusterLinkUrlKey(page.url);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
