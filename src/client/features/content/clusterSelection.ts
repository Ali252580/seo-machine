import { identity, mergeBlueprint, type Page } from "@/shared/clusterBlueprint";
import {
  normalizeTopicText,
  type ContentCluster,
} from "@/shared/contentClusters";
import type { Blueprint } from "./buildBlueprint";

export type DraftInfo = {
  topic: string;
  ideas: string[];
  titles: Record<string, string>;
  result?: Blueprint;
  excluded?: string[];
  removedIdeas?: string[];
};
export const emptyInfo: DraftInfo = { topic: "", ideas: [], titles: {} };
export function combinePages(
  pillar: Page | undefined,
  current: Page[],
  incoming: Page[],
  exclude: string[] = [],
) {
  const seen = new Set(pillar ? [identity(pillar)] : []);
  const pages: Page[] = [];
  for (const page of [
    ...current,
    ...incoming.filter((p) => !exclude.includes(identity(p))),
  ]) {
    const id = identity(page);
    if (!seen.has(id)) {
      seen.add(id);
      pages.push(page);
    }
  }
  return pages;
}
export function combineTopics(
  current: string[],
  incoming: string[],
  removed: string[] = [],
) {
  const seen = new Set([...current, ...removed].map(normalizeTopicText));
  return [
    ...current,
    ...incoming.filter((t) => {
      const key = normalizeTopicText(t);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  ];
}
export function planDraft(pages: { keyword: string }[]) {
  if (!pages.length) return emptyInfo;
  const topic = pages[0].keyword.trim().slice(0, 100);
  const ideas = combineTopics(
    [],
    pages
      .slice(1)
      .map((p) => p.keyword.trim())
      .filter((t) => t.length >= 2 && t.length <= 100),
    [topic],
  );
  return { ...emptyInfo, topic, ideas: ideas.slice(0, 20) };
}
export function draftGroup(
  pillar: Page | undefined,
  pages: Page[],
  info: DraftInfo,
  existing?: ContentCluster,
) {
  if (!pillar) return;
  const topic = info.topic.trim();
  const topics = combineTopics(topic ? [topic] : [], [
    ...(existing?.pillar.pillarTopics ?? []),
    ...(pillar.pillarTopics ?? []),
  ]);
  const planned = combineTopics(
    [],
    info.ideas.map((t) => t.trim()).filter(Boolean),
  );
  return {
    ...existing,
    pillar: {
      ...pillar,
      ...(topics.length ? { pillarTopics: topics.slice(0, 50) } : {}),
    },
    pages,
    ...(planned.length || existing?.planned ? { planned } : {}),
  };
}
export function saveSelection(
  groups: ContentCluster[],
  group: ContentCluster,
  editingUrl: string | null,
) {
  if (!editingUrl) return mergeBlueprint(groups, group);
  const id = identity(group.pillar);
  const updated = groups.map((g) =>
    g.pillar.url === editingUrl
      ? group
      : g.pages.some((p) => identity(p) === id)
        ? { ...g, pages: g.pages.filter((p) => identity(p) !== id) }
        : g,
  );
  return groups.some((g) => g.pillar.url === editingUrl)
    ? updated
    : [...updated, group];
}
