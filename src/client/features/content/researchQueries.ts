import type { QueryClient } from "@tanstack/react-query";
import {
  searchArticleEvidence,
  readArticleReferences,
} from "@/serverFunctions/webResearch";
import { normalizeTopicText } from "@/shared/contentClusters";

type Search = Awaited<ReturnType<typeof searchArticleEvidence>>;
export type Reading = Awaited<ReturnType<typeof readArticleReferences>>;
export function distinctReferenceSites(urls: string[]) {
  try {
    return (
      new Set(urls.map((url) => new URL(url).hostname.replace(/^www\./, "")))
        .size === urls.length
    );
  } catch {
    return false;
  }
}
const fresh = 15 * 60 * 1000;
const key = (projectId: string, keyword: string) =>
  ["topicStudy", projectId, normalizeTopicText(keyword)] as const;

export async function searchSources(
  client: QueryClient,
  projectId: string,
  keyword: string,
  projectOnly = false,
) {
  return client.fetchQuery({
    queryKey: [...key(projectId, keyword), "discovery", projectOnly],
    staleTime: fresh,
    gcTime: fresh,
    retry: false,
    queryFn: () =>
      searchArticleEvidence({ data: { projectId, keyword, projectOnly } }),
  });
}
export async function studySources(
  client: QueryClient,
  projectId: string,
  keyword: string,
  items: Search["items"],
  choices: string[] | { selected: string[]; translatedTopic?: string } = [],
) {
  const { selected, translatedTopic } = Array.isArray(choices)
    ? { selected: choices, translatedTopic: undefined }
    : choices;
  const results = items
    .filter((r) => r.url.length <= 2048)
    .slice(0, 20)
    .map((r) => ({
      url: r.url,
      title: r.title.slice(0, 200),
      referringDomains: r.referringDomains ?? null,
      rank: r.rank,
      translatedTopic: r.translatedTopic,
      description: (r.description ?? "").slice(0, 400),
    }));
  return client.fetchQuery({
    queryKey: [
      ...key(projectId, keyword),
      "reading",
      selected,
      results,
      translatedTopic,
    ],
    staleTime: fresh,
    gcTime: fresh,
    retry: false,
    queryFn: () =>
      readArticleReferences({
        data: { projectId, keyword, selected, results, translatedTopic },
      }),
  });
}
export const pillarStudyKey = (projectId: string, keyword: string) =>
  [...key(projectId, keyword), "pillar"] as const;
export type PillarStudy = { search: Search; reading: Reading };
export function recentStudy(
  client: QueryClient,
  projectId: string,
  keyword: string,
) {
  const state = client.getQueryState<PillarStudy>(
    pillarStudyKey(projectId, keyword),
  );
  if (
    !state?.data ||
    state.isInvalidated ||
    state.dataUpdatedAt + fresh <= Date.now() ||
    state.data.reading.references.length < 2
  )
    return;
  return state.data;
}

// Reuse the same project, URLs, keyword and language key as the independent writer.
// Only supplement automated discovery with saved rival pages, never another paid search.
export async function readForOutline(
  client: QueryClient,
  projectId: string,
  keyword: string,
  items: Search["items"],
  choices: { selected: string[]; translatedTopic: string },
) {
  const options = {
    selected: choices.selected,
    translatedTopic: choices.selected.length
      ? choices.translatedTopic.trim() || undefined
      : undefined,
  };
  const first = await studySources(client, projectId, keyword, items, options);
  if (first.references.length >= 2 || choices.selected.length >= 2)
    return first;
  const local = await searchSources(client, projectId, keyword, true).catch(
    () => null,
  );
  if (!local?.items.length) return first;
  const known = new Set(items.map((r) => r.url));
  const extra = local.items.filter((r) => !known.has(r.url)).slice(0, 6);
  if (!extra.length) return first;
  const second = await studySources(
    client,
    projectId,
    keyword,
    [...items.slice(0, 14), ...extra],
    options,
  ).catch(() => null);
  return second && second.references.length > first.references.length
    ? second
    : first;
}
