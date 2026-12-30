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
        /^<\/?(?:h2|h3|p|ul|ol|li|strong|em|br|table|thead|tbody|tr|th|td)>$/i.test(
          tag,
        ) || isArticleLinkTag(tag),
    ) && !/[<>]/.test(html.replace(/<[^>]*>/g, ""))
  );
}

export function isArticleEditorialHeading(title: string) {
  const heading = normalizeTopicText(title);
  return (
    /^این (?:صفحه|مقاله|مطلب) برای چه جست ?و ?جو|^(?:هدف|قصد) جست ?و ?جوی? (?:این|همین) (?:صفحه|مقاله|مطلب)(?: |$)/u.test(
      heading,
    ) ||
    /^(?:(?:برای|قبل از|پیش از|هنگام) تماس چه (?:اطلاعاتی|چیزهایی|بگوییم|بگویید)|اطلاعات لازم برای (?:تماس|درخواست خدمت)|چه اطلاعاتی برای (?:تماس|درخواست خدمت|برآورد نوع کار) لازم است|گام بعدی برای رسیدگی به مشکل)(?: |$)/u.test(
      heading,
    )
  );
}

export function inspectArticleDraft(html: string) {
  const document = parseDocument(
    html.replace(/<\/(?:h2|h3|p|li|ul|ol)>|<br>/gi, "$& "),
  );
  const text = DomUtils.innerText(document.children).trim();
  const outline = DomUtils.findAll(
    (tag) => tag.name === "h2" || tag.name === "h3",
    document.children,
  )
    .map((heading) => ({
      level: heading.name === "h2" ? (2 as const) : (3 as const),
      title: DomUtils.textContent(heading).trim(),
    }))
    .filter(({ title }) => Boolean(title));
  const headings = outline
    .filter(({ level }) => level === 2)
    .map(({ title }) => normalizeTopicText(title))
    .filter(Boolean);
  const distinctSections = new Set(headings).size;
  const paragraphs = DomUtils.findAll(
    (tag) => tag.name === "p",
    document.children,
  ).map((paragraph) => normalizeTopicText(DomUtils.textContent(paragraph)));
  const editorNotes =
    outline.some(({ title }) => isArticleEditorialHeading(title)) ||
    paragraphs.some(
      (paragraph) =>
        /(?:^| )(?:این|همین) (?:صفحه|مقاله|مطلب|پیش نویس) (?:باید|بهتر است) (?:هم |ابتدا )?(?:[\p{L}\p{N}]+ ){0,7}(?:بنویسد|توضیح بدهد|توضیح دهد|روشن کند|پوشش دهد|معرفی کند|پاسخ دهد|پرداخته شود)(?: |$)/u.test(
          paragraph,
        ) ||
        /^(?:بر اساس اطلاعات (?:همین|این) پروژه|در این پروژه (?:خدمت|سرویس|محتوا|صفحه))|(?:^| )این صفحه برای (?:همان|این) نیاز نوشته شده/u.test(
          paragraph,
        ) ||
        /(?:^| )بهترین (?:کار|قدم) این است که (?:مشکل|نشانه ها) را (?:به صورت |دقیق تر )?(?:دقیق )?توصیف کنید(?: |$)/u.test(
          paragraph,
        ) ||
        (/^اگر بعد از خواندن این (?:صفحه|مقاله) هنوز/u.test(paragraph) &&
          /(?:بهترین قدم این است که|بر همان پایه).{0,80}(?:نشانه ها|انجام شود)/u.test(
            paragraph,
          )),
    );
  const substantialParagraphs = paragraphs.filter(
    (paragraph) => paragraph.split(" ").length >= 8,
  );
  return {
    text,
    wordCount: text.split(/\s+/u).filter(Boolean).length,
    distinctSections,
    outline,
    editorNotes,
    repeatedParagraphs:
      substantialParagraphs.length - new Set(substantialParagraphs).size,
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
