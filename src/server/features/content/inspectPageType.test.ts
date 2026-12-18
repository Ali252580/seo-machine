import { expect, it } from "vitest";
import { inspectPageType } from "./inspectPageType";
import { pageTypeOf } from "@/shared/clusterPageType";
import {
  clusterLinkTargets,
  contentClustersSchema,
  suggestContentClusters,
  suggestClusterPages,
} from "@/shared/contentClusters";
import { structureLinks } from "./siteCategories";
const root = "https://example.com";
it.each([
  ["single-product", "product"],
  ["single-post", "article"],
  ["single-avada_portfolio", "portfolio"],
  ["tax-portfolio_category", "portfolioCategory"],
  ["tax-product_cat", "productCategory"],
  ["category", "articleCategory"],
])("uses CMS page evidence for %s", (klass, type) => {
  expect(
    inspectPageType(
      '<body class="' +
        klass +
        '"><article class="type-product"></article></body>',
      root + "/blog/x",
    ),
  ).toBe(type);
});
it("reads main entity and leaves product cards inside an article alone", () => {
  const script = (data: unknown) =>
    '<script type="application/ld+json">' + JSON.stringify(data) + "</script>";
  expect(
    inspectPageType(
      script({
        "@graph": [
          { "@type": "WebPage", mainEntity: { "@type": ["Product"] } },
        ],
      }),
      root + "/22",
    ),
  ).toBe("product");
  expect(
    inspectPageType(
      script({ "@type": "BlogPosting", mentions: { "@type": "Product" } }),
      root + "/22",
    ),
  ).toBe("article");
  expect(
    inspectPageType(
      script({
        "@type": "CollectionPage",
        mainEntity: {
          "@type": "ItemList",
          itemListElement: [{ "@type": "Product" }],
        },
      }),
      root + "/product-category/roof",
    ),
  ).toBe("productCategory");
  expect(
    inspectPageType(
      '<script type="application/ld+json">{</script><nav>محصول</nav>',
      root + "/123",
    ),
  ).toBeUndefined();
});
it("reads product and portfolio links with opaque URLs in archives", () => {
  const items = structureLinks(
    '<a class="woocommerce-loop-product__link" href="/43">محصول</a><article class="type-avada_portfolio"><h2><a href="/abc">بام</a></h2></article>',
    root + "/cat",
    true,
  );
  expect(items.map(pageTypeOf)).toEqual(["product", "portfolio"]);
});
it("separates localized detail pages, archives and descriptive blog posts", () => {
  const types = [
    "/fa/product/x",
    "/product-category/roof",
    "/portfolio-items/roof",
    "/نمونه-کار/بام",
    "/portfolio_category/garden",
    "/blog/product-review",
    "/123",
  ].map((path) => pageTypeOf({ url: root + path }));
  expect(types).toEqual([
    "product",
    "productCategory",
    "portfolio",
    "portfolio",
    "portfolioCategory",
    "article",
    "unknown",
  ]);
});
it("never groups a product, article or portfolio under the wrong archive even with matching titles and category hints", () => {
  const archive = {
    url: root + "/a",
    title: "باغ",
    pageType: "portfolioCategory" as const,
  };
  const project = {
    url: root + "/b",
    title: "اجرای باغ",
    pageType: "portfolio" as const,
    categoryUrls: [archive.url],
  };
  const product = {
    url: root + "/product/c",
    title: "تجهیزات باغ",
    categoryUrls: [archive.url],
  };
  const article = {
    url: root + "/blog/d",
    title: "طراحی باغ",
    categoryUrls: [archive.url],
  };
  expect(suggestClusterPages(archive, [product, article, project])).toEqual([
    project,
  ]);
  const [cluster] = contentClustersSchema.parse([
    { pillar: archive, pages: [project, product, article] },
  ]);
  expect(clusterLinkTargets(cluster, archive.url).map((p) => p.url)).toEqual([
    project.url,
  ]);
  expect(suggestContentClusters([project, product])).toEqual([]);
});
it("keeps explicitly different languages apart inside a saved map", () => {
  const pillar = { url: root + "/en-us/garden", title: "Garden" };
  expect(
    clusterLinkTargets(
      {
        pillar,
        pages: [{ url: root + "/fa/garden-design", title: "Garden design" }],
      },
      pillar.url,
    ),
  ).toEqual([]);
});
