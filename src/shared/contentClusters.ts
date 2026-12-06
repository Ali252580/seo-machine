import { z } from "zod";
import { sort } from "remeda";

export const clusterPageSchema = z.object({
  url: z.string().url().max(1000),
  title: z.string().min(1).max(180),
});
export const contentClustersSchema = z
  .array(
    z.object({
      pillar: clusterPageSchema,
      pages: z.array(clusterPageSchema).min(1).max(20),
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

const titleStopWords = new Set(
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
/** Title overlap is a suggestion, never SERP validation. */
export function clusterLinkTargets(cluster: ContentCluster, sourceUrl: string) {
  if (sourceUrl === cluster.pillar.url) return cluster.pages;
  const source = cluster.pages.find((page) => page.url === sourceUrl);
  if (!source) return [];
  const related = sort(
    cluster.pages
      .filter((page) => page.url !== sourceUrl)
      .map((page) => ({ page, score: titleOverlap(source.title, page.title) }))
      .filter(({ score }) => score > 0),
    (a, b) => b.score - a.score,
  )
    .slice(0, 2)
    .map(({ page }) => page);
  return [cluster.pillar, ...related];
}

export function clusterRelation(
  pillar: DiscoveredClusterPage,
  page: DiscoveredClusterPage,
) {
  if (page.categoryUrls?.includes(pillar.url)) return "عضو دسته‌بندی";
  if (page.parentUrl === pillar.url) return "زیر‌دستهٔ ثبت‌شده";
  const overlap = titleOverlap(pillar.title, page.title);
  return overlap
    ? `${overlap} واژهٔ موضوعی مشترک`
    : "ارتباط نیازمند بررسی دستی";
}

export function suggestClusterPages(
  pillar: DiscoveredClusterPage,
  pages: DiscoveredClusterPage[],
) {
  const ranked = pages
    .filter((page) => page.url !== pillar.url)
    .map((page) => ({
      page,
      score:
        pillar.kind === "category" &&
        (page.categoryUrls?.includes(pillar.url) ||
          page.parentUrl === pillar.url)
          ? 100 + titleOverlap(pillar.title, page.title)
          : page.kind === "category" || page.kind === "navigation"
            ? 0
            : titleOverlap(pillar.title, page.title),
    }))
    .filter(({ score }) => score > 0);
  return sort(ranked, (a, b) => b.score - a.score)
    .slice(0, 20)
    .map(({ page }) => page);
}

/** Draft groups from labels only; users confirm the pillar and intent before saving. */
export function suggestContentClusters(pages: DiscoveredClusterPage[]) {
  const categories = pages.filter((page) => page.kind === "category");
  const groups: ContentCluster[] = categories
    .map((pillar) => ({ pillar, pages: suggestClusterPages(pillar, pages) }))
    .filter((group) => group.pages.length > 0)
    .slice(0, 20);
  const assigned = new Set(
    groups.flatMap((group) => [
      group.pillar.url,
      ...group.pages.map((page) => page.url),
    ]),
  );
  let remaining = [
    ...new Map(
      pages
        .filter(
          (page) =>
            (!page.kind || page.kind === "article") && !assigned.has(page.url),
        )
        .map((page) => [page.url, page]),
    ).values(),
  ];
  while (remaining.length > 1 && groups.length < 20) {
    let best: ContentCluster | null = null;
    for (const pillar of remaining) {
      const related = suggestClusterPages(pillar, remaining);
      if (
        related.length &&
        (!best ||
          related.length > best.pages.length ||
          (related.length === best.pages.length &&
            pillar.title.length < best.pillar.title.length))
      ) {
        best = { pillar, pages: related };
      }
    }
    if (!best) break;
    groups.push(best);
    const used = new Set([
      best.pillar.url,
      ...best.pages.map((page) => page.url),
    ]);
    remaining = remaining.filter((page) => !used.has(page.url));
  }
  return groups;
}
