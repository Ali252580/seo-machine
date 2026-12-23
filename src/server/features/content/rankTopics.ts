import type { KeywordResearchRow } from "@/types/keywords";
type Candidate = Pick<
  KeywordResearchRow,
  "keyword" | "intent" | "searchVolume" | "keywordDifficulty"
>;
export async function rankTopics<T extends Candidate>(
  candidates: T[],
  rank: (
    rows: (Candidate & { index: number })[],
  ) => Promise<{ indices: number[] }>,
) {
  const { indices } = await rank(
    candidates.map(
      ({ keyword, intent, searchVolume, keywordDifficulty }, index) => ({
        keyword,
        intent,
        searchVolume,
        keywordDifficulty,
        index,
      }),
    ),
  );
  return [...new Set(indices)].map((index) => {
    const candidate = candidates[index];
    if (!candidate) throw new Error("Invalid keyword ranking index");
    return candidate;
  });
}
