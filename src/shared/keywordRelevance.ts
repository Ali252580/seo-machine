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

export function withRelatedRows(
  rows: Row[],
  related: string[],
  limit: number,
  iran = true,
) {
  if (!related.length) return rows;
  const exact = new Set(related.map(phraseKey));
  const original = new Set(rows.map((row) => phraseKey(row.keyword)));
  const existing = rows.map((row) =>
    exact.has(phraseKey(row.keyword))
      ? { ...row, fromGoogleRelated: true }
      : row,
  );
  const fresh: Row[] = related
    .filter((term) => {
      const key = phraseKey(term);
      if (!key || original.has(key)) return false;
      original.add(key);
      return true;
    })
    .map((keyword) => ({
      keyword,
      iranResearch: iran,
      fromGoogleRelated: true,
      intent: iran ? iranIntent(keyword) : ("unknown" as const),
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
