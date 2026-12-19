import { supportsTopic } from "./clusterEvidence";
import { z } from "zod";
import { formatFor, formats, goals, topicKey } from "./keywordStrategy";
import {
  clusterLinkUrlKey,
  clusterSearchTopic,
  normalizeTopicText,
  isEditorialPage,
  sameSitePage,
  type DiscoveredClusterPage,
} from "./contentClusters";
import { phraseKey } from "./iranKeywordResearch";

const id = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_-]+$/);
const group = z.object({
  head: id,
  terms: z.array(id).max(49),
  format: z.enum([
    "guide",
    "article",
    "service",
    "product",
    "gallery",
    "comparison",
  ]),
});
export const keywordPlanInput = z
  .object({
    projectId: z.string().min(1),
    goal: z.enum(["sales", "growth", "coverage"]),
    groups: z.array(group).min(1).max(50),
  })
  .refine((value) => {
    const ids = value.groups.flatMap((g) => [g.head, ...g.terms]);
    return ids.length <= 50 && new Set(ids).size === ids.length;
  });
const label = z.string().trim().min(1).max(100);
export const keywordPlanSchema = z.object({
  id,
  goal: z.enum(["sales", "growth", "coverage"]),
  createdAt: z.string(),
  execution: z
    .object({
      domain: z.string(),
      revision: z.number().int().positive(),
      startedAt: z.string(),
      history: z
        .array(
          z.object({
            status: z.enum(["accepted", "skipped"]),
            at: z.string(),
            words: z.number().optional(),
            target: z.string().optional(),
            title: z.string().optional(),
          }),
        )
        .max(50),
      active: z
        .object({
          target: z.string().url().optional(),
          title: z.string(),
          brief: z.string().max(400),
          mode: z.enum(["article", "page"]),
        })
        .optional(),
    })
    .optional(),
  locationCode: z.number(),
  languageCode: z.string(),
  pages: z
    .array(
      z.object({
        keyword: label,
        secondary: z.array(label).max(49),
        format: group.shape.format,
      }),
    )
    .min(1)
    .max(50),
});
export type KeywordPlan = z.infer<typeof keywordPlanSchema>;
type Entry = KeywordPlan["pages"][number];
export type Assignment = {
  head: string;
  terms: string[];
  format: Entry["format"];
};
export function planAssignments(
  terms: { id: string; keyword: string }[],
  pillar: string,
  mapping: Record<string, string>,
  types: Record<string, Entry["format"]>,
): Assignment[] {
  const ordered = terms
    .filter((t) => t.id === pillar)
    .concat(terms.filter((t) => t.id !== pillar));
  return ordered
    .filter((term) => mapping[term.id] === term.id)
    .map((term) => ({
      head: term.id,
      terms: terms
        .filter((t) => t.id !== term.id && mapping[t.id] === term.id)
        .map((t) => t.id),
      format:
        types[term.id] ??
        (term.id === pillar && formatFor(term.keyword) === "article"
          ? "guide"
          : formatFor(term.keyword)),
    }));
}

export function assemblePlan(
  input: z.infer<typeof keywordPlanInput>,
  rows: {
    projectId: string;
    id: string;
    keyword: string;
    languageCode: string;
    locationCode: number;
  }[],
  planId: string,
) {
  const belonging = new Map(
    rows.filter((r) => r.projectId === input.projectId).map((r) => [r.id, r]),
  );
  const first = belonging.get(input.groups[0].head);
  if (!first) return null;
  const names = new Set<string>();
  for (const key of input.groups.flatMap((g) => [g.head, ...g.terms])) {
    const row = belonging.get(key);
    if (
      !row ||
      row.languageCode !== first.languageCode ||
      row.locationCode !== first.locationCode ||
      names.has(phraseKey(row.keyword))
    )
      return null;
    names.add(phraseKey(row.keyword));
  }
  const result = keywordPlanSchema.safeParse({
    id: planId,
    goal: input.goal,
    createdAt: new Date().toISOString(),
    locationCode: first.locationCode,
    languageCode: first.languageCode,
    pages: input.groups.map((g) => ({
      keyword: belonging.get(g.head)?.keyword,
      secondary: g.terms.map((key) => belonging.get(key)?.keyword),
      format: g.format,
    })),
  });
  return result.success ? result.data : null;
}

