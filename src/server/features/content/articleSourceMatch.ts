import { editorialTerms } from "./editorialTerms";
import { normalizeTopicText } from "@/shared/contentClusters";
export type SourceInput = {
  keyword: string;
  translatedTopic?: string;
  selected: string[];
  competitors?: string[];
  deep?: boolean;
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
  const internationalMatch = (s: string) => {
    const text = new Set(words(s).map(stem));
    return (
      translations.length > 0 &&
      translations.filter((t) => text.has(stem(t))).length >=
        Math.min(2, translations.length)
    );
  };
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
      (internationalMatch(s) ? 2 : 0)
    );
  };
  return { relevance, internationalMatch, translations };
}
