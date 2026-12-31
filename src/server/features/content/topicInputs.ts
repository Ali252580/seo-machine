import { topicRoute } from "../sam/automationEvidence";
import { projectSuggestions } from "@/server/features/keywords/services/research/project-suggestions";
import {
  googleContentIdeas,
  writingQuestions,
} from "@/shared/googleContentIdeas";
import { phraseKey, iranIntent } from "@/shared/iranKeywordResearch";
import type { WritingTopic } from "@/shared/writingTopic";
export type Project = {
  id: string;
  domain: string | null;
  locationCode: number;
  languageCode: string;
};
export function topicDemand(
  row: { keyword: string; searchVolume: number | null },
  source: string | undefined,
  suggested: string[],
): Extract<WritingTopic, { status: "ready" }>["demand"] {
  if (!source) {
    return suggested.some(
      (phrase) => phraseKey(phrase) === phraseKey(row.keyword),
    )
      ? { source: "google_suggest" }
      : { source: "project_context" };
  }
  if (row.searchVolume !== null && row.searchVolume > 0)
    return {
      source: "monthly_volume",
      volume: row.searchVolume,
      provider: source === "google_ads" ? "google_ads" : "dataforseo_labs",
    };
  return { source: "google_suggest" };
}
export async function topicSuggestions(input: {
  project: Project;
  seed: string;
  blog: boolean;
  title: string;
  mappedPages: { url: string; topic?: string | null }[];
}) {
  const { project, seed, blog, title, mappedPages } = input;
  const phrases = await projectSuggestions(
    {
      projectId: project.id,
      locationCode: project.locationCode,
      languageCode: project.languageCode,
    },
    seed,
  ).catch(() => []);
  return writingQuestions(
    googleContentIdeas({
      domain: project.domain ?? "",
      seed,
      phrases,
      title,
      pages: mappedPages.map(({ url, topic }) => ({ url, title: topic ?? "" })),
    }),
  ).filter((phrase) => !blog || iranIntent(phrase) !== "transactional");
}

export function topicProtection(
  rows: { topic?: string | null; url: string }[],
) {
  const matches = new Map<string, { title: string; url: string }>();
  function remember(pages: { title: string; url: string }[]) {
    for (const { title, url } of pages)
      if (/^https?:/.test(url)) matches.set(url, { title, url });
  }
  const pages = rows.map((p) => ({ url: p.url, title: p.topic ?? "" }));
  return {
    matches,
    remember,
    overlaps(this: void, keyword: string) {
      const overlap = topicRoute(keyword, pages, false);
      remember(overlap.matches);
      return !!overlap.matches.length;
    },
  };
}
