import type { Article, LiveInput } from "@/shared/liveWriting";
// Only remove transport labels if doing so restores the exact approved heading.
export function cleanWriterHeadings(
  draft: Article,
  plan: LiveInput["plan"],
): Article {
  if (!plan) return draft;
  return {
    ...draft,
    blocks: draft.blocks.map((b) => {
      const item = plan.outline.find((o) => o.id === b.id);
      if (!item) return b;
      const prefix = /^\s*(B[1-9]\d?)\s*(?:[:·\-–—]\s*|\s+)/u.exec(b.text);
      if (!prefix || prefix[1] !== b.id) return b;
      const text = b.text.slice(prefix[0].length);
      return text.split(/\r?\n/)[0] === item.heading ? { ...b, text } : b;
    }),
  };
}
