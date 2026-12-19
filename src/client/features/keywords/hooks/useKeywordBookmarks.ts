import { useQuery } from "@tanstack/react-query";
import { getSavedKeywordMatches } from "@/serverFunctions/keywords";
import type { KeywordResearchRow } from "@/types/keywords";
export function useKeywordBookmarks({
  projectId,
  locationCode,
  seed,
  rows,
  relatedSearches,
  saveTerms,
  pending,
}: {
  projectId: string;
  locationCode?: number;
  seed: string;
  rows: KeywordResearchRow[];
  relatedSearches?: string[];
  saveTerms: (terms: Set<string>) => void;
  pending: boolean;
}) {
  const keywords = [
    ...new Set(
      [
        seed,
        ...(relatedSearches ?? []),
        ...rows.map((row) => row.keyword),
      ].filter(Boolean),
    ),
  ];
  const query = useQuery({
    queryKey: ["savedKeywords", projectId, "matches", locationCode, keywords],
    enabled: !!seed && keywords.length > 0,
    retry: false,
    staleTime: 60000,
    queryFn: async () => {
      const result: string[] = [];
      for (let i = 0; i < keywords.length; i += 500) {
        result.push(
          ...(await getSavedKeywordMatches({
            data: {
              projectId,
              locationCode,
              keywords: keywords.slice(i, i + 500),
            },
          })),
        );
      }
      return result;
    },
  });
  const saved = new Set(query.data);
  const has = (phrase: string) => saved.has(phrase.trim().toLowerCase());
  return {
    pending,
    has,
    save: (phrases: string[]) => {
      if (!pending)
        saveTerms(
          new Set(phrases.filter((phrase) => phrase.trim() && !has(phrase))),
        );
    },
  };
}
export type KeywordBookmarks = ReturnType<typeof useKeywordBookmarks>;
