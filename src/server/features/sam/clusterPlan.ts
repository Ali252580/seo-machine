import { z } from "zod";
import {
  clusterLinkUrlKey as key,
  isEditorialPage,
  sameSitePage,
  type ContentCluster,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { previewGroup } from "@/shared/contentClusterChanges";
import { shortPageLabel } from "@/shared/pageNames";
import { pageKey } from "./setupPages";
import type { clusteringEvidence } from "./clusteringEvidence";

type Data = Awaited<ReturnType<typeof clusteringEvidence>>;
export const clusterPlan = z.object({
  groups: z.array(
    z.object({
      pillar: z.number().int(),
      members: z.array(z.number().int()),
      topic: z.string(),
    }),
  ),
});
export function candidates(
  domain: string,
  data: Data,
  existing: ContentCluster[],
  inventory: DiscoveredClusterPage[],
  context: { url: string; topic?: string | null }[],
) {
  const taken = new Set(
    existing.flatMap((g) => [g.pillar, ...g.pages].map((p) => key(p.url))),
  );
  const titles = new Map<string, string>();
  for (const page of inventory) {
    const id = key(page.url);
    if (id && !titles.has(id)) titles.set(id, page.title);
    if (page.bodyKind === "thin" || page.bodyKind === "visual")
      taken.add(key(page.url));
  }
  const topics = new Map(context.map((p) => [key(p.url), p.topic]));
  const pages = [];
  for (const { url } of [...data.pairs, ...context, ...inventory]) {
    const id = key(url);
    if (
      !id ||
      taken.has(id) ||
      url.length > 1000 ||
      !pageKey(url, domain) ||
      !isEditorialPage(url) ||
      !sameSitePage(url, domain)
    )
      continue;
    const title = (
      titles.get(id)?.trim() ||
      topics.get(id)?.trim() ||
      shortPageLabel(url)
    ).slice(0, 180);
    if (!title) continue;
    taken.add(id);
    const queries = data.pairs
      .filter((p) => key(p.url) === id)
      .map((p) => p.query.slice(0, 120));
    pages.push({ id: pages.length, url, title, queries });
    if (pages.length === 160) break;
  }
  return pages;
}

export function buildGroups(
  plan: z.infer<typeof clusterPlan>,
  pages: ReturnType<typeof candidates>,
  domain: string,
  existing: ContentCluster[],
  hasKeywords: boolean,
) {
  const groups: ContentCluster[] = [];
  const used = new Set<number>();
  for (const { pillar, members, topic } of plan.groups.slice(
    0,
    Math.min(6, 20 - existing.length),
  )) {
    const ids = [pillar, ...members];
    if (
      !members.length ||
      members.length > 20 ||
      new Set(ids).size !== ids.length ||
      ids.some((i) => used.has(i) || !pages[i]) ||
      (!hasKeywords && !ids.some((i) => pages[i].queries.length)) ||
      !/^([\p{L}\p{N} ‌،()-]){2,100}$/u.test(topic.trim())
    )
      continue;
    const page = (i: number) => ({ title: pages[i].title, url: pages[i].url });
    const group = {
      pillar: { ...page(pillar), pillarTopics: [topic.trim()] },
      pages: members.map(page),
    };
    const checked = previewGroup(JSON.stringify({ group }), domain, [
      ...existing,
      ...groups,
    ]);
    if ("error" in checked) continue;
    groups.push(group);
    ids.forEach((i) => used.add(i));
  }
  return groups;
}
