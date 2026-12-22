import { sortBy } from "remeda";
import { normalizeTopicText } from "@/shared/contentClusters";
import { articleContainsKeyword } from "@/shared/articleDraft";
import { matchesIranTopic } from "@/shared/iranKeywordResearch";
import { definitionQuery } from "@/shared/articleFocus";

export type QuerySample = {
  keys?: string[] | null;
  impressions: number;
  clicks: number;
  position?: number | null;
};
export type Extract = { url: string; title: string; excerpt: string };
export type EvidenceInput = {
  keyword: string;
  aliases?: readonly string[];
  rows?: readonly QuerySample[];
  ideas?: readonly { phrase: string }[];
  currentPageText?: string;
  sources?: readonly Extract[];
};

const generic = new Set(
  "و از به در با تا چه چگونه چطور را برای یک است یا این آن کدام چیست چیه چرا خود که می های ها ای بر تر ترین درباره عنوان بهتری کنیم شود باید دارد کند میکند دارند بود باشد نیاز نیز آیا روی کار نوع انواع روش نکات بهترین کاربرد مزایا معایب بخش راهنمای بررسی انتخاب مهم".split(
    " ",
  ),
);
function terms(value: string) {
  return [
    ...new Set(
      normalizeTopicText(value)
        .split(" ")
        .filter((t) => t.length >= 2 && !generic.has(t)),
    ),
  ];
}
export function keywordEvidence(input: EvidenceInput) {
  const keyword = normalizeTopicText(input.keyword);
  const core = definitionQuery(keyword)
    ? keyword
        .replace(/^(?:معنی|تعریف|what is) /u, "")
        .replace(/ (?:یعنی چی|چیه|چیست|به چه معناست)$/u, "")
    : keyword;
  const variants = [core, ...(input.aliases ?? [])].filter(Boolean);
  const relevant = (phrase: string) =>
    variants.some((seed) => matchesIranTopic(seed, phrase));
  // Preserve page/query rows. A page average must never appear as a keyword rank.
  const rows = sortBy(
    (input.rows ?? []).filter(
      (row) =>
        row.keys?.[0] &&
        row.keys[1] &&
        row.impressions > 0 &&
        relevant(row.keys[0]),
    ),
    (row) => (normalizeTopicText(row.keys![0]) === keyword ? 0 : 1),
    (row) => -row.impressions,
  );
  const ideas = (input.ideas ?? []).filter((i) => relevant(i.phrase));
  const base = new Set(variants.flatMap(terms));
  const passages = [
    ...rows.map((r) => ({ label: "سرچ کنسول", text: r.keys![0] })),
    ...ideas.map((i) => ({ label: "پیشنهاد گوگل", text: i.phrase })),
    ...(input.currentPageText
      ? [{ label: "صفحهٔ فعلی", text: input.currentPageText }]
      : []),
    ...(input.sources ?? []).map((r) => ({
      label: r.title || r.url,
      text: r.excerpt,
    })),
  ].map((p) => ({ ...p, words: new Set(terms(p.text)) }));
  function matchHeading(title: string) {
    const unique = terms(title).filter((t) => !base.has(t));
    if (!unique.length) return null;
    const matches = passages
      .map((p) => ({
        label: p.label,
        words: unique.filter((t) => p.words.has(t)),
      }))
      .filter((p) => p.words.length > 0);
    const best = sortBy(matches, (p) => -p.words.length)[0];
    return { title, best };
  }
  return {
    rows,
    ideas,
    matchHeading,
    hasEvidence: passages.length > 0,
    mentions: (text: string) =>
      variants.some((v) => articleContainsKeyword(text, v)),
  };
}
