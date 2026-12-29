import { getErrorCode } from "@/client/lib/error-messages";
import type { KeywordResearchControllerState } from "./types";
import type { KeywordResearchRow } from "@/types/keywords";
import { ideaSources } from "@/shared/iranKeywordResearch";

type Controls = Pick<
  KeywordResearchControllerState["controlsForm"],
  "setFieldValue"
>;
export function KeywordSource({
  row,
  controls,
}: {
  row: KeywordResearchRow;
  controls: Controls;
}) {
  if (!row.fromGoogleSuggest && !row.fromGoogleRelated)
    return <span>{ideaSources(row)}</span>;
  return (
    <button
      type="button"
      className="text-start text-primary underline-offset-2 hover:underline focus-visible:underline"
      aria-label={"قرار دادن «" + row.keyword + "» در کادر جست‌وجو"}
      title="قرار دادن در کادر جست‌وجو"
      onClick={(event) => {
        event.stopPropagation();
        controls.setFieldValue("keyword", row.keyword);
        const input = document.getElementById("keyword-research-input");
        input?.focus({ preventScroll: true });
        input?.scrollIntoView({ block: "center" });
      }}
    >
      {ideaSources(row)}
    </button>
  );
}

// Suggestions and related searches are normal table rows. Only an actionable error needs extra UI.
export function GoogleRelatedSearches({
  controller,
}: {
  controller: Pick<
    KeywordResearchControllerState,
    "rows" | "relatedSearches"
  > & {
    seedSnapshot: Pick<
      KeywordResearchControllerState["seedSnapshot"],
      "isFetching" | "isError" | "isPending" | "error" | "refetch"
    >;
  };
}) {
  const { seedSnapshot, rows, relatedSearches } = controller;
  if (
    relatedSearches?.length ||
    rows.some((row) => row.fromGoogleSuggest || row.fromGoogleRelated) ||
    seedSnapshot.isFetching ||
    (!seedSnapshot.isError && !(seedSnapshot.isPending && !rows.length))
  )
    return null;
  return (
    <div className="flex items-center flex-wrap gap-2 text-xs">
      {getErrorCode(seedSnapshot.error) === "INSUFFICIENT_CREDITS" ? (
        "اعتبار برای دریافت جست‌وجوهای مرتبط گوگل کافی نیست."
      ) : (
        <>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => void seedSnapshot.refetch()}
          >
            دریافت جست‌وجوهای مرتبط گوگل
          </button>
          <span>ممکن است اعتبار مصرف کند.</span>
        </>
      )}
    </div>
  );
}
