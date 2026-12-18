import { DomUtils, parseDocument } from "htmlparser2";
import { inspectArticleDraft } from "./articleDraft";
import {
  clusterLinkUrlKey,
  normalizeTopicText,
  sameSitePage,
  isEditorialPage,
  editorialOverlap,
} from "./contentClusters";

export type ArticleLinkTarget = {
  url: string;
  title: string;
  anchors?: string[];
};

export function linkPhrases(title: string, terms: string[] = []) {
  const clean = normalizeTopicText(title.split(/\s+[|–—-]\s+|[|«»]/)[0]);
  const short = clean
    .replace(/^(?:راهنمای جامع|راهنمای کامل|راهنمای|آموزش|معرفی) /, "")
    .replace(/ چیست$/, "");
  return [...new Set([...terms.map(normalizeTopicText), short, clean])].filter(
    (phrase) =>
      editorialOverlap(phrase, phrase) > 0 &&
      phrase.length >= 5 &&
      phrase.length <= 60 &&
      phrase.split(" ").length >= 2 &&
      phrase.split(" ").length <= 7 &&
      !/^(?:صفحه اصلی|بیشتر بخوانید|کلیک کنید|ادامه مطلب|اینجا کلیک کنید|تماس با ما|درباره ما|خدمات ما|اطلاعات بیشتر|مشاهده جزئیات|مشاهده بیشتر|این صفحه|click here|read more|learn more)$/.test(
        phrase,
      ),
  );
}

// Only wrap existing text. Preserve the original characters, markup and whitespace.
export function completeArticleLinks(
  html: string,
  targets: readonly ArticleLinkTarget[],
  domain: string,
  excluded: string[] = [],
) {
  if (!domain || !targets.length || !html) return html;
  const draft = inspectArticleDraft(html);
  if (!draft.supportedHtml) return html;
  const used = new Set(
    [...excluded, ...draft.links.map((l) => l.href)].map((url) =>
      clusterLinkUrlKey(url),
    ),
  );
  const labels = new Set(draft.links.map((l) => normalizeTopicText(l.label)));
  let remaining =
    Math.min(6, Math.ceil(draft.wordCount / 220)) -
    draft.links.filter((l) => sameSitePage(l.href, domain)).length;
  if (remaining <= 0) return html;
  const root = parseDocument(html, {
    withStartIndices: true,
    withEndIndices: true,
    decodeEntities: false,
  });
  const paragraphs = DomUtils.findAll(
    (tag) => tag.name === "p",
    root.children,
  ).filter((p) => {
    for (let parent = p.parent; parent; parent = parent.parent)
      if ("name" in parent && ["a", "h2", "h3", "p"].includes(parent.name))
        return false;
    return !DomUtils.findOne((tag) => tag.name === "a", p.children);
  });
  const edits: { start: number; end: number; url: string }[] = [];
  const occupied = new Set<number>();
  // A shared query is not a unique anchor. Prefer a single, more specific
  // destination label when unrelated pages claim the same search term.
  const claims = new Map<string, Set<string>>();
  for (const target of targets) {
    if (!sameSitePage(target.url, domain) || !isEditorialPage(target.url))
      continue;
    const owner = clusterLinkUrlKey(target.url);
    if (!owner || used.has(owner)) continue;
    for (const phrase of linkPhrases(target.title, target.anchors)) {
      const owners = claims.get(phrase) ?? new Set<string>();
      owners.add(owner);
      claims.set(phrase, owners);
    }
  }
  for (const target of targets) {
    if (remaining <= 0) break;
    const key = clusterLinkUrlKey(target.url);
    if (
      !key ||
      used.has(key) ||
      !sameSitePage(target.url, domain) ||
      !isEditorialPage(target.url)
    )
      continue;
    const url = new URL(target.url).href.replace(/&/g, "&amp;");
    const phrases = linkPhrases(target.title, target.anchors);
    nextTarget: for (const phrase of phrases) {
      if (labels.has(phrase) || (claims.get(phrase)?.size ?? 0) > 1) continue;
      const pattern = phrase
        .split(" ")
        .map((w) => w.replace(/ی/g, "[یي]").replace(/ک/g, "[کك]"))
        .join("[\\s\\u200c]+");
      const re = new RegExp(
        "(?<![\\p{L}\\p{N}\\u200c])" + pattern + "(?![\\p{L}\\p{N}\\u200c])",
        "iu",
      );
      for (const [index, p] of paragraphs.entries()) {
        if (occupied.has(index)) continue;
        for (const node of DomUtils.find(
          (n) => n.type === "text",
          p.children,
          true,
          Infinity,
        )) {
          if (node.type !== "text" || node.startIndex == null) continue;
          const match = re.exec(node.data);
          if (!match) continue;
          const start = node.startIndex + match.index;
          edits.push({ start, end: start + match[0].length, url });
          labels.add(phrase);
          used.add(key);
          occupied.add(index);
          remaining--;
          break nextTarget;
        }
      }
    }
  }
  for (const { start, end, url } of edits.sort((a, b) => b.start - a.start)) {
    html =
      html.slice(0, start) +
      '<a href="' +
      url +
      '">' +
      html.slice(start, end) +
      "</a>" +
      html.slice(end);
  }
  return html;
}
