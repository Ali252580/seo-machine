import { isRecord } from "../storedFields";
import { portfolioArchive } from "@/shared/portfolioLinks";
import { load } from "cheerio";
import { isArchive, pathType, type PageType } from "@/shared/clusterPageType";

export function declaredCanonical(html: string, url: string) {
  const $ = load(html);
  const links = $("head link[rel~=canonical]").toArray();
  const href =
    links.length === 1 ? $(links[0]).attr("href")?.trim() : undefined;
  if (!href) return;
  try {
    const target = new URL(href, url);
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (
      target.hostname.replace(/^www\./, "") !== host ||
      target.port ||
      target.username ||
      target.password ||
      !/^https?:$/.test(target.protocol)
    )
      return;
    target.hash = "";
    if (target.href.length <= 1000) return target.href;
  } catch {
    return;
  }
}
// Inspect only the page itself. Product cards, breadcrumbs and related article
// items inside an ItemList are not the primary entity of the page.
export function inspectPageType(
  html: string,
  url: string,
): PageType | undefined {
  const $ = load(html);
  const classes = new Set(($("body").attr("class") ?? "").split(/\s+/));
  const has = (...names: string[]) => names.some((name) => classes.has(name));
  if (
    has(
      "tax-product_cat",
      "tax-product_tag",
      "post-type-archive-product",
      "woocommerce-shop",
    )
  )
    return "productCategory";
  if (
    has(
      "tax-portfolio_category",
      "tax-portfolio-category",
      "tax-project_category",
      "post-type-archive-avada_portfolio",
      "post-type-archive-portfolio",
    )
  )
    return "portfolioCategory";
  if (portfolioArchive({ url, title: $("h1").first().text() }))
    return "portfolioCategory";
  if (has("category", "blog", "tag")) return "articleCategory";
  if (
    has(
      "single-avada_portfolio",
      "single-portfolio",
      "single-project",
      "single-fl-portfolio",
    )
  )
    return "portfolio";
  if (has("single-product")) return "product";
  const heading = $("h1").first().text().trim();
  if (
    /^(?:پروژه |نمونه کار |case study\b)/i.test(heading) ||
    (/کارفرما\s*[:：]/u.test($("p").text()) &&
      /پروژه|متر مربع|مترمربع|اجرا/u.test($("p").text()))
  )
    return "portfolio";
  if (has("single-post")) return "article";
  const schema = new Set<string>();
  const collect = (node: unknown, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 4) return;
    if (Array.isArray(node)) {
      for (const item of node) collect(item, depth + 1);
      return;
    }
    if (!isRecord(node)) return;
    const data = node;
    for (const name of [data["@type"]].flat())
      if (typeof name === "string") schema.add(name.split("/").pop()!);
    collect(data["@graph"], depth + 1);
    collect(data.mainEntity, depth + 1);
  };
  $('script[type="application/ld+json"]').each((_, tag) => {
    try {
      collect(JSON.parse($(tag).text()));
    } catch {
      /* malformed publisher data */
    }
  });
  const path = pathType(url);
  if (schema.has("CollectionPage") || has("archive")) {
    if (path && isArchive(path)) return path;
    if ($("main ul.products,main .woocommerce-loop-product__link").length)
      return "productCategory";
    return "category";
  }
  if (
    schema.has("ProductGroup") ||
    schema.has("Product") ||
    $(
      'meta[property="og:type"][content="product"], main [itemtype$="/Product"] form.cart',
    ).length
  )
    return "product";
  if (schema.has("CaseStudy") || schema.has("Project")) return "portfolio";
  if (schema.has("Service")) return "service";
  if (
    schema.has("BlogPosting") ||
    schema.has("Article") ||
    schema.has("NewsArticle")
  )
    return "article";
  if (
    $('meta[property="og:type"][content="article"]').length &&
    !path &&
    $("article time[datetime]").length
  )
    return "article";
}
