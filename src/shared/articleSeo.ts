import { DomUtils, ElementType, parseDocument } from "htmlparser2";
import { validHierarchy } from "./editorial";
import { inspectArticleDraft, countWords } from "./articleDraft";
import { articleStyles, stripContents } from "./articlePresentation";
import { normalizeTopicText } from "./contentClusters";

type Picture = {
  url: string;
  alt: string;
  caption?: string;
  description?: string;
};
type Input = {
  html: string;
  title: string;
  slug: string;
  keyword: string;
  description: string;
  metaTitle?: string;
  related: string[];
  domain: string;
  page?: string;
  lang: string;
  featured?: Picture | null;
  media?: Picture[];
  internal: { title: string; url: string }[];
  sources: { title?: string; url: string; proof?: { at: string } }[];
  schemaFaq?: boolean;
};
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function safeUrl(s: string) {
  try {
    const url = new URL(s);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return;
    return url;
  } catch {
    return;
  }
}
const host = (s: URL) => s.hostname.replace(/^www\./, "");
export function faqOf(html: string) {
  const entries: { question: string; answer: string }[] = [];
  let faq = false,
    question = "";
  for (const n of parseDocument(stripContents(html)).children) {
    if (n.type !== ElementType.Tag) continue;
    const text = DomUtils.innerText(n).trim();
    if (n.name === "h2")
      faq =
        /پرسش.های متداول|س[ؤو]الات متداول|frequently asked questions|^faq$/i.test(
          text,
        );
    if (!faq) continue;
    if (n.name === "h3") {
      if (question || !/[?؟]$/.test(text)) return [];
      question = text;
    } else if (question) {
      if (n.name !== "p" || countWords(text) < 6 || /[?؟]$/.test(text))
        return [];
      entries.push({ question, answer: text });
      question = "";
    }
  }
  if (
    question ||
    new Set(entries.map((e) => normalizeTopicText(e.question))).size !==
      entries.length ||
    new Set(entries.map((e) => normalizeTopicText(e.answer))).size !==
      entries.length
  )
    return [];
  return entries;
}
export function makeSeo(i: Input) {
  const check = inspectArticleDraft(i.html);
  const site = safeUrl(
    i.domain.includes("://") ? i.domain : "https://" + i.domain,
  );
  const inside = (s: string) => {
    const u = safeUrl(s);
    return u && site && host(u) === host(site);
  };
  const url = i.page && inside(i.page) ? i.page : undefined;
  const title = i.metaTitle?.trim() || i.title.trim(),
    description = i.description.trim();
  const image =
    i.featured?.url && safeUrl(i.featured.url) ? i.featured : undefined;
  const sources = i.sources
    .filter(
      (s) =>
        s.proof &&
        safeUrl(s.url) &&
        !inside(s.url) &&
        check.links.some((l) => l.href === s.url),
    )
    .map((s) => ({ url: s.url, title: s.title, checkedAt: s.proof?.at }));
  const internal = i.internal.filter((s) => inside(s.url) && s.url !== url);
  const related = [
    ...new Set(i.related.filter((s) => s && s !== i.keyword)),
  ].slice(0, 12);
  const faq = faqOf(i.html);
  const issues: { section: string; reason: string; fix: string }[] = [];
  const add = (section: string, reason: string, fix: string) =>
    issues.push({ section, reason, fix });
  if (!i.title.trim() || /<h1\b/i.test(i.html))
    add(
      "H1",
      "عنوان اصلی خالی یا تکراری است.",
      "عنوان را فقط در فیلد اصلی نگه دارید.",
    );
  if (!check.supportedHtml)
    add(
      "HTML",
      "قالب پشتیبانی نمی‌شود.",
      "از تگ‌های مجاز بدون ویژگی اجرایی استفاده کنید.",
    );
  if (!validHierarchy(check.outline))
    add(
      "تیترها",
      "یک سطح تیتر جا افتاده است.",
      "هر زیرتیتر را یک سطح بعد از والدش قرار دهید.",
    );
  if (!description || description.length > 165 || !title || title.length > 80)
    add(
      "متادیتا",
      "عنوان یا توضیح جست‌وجو کامل نیست.",
      "عنوان کوتاه و توضیح دقیق بنویسید.",
    );
  if (!i.slug || !i.keyword.trim())
    add(
      "مشخصات",
      "نامک یا عبارت هدف خالی است.",
      "نامک و کلمهٔ کلیدی اصلی را تکمیل کنید.",
    );
  if (image && !image.alt.trim())
    add(
      "تصویر شاخص",
      "متن جایگزین ندارد.",
      "آنچه در تصویر دیده می‌شود را توصیف کنید.",
    );
  if (
    /<h2[^>]*>(?:پرسش.های متداول|س[ؤو]الات متداول|frequently asked questions|FAQ)/i.test(
      i.html,
    ) &&
    !faq.length
  )
    add(
      "FAQ",
      "پرسش یا پاسخ ناقص یا تکراری است.",
      "برای هر پرسش یک پاسخ مستقل بنویسید.",
    );
  for (const l of check.links)
    if (![...internal, ...sources].some((r) => r.url === l.href))
      add(
        "پیوند",
        l.label,
        "مقصد را با صفحات تأییدشدهٔ پروژه یا منابع خوانده‌شده تطبیق دهید.",
      );
  if (
    /(?:https?:\/\/|www\.|TODO|\{\{|(?:[+۰-۹٠-٩\d][ ().-]*){8,})/i.test(
      check.text,
    )
  )
    add(
      "متن",
      "نشانی خام، شماره یا جای خالی پیدا شد.",
      "اطلاعات را از دادهٔ تأییدشده بگیرید.",
    );
  const graph: object[] = [];
  if (check.supportedHtml && i.title.trim() && check.wordCount) {
    graph.push({
      "@type": "Article",
      headline: i.title,
      description,
      url,
      inLanguage: i.lang,
      wordCount: check.wordCount,
      keywords: [i.keyword, ...related].filter(Boolean),
      image: image?.url,
      citation: sources.map((r) => r.url),
    });
    if (site && url && new URL(url).pathname !== "/")
      graph.push({
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: site.hostname,
            item: site.origin + "/",
          },
          { "@type": "ListItem", position: 2, name: i.title, item: url },
        ],
      });
    if (i.schemaFaq && faq.length && !issues.length)
      graph.push({
        "@type": "FAQPage",
        mainEntity: faq.map(({ question, answer }) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      });
  }
  return {
    title,
    description,
    slug: i.slug,
    primaryQuery: i.keyword,
    related,
    internal,
    sources,
    images: (i.media ?? []).filter((pic) => safeUrl(pic.url)),
    openGraph: { title, description, image: image?.url, alt: image?.alt, url },
    featured: image,
    jsonLd: { "@context": "https://schema.org", "@graph": graph },
    issues,
  };
}
export function standalone(i: Input) {
  if (!inspectArticleDraft(i.html).supportedHtml) throw Error("unsafe");
  const seo = makeSeo(i);
  return (
    '<!doctype html><html lang="' +
    esc(i.lang) +
    '" dir="' +
    (/^(fa|ar|he|ur)/.test(i.lang) ? "rtl" : "ltr") +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(seo.title) +
    '</title><meta name="description" content="' +
    esc(seo.description) +
    '">' +
    Object.entries(seo.openGraph)
      .filter(([, s]) => s)
      .map(
        ([k, s]) =>
          '<meta property="og:' +
          (k === "alt" ? "image:alt" : k) +
          '" content="' +
          esc(s ?? "") +
          '">',
      )
      .join("") +
    "<style>body{max-width:46rem;padding:1rem;margin:auto;font:1rem/2 Tahoma,sans-serif}table{display:block;overflow:auto}" +
    articleStyles +
    '</style></head><body class="seo-article"><h1>' +
    esc(i.title) +
    "</h1>" +
    i.html +
    "</body></html>"
  );
}
export function markdown(html: string, title: string) {
  type N = ReturnType<typeof parseDocument>["children"][number];
  function part(n: N): string {
    if (n.type === ElementType.Text)
      return n.data.replace(/([[\]\x60*<>])/g, "\\$1");
    if (n.type !== ElementType.Tag) return "";
    const t = n.children.map(part).join("");
    if (/^h[2-6]$/.test(n.name))
      return "\n" + "#".repeat(Number(n.name[1])) + " " + t + "\n\n";
    if (n.name === "a")
      return (
        "[" + t + "](" + encodeURI(n.attribs.href).replaceAll(")", "%29") + ")"
      );
    if (n.name === "li") return "- " + t.trim() + "\n";
    if (n.name === "strong") return "**" + t + "**\n";
    if (n.name === "th" || n.name === "td")
      return "| " + t.replaceAll("|", "\\|") + " ";
    if (n.name === "tr")
      return (
        t +
        "|\n" +
        (n.children.some((c) => "name" in c && c.name === "th")
          ? "| --- ".repeat(
              n.children.filter((c) => "name" in c && c.name === "th").length,
            ) + "|\n"
          : "")
      );
    return (
      t + (["p", "br", "aside", "ul", "ol"].includes(n.name) ? "\n\n" : "")
    );
  }
  if (!inspectArticleDraft(html).supportedHtml) throw Error("unsafe");
  return (
    "# " +
    title.replace(/[<>\n]/g, "") +
    "\n\n" +
    parseDocument(stripContents(html)).children.map(part).join("").trim()
  );
}
