import { phraseKey } from "@/shared/iranKeywordResearch";

// The organic SERP may relate synonyms without repeating the seed verbatim.
// Only read the provider's related-search block, never titles or PAA answers.
export function relatedQueries(seed: string, entries: unknown[]): string[] {
  const key = (value: string) =>
    phraseKey(value)
      .replace(/[؟?!.،]+$/u, "")
      .trim()
      .replace(/(?<=\p{Script=Arabic}) (?=\p{Script=Arabic})/gu, "");
  const seen = new Set([key(seed)]);
  const result: string[] = [];
  for (const entry of entries) {
    const value =
      typeof entry === "object" && entry && "query" in entry
        ? entry.query
        : entry;
    if (typeof value !== "string") continue;
    const phrase = value
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!phrase || phrase.length > 100 || /[<>{}]|https?:\/\//i.test(phrase))
      continue;
    const id = key(phrase);
    if (!id || seen.has(id)) continue;
    result.push(phrase);
    seen.add(id);
    if (result.length >= 24) break;
  }
  return result;
}
