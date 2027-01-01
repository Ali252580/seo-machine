import { sortBy } from "remeda";
import { editorialTerms } from "./editorialTerms";
import { normalizeTopicText } from "@/shared/contentClusters";
export type SourceInput = {
  keyword: string;
  translatedTopic?: string;
  selected: string[];
  competitors?: string[];
  deep?: boolean;
  breadth?: number;
  results: {
    url: string;
    title: string;
    referringDomains: number | null;
    rank?: number;
    description?: string;
    translatedTopic?: string;
  }[];
};
const words = (s: string) =>
  normalizeTopicText(s)
    .split(" ")
    .filter(
      (t) =>
        t.length > 1 &&
        ![
          "برای",
          "های",
          "است",
          "چیست",
          "چیه",
          "یعنی",
          "چی",
          "what",
          "is",
          "چگونه",
          "with",
          "for",
          "the",
          "and",
        ].includes(t),
    );

export function sourceLanguage(excerpt: string) {
  const fa = excerpt.match(/[\u0600-\u06ff]/gu)?.length ?? 0;
  const en = excerpt.match(/[a-z]/giu)?.length ?? 0;
  if (
    fa > en &&
    fa >= 20 &&
    /[پچژگیک]|(?:^| )(?:در|را|است|به|از|برای|این|با) /u.test(excerpt)
  )
    return "fa" as const;
  if (
    en > fa &&
    en >= 20 &&
    /\b(?:a|an|is|to|it|of|for|such|the|how|on|as|at|be|must|that|with|and|are|in|from|your|can)\b/i.test(
      excerpt,
    )
  )
    return "en" as const;
  return "other" as const;
}
const stem = (word: string) => word.replace(/([a-z]{3,})s$/u, "$1");
export function articleMatchers(domain: string, data: SourceInput) {
  const tokens = [...new Set(words(data.keyword))];
  const aliases = editorialTerms(domain, data.keyword);
  const translations = [
    ...new Set([
      ...words(data.translatedTopic ?? ""),
      ...data.results.flatMap((r) => words(r.translatedTopic ?? "")),
    ]),
  ].slice(0, 8);
  const terms = [...new Set(translations.map(stem))];
  const translatedWeight = (s: string) => {
    if (!terms.length) return 0;
    const text = new Set(words(s).map(stem));
    const count = terms.filter((t) => text.has(t)).length;
    return count >= Math.min(2, terms.length) ? Math.max(2, count) : 0;
  };
  const internationalMatch = (s: string) => translatedWeight(s) > 0;
  const relevance = (s: string) => {
    const normalized = normalizeTopicText(s);
    const matches = aliases.some((term) =>
      (" " + normalized + " ").includes(" " + term + " "),
    )
      ? 2
      : tokens.filter((t) => normalized.includes(t)).length;
    if (!data.deep) return matches;
    return (
      (matches >= Math.min(2, tokens.length) ? matches : 0) +
      translatedWeight(s)
    );
  };
  return { relevance, internationalMatch, translations };
}

// Keep the signed first 480 characters useful without cutting a sentence in half.
export function evidenceExcerpt(
  passages: string[],
  relevance: (s: string) => number,
) {
  const candidates = [
    ...new Set(passages.flatMap((p) => p.split(/(?<=[.!?؟])\s+/u))),
  ].filter((s) => s.length >= 25 && s.length <= 480);
  const ranked = sortBy(
    candidates.map((t, index) => ({ t, index, score: relevance(t) })),
    (p) => -p.score,
    (p) => p.index,
  );
  const picks: string[] = [];
  for (const { t, score } of ranked) {
    if (!score && picks.join(" ").length >= 60) break;
    if ([...picks, t].join(" ").length <= 480) picks.push(t);
  }
  const note = picks.join(" ");
  if (note.length < 60) return passages.join(" ").slice(0, 960);
  const more = ranked.filter((r) => !picks.includes(r.t)).map((r) => r.t);
  return [note, ...more].join(" ").slice(0, 960);
}