// Assign exact GSC queries and matching titles only. A shared head noun is insufficient.
export function matchPlanPages(
  pages: Entry[],
  inventory: DiscoveredClusterPage[],
  domain: string,
) {
  const index = new Map<string, Map<string, DiscoveredClusterPage>>();
  const approved = new Map<string, Map<string, DiscoveredClusterPage>>();
  const key = (value: string) =>
    topicKey(
      normalizeTopicText(value).replace(
        /^(?:نمونه پروژه های|نمونه کارهای|نمونه پروژه|نمونه کار|گالری تصاویر|گالری) /u,
        "عکس ",
      ),
    ).replace(/(?<=\p{Script=Arabic}) (?=\p{Script=Arabic})/gu, "");
  const known = new Map(
    inventory
      .filter(
        (page) => sameSitePage(page.url, domain) && isEditorialPage(page.url),
      )
      .map((page) => [clusterLinkUrlKey(page.url), page]),
  );
  for (const page of inventory) {
    if (
      !domain ||
      !sameSitePage(page.url, domain) ||
      !isEditorialPage(page.url)
    )
      continue;
    const candidate =
      page.canonicalUrl && sameSitePage(page.canonicalUrl, domain)
        ? known.get(clusterLinkUrlKey(page.canonicalUrl))
        : undefined;
    const resolved =
      candidate &&
      (!candidate.canonicalUrl ||
        clusterLinkUrlKey(candidate.canonicalUrl) ===
          clusterLinkUrlKey(candidate.url))
        ? candidate
        : page;
    if ([page, resolved].some((p) => p.bodyKind && p.bodyKind !== "text"))
      continue;
    for (const topic of page.pillarTopics ?? []) {
      const k = phraseKey(topic);
      const hits = approved.get(k) ?? new Map<string, DiscoveredClusterPage>();
      hits.set(clusterLinkUrlKey(resolved.url) ?? resolved.url, resolved);
      approved.set(k, hits);
    }
    const title = page.title.split(/[|｜»]/)[0];
    for (const term of [
      title,
      ...title.split(/\s+(?:–|—|-)\s+/u),
      clusterSearchTopic(page.url),
      ...(page.gsc?.terms ?? []),
    ]) {
      const k = key(term);
      if (!k) continue;
      const hits = index.get(k) ?? new Map<string, DiscoveredClusterPage>();
      hits.set(clusterLinkUrlKey(resolved.url) ?? resolved.url, resolved);
      index.set(k, hits);
    }
  }
  return pages.map((page) => {
    const preferred = approved.get(phraseKey(page.keyword));
    if (preferred?.size) return [...preferred.values()];
    const found = new Map<string, DiscoveredClusterPage>();
    for (const term of [page.keyword, ...page.secondary]) {
      for (const [url, hit] of index.get(key(term)) ?? []) {
        if (
          hit.bodyKind === "text" &&
          !supportsTopic(hit, term) &&
          !hit.gsc?.terms.some((t) => phraseKey(t) === phraseKey(term))
        )
          continue;
        found.set(url, hit);
      }
    }
    return [...found.values()];
  });
}
// Ambiguous matches can otherwise create self-links or map one URL to several roles.
export function planLinkTargets(matches: DiscoveredClusterPage[][]) {
  const seen = new Map<string, number>();
  for (const pages of matches)
    for (const page of pages) {
      const key = clusterLinkUrlKey(page.url);
      if (key) seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  return matches.map((pages) =>
    pages.length === 1 && seen.get(clusterLinkUrlKey(pages[0].url) ?? "") === 1
      ? pages[0]
      : undefined,
  );
}
// Preserve reserved escapes and ensure the shorter display URL identifies the same page.
function readableUrl(value: string) {
  try {
    const decoded = decodeURI(value);
    return !/[\s<>\p{Cc}]/u.test(decoded) &&
      clusterLinkUrlKey(value) === clusterLinkUrlKey(decoded)
      ? decoded
      : value;
  } catch {
    return value;
  }
}
export function planBrief(
  page: Entry,
  plan: Pick<KeywordPlan, "pages" | "goal">,
  pillarUrl?: string,
  childUrls: string[] = [],
) {
  const pillar = plan.pages[0];
  const parent = page.keyword === pillar.keyword;
  const targets = childUrls
    .map(readableUrl)
    .filter((url) => url.length <= 105)
    .slice(0, 2);
  if (targets.join("، ").length > 105) targets.pop();
  const link = parent
    ? targets.length
      ? "پیوندهای داخلی پیشنهادی " + targets.join("، ")
      : "به صفحات پشتیبان منتشرشده لینک زمینه‌ای بده."
    : pillarUrl
      ? "هدف پیوند داخلی به پیلار " + readableUrl(pillarUrl)
      : "پس از انتشار پیلار به آن پیوند بده.";
  const topics = parent ? plan.pages.slice(1).map((p) => p.keyword) : [];
  const info = [
    formats[page.format] + " برای " + goals[plan.goal],
    parent ? "پیلار موضوع" : "کلاستر «" + pillar.keyword + "»",
    page.secondary.length
      ? "عبارت‌های مکمل همین صفحه «" + page.secondary.join("، ") + "»"
      : "",
    topics.length ? "معرفی کوتاه زیرموضوع‌ها «" + topics.join("، ") + "»" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const instruction =
    link.length <= 145 ? link : "فقط به پیلار منتشرشده در همین پروژه لینک بده.";
  const ending =
    " " +
    instruction +
    (plan.goal === "sales" ? " اقدام بعدی مخاطب را روشن کن." : "");
  const limit = 400 - ending.length;
  return (info.length > limit ? info.slice(0, limit - 1) + "…" : info) + ending;
}
