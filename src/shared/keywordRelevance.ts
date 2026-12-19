import { sortBy } from "remeda";
import type { KeywordResearchRow as Row } from "@/types/keywords";
import { phraseKey, iranIntent } from "./iranKeywordResearch";

// Restrict folding to display. Measured keywords retain their own statistics.
function concept(value: string) {
  return phraseKey(value)
    .replace(/[؟?!.،]+$/u, "")
    .trim()
    .replace(/(?:^| )(?:یعنی چی|چیه|چیست)$/u, " چیست")
    .replace(/^(?:قیمت|هزینه) /u, "قیمت ")
    .replace(/(?<=\p{Script=Arabic}) (?=\p{Script=Arabic})/gu, "");
}

export function withRelatedRows(rows: Row[], related: string[], limit: number) {
  if (!related.length) return rows;
  const exact = new Set(related.map(phraseKey));
  const original = new Set(rows.map((row) => phraseKey(row.keyword)));
  const existing = rows.map((row) =>
    exact.has(phraseKey(row.keyword))
      ? { ...row, fromGoogleRelated: true }
      : row,
  );
  const fresh: Row[] = related
    .filter((term) => !original.has(phraseKey(term)))
    .map((keyword) => ({
      keyword,
      iranResearch: true,
      fromGoogleRelated: true,
      intent: iranIntent(keyword),
      searchVolume: null,
      trend: [],
      keywordDifficulty: null,
      cpc: null,
      competition: null,
    }));
  const first = existing.slice(0, 1);
  const tail = existing.slice(1);
  return [
    ...first,
    ...tail.filter((row) => row.fromGoogleRelated),
    ...fresh,
    ...tail.filter((row) => !row.fromGoogleRelated),
  ].slice(0, limit);
}

const navigation =
  /(?:^| )(?:هتل|رستوران|کافه|مجتمع|اینستاگرام|تلگرام|نی نی سایت|آپارات)(?= |$)/u;
export function focusedIdeas(rows: Row[], seed: string) {
  const kept = new Set<string>();
  const seedKey = phraseKey(seed);
  // Never hide the query or a result with independent evidence behind a variant.
  for (const row of rows) {
    if (
      row.siteStats ||
      row.fromGoogleAds ||
      row.fromGoogleRelated ||
      phraseKey(row.keyword) === seedKey
    )
      kept.add(concept(row.keyword));
  }
  const findPlaces = navigation.test(seedKey);
  return rows.filter((row) => {
    if (
      !row.fromGoogleSuggest ||
      row.siteStats ||
      row.fromGoogleAds ||
      row.fromGoogleRelated ||
      phraseKey(row.keyword) === seedKey
    )
      return true;
    const key = concept(row.keyword);
    if (
      kept.has(key) ||
      (!findPlaces && navigation.test(phraseKey(row.keyword)))
    )
      return false;
    kept.add(key);
    return true;
  });
}
export function autocompletePreview(rows: Row[], seed: string) {
  const key = phraseKey(seed);
  const options = focusedIdeas(rows, seed).filter(
    (row) => row.fromGoogleSuggest && phraseKey(row.keyword) !== key,
  );
  // Prefer one actual completion per intent. Never construct user-facing phrases.
  const picks = new Map<string, { phrase: string; score: number }>();
  const suffixes = new Map<string, number>();
  for (const { keyword } of options) {
    const tail = phraseKey(keyword).split(key).at(1)?.trim();
    if (tail) suffixes.set(tail, (suffixes.get(tail) ?? 0) + 1);
  }
  for (const { keyword } of options) {
    const term = phraseKey(keyword);
    const prefix = term.split(" ")[0];
    const tail = term.startsWith(key + " ") ? term.slice(key.length + 1) : "";
    const category = tail || (prefix === "هزینه" ? "قیمت" : prefix);
    const score = tail
      ? (suffixes.get(tail) ?? 1) +
        (/(?:چیست|چگونه|چرا|چند|چطور)/u.test(tail) ? 5 : 0)
      : prefix === "معنی" && term.includes(" در ")
        ? 5
        : 2;
    if (!picks.has(category) || picks.get(category)!.score < score)
      picks.set(category, { phrase: keyword, score });
  }
  return sortBy([...picks.values()], [(item) => item.score, "desc"])
    .slice(0, 10)
    .map((item) => item.phrase);
}
