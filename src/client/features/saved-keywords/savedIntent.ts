import { iranIntent } from "@/shared/iranKeywordResearch";
import type { SavedKeywordRow, KeywordIntent } from "@/types/keywords";
export function savedIntent(
  row: Pick<
    SavedKeywordRow,
    "intent" | "keyword" | "locationCode" | "languageCode"
  >,
): { intent: KeywordIntent; estimated: boolean } {
  const { intent } = row;
  if (
    intent === "commercial" ||
    intent === "informational" ||
    intent === "transactional" ||
    intent === "navigational"
  )
    return { intent, estimated: row.locationCode === 2364 };
  const guess =
    row.locationCode === 2364 || row.languageCode === "fa"
      ? iranIntent(row.keyword)
      : "unknown";
  return { intent: guess, estimated: guess !== "unknown" };
}
