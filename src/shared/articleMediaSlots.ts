import { ElementType, DomUtils, parseDocument } from "htmlparser2";

export type MediaSlot = {
  key: string;
  label: string;
  excerpt: string;
  offset: number;
};
export const coverKey = "cover";

// Offsets are only at complete top-level block boundaries. No raw image tags
// enter the restricted article HTML. Labels stay stable when paragraphs change.
export function mediaSlots(html: string): MediaSlot[] {
  const cover = { key: coverKey, label: "تصویر شاخص", excerpt: "", offset: 0 };
  const slots = [cover];
  const seen = new Map<string, number>();
  let heading = "";
  let parent = "";
  let inIntro = true;
  for (const node of parseDocument(html, { withEndIndices: true }).children) {
    if (node.type !== ElementType.Tag) continue;
    const label = DomUtils.innerText(node).replace(/\s+/gu, " ").trim();
    if (node.name === "h2" || node.name === "h3") {
      inIntro = false;
      if (node.name === "h2") parent = label;
      heading = node.name === "h3" && parent ? parent + " › " + label : label;
      continue;
    }
    if (
      !["p", "ol", "ul"].includes(node.name) ||
      !label ||
      node.endIndex == null
    )
      continue;
    const excerpt = label.slice(0, 340);
    if (!cover.excerpt) cover.excerpt = excerpt;
    if (inIntro || !heading) continue;
    const index = (seen.get(heading) ?? 0) + 1;
    seen.set(heading, index);
    slots.push({
      key: JSON.stringify([heading, index]),
      label: index === 1 ? heading : heading + " (" + index + ")",
      excerpt,
      offset: node.endIndex + 1,
    });
    heading = "";
  }
  return slots;
}
