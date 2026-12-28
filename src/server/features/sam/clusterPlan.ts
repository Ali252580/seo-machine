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
import { phraseKey } from "@/shared/iranKeywordResearch";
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
  context: { url: string; topic?: string | null; role?: string }[],
) {
  const taken = new Set(
    existing.flatMap((g) => [g.pillar, ...g.pages].map((p) => key(p.url))),
  );
  const seenTitles = new Set(
    existing.flatMap((g) =>
      [g.pillar, ...g.pages].map((p) => phraseKey(p.title)),
    ),
  );
  const titles = new Map<string, string>();
  for (const page of inventory) {
    const id = key(page.url);
    if (id && !titles.has(id)) titles.set(id, page.title);
    if (page.bodyKind === "thin" || page.bodyKind === "visual")
      taken.add(key(page.url));
  }
  const topics = new Map(context.map((p) => [key(p.url), p.topic]));
  const roles = new Map(context.map((p) => [key(p.url), p.role]));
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
    const label = phraseKey(title);
    if (!title || seenTitles.has(label)) continue;
    seenTitles.add(label);
    taken.add(id);
    const queries = data.pairs
      .filter((p) => key(p.url) === id)
      .map((p) => p.query.slice(0, 120));
    pages.push({ id: pages.length, url, title, queries, role: roles.get(id) });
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
  const pillars = new Set(plan.groups.map((g) => g.pillar));
  const max = Math.min(6, 20 - existing.length);
  let invalid = 0;
  let omitted = 0;
  for (const { pillar, members, topic } of plan.groups) {
    if (groups.length === max) break;
    if (used.has(pillar)) continue;
    if (
      !pages[pillar] ||
      !members.length ||
      !/^([\p{L}\p{N} ‌،()-]){2,100}$/u.test(topic.trim())
    ) {
      invalid++;
      continue;
    }
    // Reserve all pillar URLs before assigning support, even for later groups.
    const distinct = [...new Set(members)].filter(
      (i) => pages[i] && !pillars.has(i) && !used.has(i),
    );
    const support = distinct.slice(0, 20);
    omitted += members.length - support.length;
    const ids = [pillar, ...support];
    if (members.some((i) => !pages[i])) invalid++;
    if (
      !support.length ||
      (!hasKeywords && !ids.some((i) => pages[i].queries.length))
    ) {
      if (!members.some((i) => !pages[i])) invalid++;
      continue;
    }
    if (
      /\/category\//i.test(new URL(pages[pillar].url).pathname) &&
      support.some((i) => ["hub", "money"].includes(pages[i].role ?? ""))
    ) {
      invalid++;
      continue;
    }
    const page = (i: number) => ({ title: pages[i].title, url: pages[i].url });
    const group = {
      pillar: { ...page(pillar), pillarTopics: [topic.trim()] },
      pages: support.map(page),
    };
    const checked = previewGroup(JSON.stringify({ group }), domain, [
      ...existing,
      ...groups,
    ]);
    if ("error" in checked) {
      invalid++;
      continue;
    }
    groups.push(group);
    ids.forEach((i) => used.add(i));
  }
  return { groups, invalid, omitted };
}
