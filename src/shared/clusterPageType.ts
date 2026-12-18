import { z } from "zod";

export const pageTypes = [
  "product",
  "article",
  "portfolio",
  "service",
  "productCategory",
  "articleCategory",
  "portfolioCategory",
  "category",
] as const;
export const pageTypeSchema = z.enum(pageTypes);
export type PageType = z.infer<typeof pageTypeSchema>;
export const typeLabels: Record<PageType | "unknown", string> = {
  product: "محصول",
  article: "مقاله",
  portfolio: "نمونه‌کار",
  service: "خدمات",
  productCategory: "دستهٔ محصولات",
  articleCategory: "دستهٔ مقالات",
  portfolioCategory: "دستهٔ نمونه‌کارها",
  category: "دسته‌بندی",
  unknown: "نامشخص",
};
type Page = { url: string; pageType?: PageType; kind?: string };
export function isArchive(type: PageType | "unknown") {
  return type === "category" || type.endsWith("Category");
}

export function pathType(url: string): PageType | undefined {
  try {
    const parts = new URL(url).pathname
      .split("/")
      .filter(Boolean)
      .map((part) =>
        decodeURIComponent(part)
          .normalize("NFKC")
          .toLowerCase()
          .replace(/[\s_\u200c]+/g, "-"),
      );
    if (/^[a-z]{2}(?:-[a-z]{2})?$/.test(parts[0] ?? "")) parts.shift();
    const [root, second] = parts;
    if (!root) return;
    if (
      /^(product-cat|product-category|product-categories|دسته-محصولات|دسته-محصول)$/.test(
        root,
      )
    )
      return "productCategory";
    if (
      /^(portfolio|project|avada-portfolio|work)s?-(cat|category|categories)$/.test(
        root,
      ) ||
      root === "دسته-نمونه-کار"
    )
      return "portfolioCategory";
    if (/^(category|categories|دسته-بندی)$/.test(root)) return "category";
    if (!second && ["article", "post", "product", "project"].includes(root))
      return;
    if (/^(products?|محصولات|محصول)$/.test(root))
      return !second || second === "category" ? "productCategory" : "product";
    if (
      /^(portfolio|portfolio-items?|projects?|our-work|نمونه-کار(?:ها)?|نمونه-کار-ها|نمونهکار|پروژه-ها)$/.test(
        root,
      )
    )
      return !second || second === "category"
        ? "portfolioCategory"
        : "portfolio";
    if (/^(blog|articles?|posts?|مقالات|وبلاگ|مقاله)$/.test(root))
      return !second || second === "category" ? "articleCategory" : "article";
    if (/^(services?|خدمات)$/.test(root)) return "service";
  } catch {
    return;
  }
}

export function pageTypeOf(page: Page): PageType | "unknown" {
  if (page.pageType) return page.pageType;
  if (page.kind === "article") return "article";
  const path = pathType(page.url);
  if (page.kind === "category")
    return path && isArchive(path) && path !== "category" ? path : "category";
  return path ?? "unknown";
}
export function pageTypeLabel(page: Page) {
  const type = pageTypeOf(page);
  return (
    typeLabels[type] +
    (!page.pageType &&
    !["category", "article"].includes(page.kind ?? "") &&
    type !== "unknown"
      ? " (از نشانی)"
      : "")
  );
}
export function archiveMismatch(
  type: PageType | "unknown",
  other: PageType | "unknown",
) {
  return (
    isArchive(type) &&
    type !== "category" &&
    other !== "unknown" &&
    other !== "category" &&
    type !== other &&
    type !== other + "Category"
  );
}
export function linkPurpose(page: Page) {
  switch (pageTypeOf(page)) {
    case "product":
      return "مشخصات و انتخاب محصول";
    case "portfolio":
      return "مشاهدهٔ نمونهٔ اجراشده";
    case "article":
      return "مطالعهٔ توضیح تکمیلی";
    case "service":
      return "بررسی شرایط دریافت خدمت";
    case "productCategory":
      return "مقایسهٔ محصولات";
    case "portfolioCategory":
      return "دیدن نمونه‌کارهای مرتبط";
    case "articleCategory":
      return "مرور مقاله‌های مرتبط";
    default:
      return "";
  }
}
