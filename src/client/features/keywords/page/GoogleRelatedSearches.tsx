import { autocompletePreview } from "@/shared/keywordRelevance";
import { KeywordBookmark } from "./KeywordBookmark";
import type { KeywordBookmarks } from "../hooks/useKeywordBookmarks";
import { Search } from "lucide-react";
import { getErrorCode } from "@/client/lib/error-messages";
import type { KeywordResearchControllerState } from "./types";

export function GoogleRelatedSearches({
  controller,
}: {
  controller: Pick<
    KeywordResearchControllerState,
    | "bookmarks"
    | "controlsForm"
    | "searchedKeyword"
    | "seedSnapshot"
    | "relatedSearches"
    | "rows"
  >;
}) {
  const { controlsForm, searchedKeyword, relatedSearches, seedSnapshot, rows } =
    controller;
  if (!searchedKeyword) return null;
  const pick = (phrase: string) => {
    controlsForm.setFieldValue("keyword", phrase);
    const input = document.getElementById("keyword-research-input");
    input?.focus({ preventScroll: true });
    input?.scrollIntoView({ block: "center" });
  };
  if (!relatedSearches?.length) {
    const alternatives = autocompletePreview(rows, searchedKeyword);
    if (alternatives.length)
      return (
        <RelatedSearchList
          bookmarks={controller.bookmarks}
          phrases={alternatives}
          seed={searchedKeyword}
          onPick={pick}
          autocomplete
        />
      );
    if (seedSnapshot.isFetching)
      return (
        <p role="status" className="text-sm opacity-70">
          دریافت جست‌وجوهای مرتبط گوگل…
        </p>
      );
    if (seedSnapshot.isError || (seedSnapshot.isPending && !rows.length)) {
      const denied =
        getErrorCode(seedSnapshot.error) === "INSUFFICIENT_CREDITS";
      return (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {denied ? (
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
              <span className="text-xs opacity-70">
                ممکن است اعتبار مصرف کند.
              </span>
            </>
          )}
        </div>
      );
    }
    return seedSnapshot.isSuccess ? (
      <p className="text-xs opacity-70">
        در پاسخ گوگل برای این عبارت، جست‌وجوی مرتبطی دریافت نشد.
      </p>
    ) : null;
  }
  return (
    <RelatedSearchList
      bookmarks={controller.bookmarks}
      phrases={relatedSearches}
      seed={searchedKeyword}
      onPick={pick}
    />
  );
}

export function RelatedSearchList({
  phrases,
  seed,
  onPick,
  bookmarks,
  autocomplete = false,
}: {
  phrases: string[];
  seed: string;
  onPick: (phrase: string) => void;
  bookmarks?: KeywordBookmarks;
  autocomplete?: boolean;
}) {
  const label = autocomplete
    ? "پیشنهادهای تکمیل خودکار گوگل"
    : "جست‌وجوهای مرتبط گوگل";
  return (
    <section
      className="space-y-3 rounded-2xl border border-base-300 bg-base-100 p-3 sm:p-5"
      aria-label={label}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">
          {label} برای «<bdi>{seed}</bdi>»
        </h2>
        <span className="text-xs text-base-content/65">
          برای قرار دادن عبارت در کادر جست‌وجو، آن را انتخاب کنید.
        </span>
      </div>
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
        {phrases.map((phrase) => (
          <div
            className="flex items-center rounded-xl bg-base-200 pe-1"
            key={phrase}
          >
            <button
              type="button"
              onClick={() => onPick(phrase)}
              className="flex flex-1 min-w-0 min-h-11 items-center justify-between gap-2 rounded-xl bg-base-200 px-3 py-2 text-start text-sm hover:bg-primary/10 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary sm:px-4 sm:py-3"
            >
              <bdi className="min-w-0 break-words">{phrase}</bdi>
              <Search
                aria-hidden="true"
                size={16}
                className="shrink-0 opacity-60"
              />
            </button>
            {bookmarks && (
              <KeywordBookmark bookmarks={bookmarks} phrase={phrase} />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
