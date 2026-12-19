import { Bookmark, BookmarkCheck } from "lucide-react";
import type { KeywordBookmarks } from "../hooks/useKeywordBookmarks";
export function KeywordBookmark({
  bookmarks,
  phrase,
  label = false,
}: {
  bookmarks: KeywordBookmarks;
  phrase: string;
  label?: boolean;
}) {
  const saved = bookmarks.has(phrase);
  const text = saved ? "ذخیره شده" : "ذخیره در این پروژه";
  return (
    <button
      type="button"
      className={
        "btn btn-sm shrink-0 " +
        (label ? "btn-outline " : "btn-ghost btn-square ") +
        (saved ? "text-success" : "text-primary")
      }
      aria-label={text + " «" + phrase + "»"}
      title={text}
      aria-disabled={saved || bookmarks.pending}
      onClick={(event) => {
        event.stopPropagation();
        if (!saved && !bookmarks.pending) bookmarks.save([phrase]);
      }}
    >
      {saved ? (
        <BookmarkCheck className="size-4" />
      ) : (
        <Bookmark className="size-4" />
      )}
      {label && text}
    </button>
  );
}
