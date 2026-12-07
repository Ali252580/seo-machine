import { DomUtils, parseDocument } from "htmlparser2";
import { isArticleLinkTag } from "./articleLink";
import { normalizeTopicText } from "./contentClusters";

export const ARTICLE_MIN_WORDS = 180;
export const ARTICLE_MIN_SECTIONS = 2;

export function isSupportedArticleHtml(html: string) {
  const tags = html.match(/<[^>]*>/g) ?? [];
  return (
    tags.every(
      (tag) =>
        /^<\/?(?:h2|h3|p|ul|ol|li|strong|em|br)>$/i.test(tag) ||
        isArticleLinkTag(tag),
    ) && !/[<>]/.test(html.replace(/<[^>]*>/g, ""))
  );
}

export function inspectArticleDraft(html: string) {
  const document = parseDocument(
    html.replace(/<\/(?:h2|h3|p|li|ul|ol)>|<br>/gi, "$& "),
  );
  const text = DomUtils.innerText(document.children).trim();
  const headings = DomUtils.findAll(
    (tag) => tag.name === "h2",
    document.children,
  )
    .map((heading) => normalizeTopicText(DomUtils.textContent(heading)))
    .filter(Boolean);
  const distinctSections = new Set(headings).size;
  return {
    text,
    wordCount: text.split(/\s+/u).filter(Boolean).length,
    distinctSections,
    repeatedHeadings: headings.length - distinctSections,
    links: DomUtils.findAll((tag) => tag.name === "a", document.children).map(
      (link) => ({
        href: link.attribs.href ?? "",
        label: DomUtils.textContent(link).trim(),
      }),
    ),
    supportedHtml: isSupportedArticleHtml(html),
  };
}

export function articleContainsKeyword(text: string, keyword: string) {
  const phrase = normalizeTopicText(keyword);
  return (
    Boolean(phrase) && ` ${normalizeTopicText(text)} `.includes(` ${phrase} `)
  );
}

export function suggestArticleSlug(title: string) {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ي]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}
