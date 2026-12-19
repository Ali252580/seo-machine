import { normalizeTopicText } from "@/shared/contentClusters";
import { load } from "cheerio";

const words = (s: string) => s.match(/[\p{L}\p{M}\u200c]+/gu) ?? [];
// Measure distinct prose in the main content, never image alt text or menu labels.
// This is an eligibility check for writing suggestions, not a Google ranking rule.
export function clusterBody(html: string) {
  const $ = load(html);
  const album =
    $("img").length >= 5 ||
    !!$(".bwg-container,.wp-block-gallery,.gallery,.swiper").length;
  $(
    "script,style,noscript,svg,template,nav,footer,aside,header,form,button,figcaption,dialog,[hidden],[aria-hidden=true],[role=navigation],.comments,#comments,.related,.related-posts,.share,.breadcrumbs,.breadcrumb,.sidebar,.widget,.menu,.post-navigation,.wp-caption-text,.gallery-caption",
  ).remove();
  const root = [
    ".entry-content",
    ".post-content",
    "[itemprop=articleBody]",
    "main",
    "[role=main]",
    "article",
    "body",
  ]
    .map((selector) => $(selector).first())
    .find((el) => el.length)!;
  const media = root.find(
    "img,video,picture,figure,.gallery,.swiper,.wp-block-gallery,[data-bg]",
  ).length;
  root.find("h1,h2,h3,h4,h5,h6,figure,.gallery,.wp-block-gallery").remove();
  const paragraphs = new Set<string>();
  root
    .find("p,li,blockquote,dd,div,section")
    .addBack()
    .each((_, el) => {
      const block = $(el);
      if (block.find("p,div,section,blockquote,li,dd").length) return;
      const text = block.text().replace(/\s+/g, " ").trim();
      const size = words(text).length;
      if (size >= 6 && words(block.find("a").text()).length < size * 0.65)
        paragraphs.add(text);
    });
  const text = normalizeTopicText([...paragraphs].join(" "));
  const tokens = words(text);
  const bodyKind =
    tokens.length >= 40
      ? ("text" as const)
      : media || album
        ? ("visual" as const)
        : ("thin" as const);
  const bodyTerms = [
    ...new Set(tokens.filter((t) => t.length >= 2 && t.length <= 48)),
  ].slice(0, 160);
  return { bodyKind, bodyTerms, bodyWords: tokens.length };
}
