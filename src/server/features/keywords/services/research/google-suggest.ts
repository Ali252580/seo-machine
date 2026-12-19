import { phraseKey, matchesIranTopic } from "@/shared/iranKeywordResearch";
import type { EnrichedKeyword } from "./helpers";
import { matchesPersianSeed, normalizeKeyword } from "./helpers";

// Google does not publish search volume or CPC in Autocomplete. This source
// supplies ideas only; every metric remains null rather than being invented.

export async function fetchGoogleSuggestRows(
  seed: string,
  limit: number,
  fetcher: typeof fetch = fetch,
  market = { hl: "fa", gl: "ir" },
): Promise<EnrichedKeyword[]> {
  const queries = [seed, seed + " "];
  const broad =
    market.hl === "fa" &&
    seed.trim().split(/\s+/u).length <= 3 &&
    !/^(?:قیمت|هزینه|نمونه|عکس|تصاویر|آموزش|معنی|معایب|زیباترین|چگونه|چرا) | (?:چیست|چیه|چقدر)$/u.test(
      seed,
    );
  if (broad) {
    const prefixes = /\p{Script=Arabic}/u.test(seed)
      ? [
          "نمونه",
          "معنی",
          "تصاویر",
          "معایب",
          "عکس",
          "زیباترین",
          "قیمت",
          "آموزش",
          "هزینه",
        ]
      : ["قیمت"];
    for (const prefix of prefixes) queries.push(prefix + " " + seed);
  }
  const requests = queries.map(async (query) => {
    const url = new URL("https://suggestqueries.google.com/complete/search");
    url.search = new URLSearchParams({
      client: "firefox",
      hl: market.hl,
      gl: market.gl,
      q: query,
    }).toString();
    const response = await fetcher(url, { signal: AbortSignal.timeout(6_000) });
    if (!response.ok) throw new Error(`Google Suggest HTTP ${response.status}`);
    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
      throw new Error("Invalid Google Suggest response");
    }
    return payload[1].filter(
      (value): value is string => typeof value === "string",
    );
  });

  const settled = await Promise.allSettled(requests);
  const seen = new Set<string>();
  const rows: EnrichedKeyword[] = [];
  // Interleave autocomplete lists. A price prefix should not crowd out
  // questions or use cases when the caller sets a short result limit.
  const lists = settled.flatMap((r) =>
    r.status === "fulfilled" ? [r.value.slice(0, 10)] : [],
  );
  const actual = new Set(lists.flat().map(phraseKey));
  const ordered = [seed];
  for (let position = 0; position < 10; position++) {
    for (const list of lists) if (list[position]) ordered.push(list[position]);
  }
  for (const keyword of ordered) {
    const normalized = normalizeKeyword(keyword);
    if (
      !normalized ||
      !matchesPersianSeed(seed, normalized) ||
      !matchesIranTopic(seed, normalized) ||
      seen.has(phraseKey(normalized))
    )
      continue;
    seen.add(phraseKey(normalized));
    rows.push({
      keyword: normalized,
      ...(actual.has(phraseKey(normalized)) && { fromGoogleSuggest: true }),
      searchVolume: null,
      trend: [],
      cpc: null,
      competition: null,
      keywordDifficulty: null,
      intent: "unknown",
    });
    if (rows.length >= limit) break;
  }
  if (
    rows.length === 1 &&
    settled.every((result) => result.status === "rejected")
  ) {
    throw new Error("Google Suggest is unavailable");
  }
  return rows;
}
