import { it, expect, vi } from "vitest";
import { KeywordBookmark } from "./KeywordBookmark";
it.each([
  [false, false, 1],
  [true, false, 0],
  [false, true, 0],
] as const)(
  "saves once without opening the SERP row (saved %s, pending %s)",
  (saved, pending, calls) => {
    const save = vi.fn(),
      stopPropagation = vi.fn();
    const button = KeywordBookmark({
      bookmarks: { pending, has: () => saved, save },
      phrase: "عبارت",
    });
    button.props.onClick({ stopPropagation });
    expect(stopPropagation).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledTimes(calls);
    if (calls) expect(save).toHaveBeenCalledWith(["عبارت"]);
  },
);
