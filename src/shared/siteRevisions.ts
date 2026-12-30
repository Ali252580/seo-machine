import { z } from "zod";
import { parseDocument, DomUtils, ElementType } from "htmlparser2";
import {
  clusterLinkTargets,
  clusterLinkUrlKey,
  normalizeTopicText,
  type ContentCluster,
} from "./contentClusters";
import { completeArticleLinks } from "./completeArticleLinks";

export function mapTargets(
  groups: ContentCluster[],
  url: string,
  keyword: string,
) {
  const key = clusterLinkUrlKey(url),
    topic = normalizeTopicText(keyword);
  return groups.flatMap((g) => {
    if (key) return clusterLinkTargets(g, url);
    if (!topic || !topic.includes(" ")) return [];
    const matched = [g.pillar, ...g.pages].filter(
      (p) => normalizeTopicText(p.title) === topic,
    );
    if (matched.length === 1) return clusterLinkTargets(g, matched[0].url);
    const core = normalizeTopicText(g.pillar.title).replace(/ چیست$/, "");
    return core.includes(" ") && (" " + topic + " ").includes(" " + core + " ")
      ? [g.pillar]
      : [];
  });
}
const revision = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  before: z.string(),
  after: z.string(),
  reason: z.string(),
  url: z.string().optional(),
});
export type Edit = z.infer<typeof revision>;
export const versionSchema = z.object({
  url: z.string().url(),
  original: z.string(),
  html: z.string(),
  applied: z.array(revision),
});
export function linkChanges(
  html: string,
  targets: Parameters<typeof completeArticleLinks>[1],
  domain: string,
  source: string,
  excluded: string[] = [],
) {
  const edits: Edit[] = [];
  completeArticleLinks(
    html,
    targets,
    domain,
    [source, ...excluded],
    ({ start, end, url }) => {
      const before = html.slice(start, end);
      edits.push({
        start,
        end,
        before,
        after: '<a href="' + url + '">' + before + "</a>",
        url,
        reason: "پیوند به صفحهٔ مرتبط",
      });
    },
  );
  return edits;
}
const sentences = (s: string) =>
  s
    .split(/[\n.؛!؟]+/)
    .map((x) => x.trim())
    .filter(Boolean);
export function factChanges(html: string, previous: string, current: string) {
  const old = sentences(previous),
    next = sentences(current);
  const edits: Edit[] = [];
  if (!old.length || old.length !== next.length) return edits;
  const doc = parseDocument(html, {
    withStartIndices: true,
    decodeEntities: false,
  });
  const nodes = DomUtils.find(
    (n) => n.type === ElementType.Text,
    doc.children,
    true,
    Infinity,
  );
  for (const node of nodes) {
    if (
      node.type !== ElementType.Text ||
      node.startIndex == null ||
      !node.parent ||
      !("name" in node.parent) ||
      !["p", "li"].includes(node.parent.name)
    )
      continue;
    for (const [i, before] of old.entries()) {
      const after = next[i];
      if (
        before.length < 10 ||
        after === before ||
        !after ||
        /[<>&]/.test(before + after)
      )
        continue;
      const terms = normalizeTopicText(before)
        .split(" ")
        .filter((t) => t.length >= 3);
      if (
        new Set(
          terms.filter((t) => normalizeTopicText(after).split(" ").includes(t)),
        ).size < 2
      )
        continue;
      const offset = node.data.indexOf(before);
      if (
        offset < 0 ||
        node.data.slice(0, offset).trim() ||
        !/^([.؛!؟]|$)/.test(node.data.slice(offset + before.length).trim())
      )
        continue;
      const start = node.startIndex + offset;
      edits.push({
        start,
        end: start + before.length,
        before,
        after,
        reason: "تغییر اطلاعات تأییدشدهٔ سایت",
      });
    }
  }
  return edits;
}
export function applyRevision(html: string, snapshot: string, edit: Edit) {
  if (html !== snapshot || html.slice(edit.start, edit.end) !== edit.before)
    throw new Error("متن تغییر کرده است. دوباره بررسی کنید.");
  return html.slice(0, edit.start) + edit.after + html.slice(edit.end);
}
