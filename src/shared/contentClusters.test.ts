import { expect, it } from "vitest";
import {
  sameSitePage,
  matchesClusterPage,
  isEditorialPage,
  suggestClusterPages,
  contentClustersSchema,
  clusterSearchTopic,
  suggestContentClusters,
  clusterLinkTargets,
  clusterRelation,
} from "./contentClusters";
it("searches Persian URL slugs and recorded phrases without mixing Arabic glyphs", () => {
  const page = {
    title: "باغ",
    url: "https://site.test/" + encodeURIComponent("روف-گاردن"),
    gsc: { start: "1", end: "2", terms: ["لوله‌كشي در تهران"] },
  };
  expect(matchesClusterPage(page, "روف گاردن")).toBe(true);
  expect(matchesClusterPage(page, "لوله کشی")).toBe(true);
  expect(matchesClusterPage(page, "unrelated")).toBe(false);
});
it("keeps real language paths but excludes CMS templates and transaction URLs", () => {
  for (const path of [
    "/fusion_tb_category/header/",
    "/element_category/sections/",
    "/wp-json/wp/v2",
    "/?add-to-cart=4",
    "/fa/checkout/",
    "/?elementor-preview=64",
  ])
    expect(isEditorialPage("https://site.test" + path)).toBe(false);
  expect(isEditorialPage("https://site.test/en/services/")).toBe(true);
});
it("does not cluster different services by a shared city alone", () => {
  expect(
    suggestContentClusters([
      { url: "https://site.test/x", title: "لوله کشی تهران" },
      { url: "https://site.test/y", title: "تعمیر خودرو تهران" },
    ]),
  ).toEqual([]);
});
it("keeps language roots and different locales out of automatic cross-links", () => {
  const hub = { url: "https://site.test/en/", title: "English" };
  const fa = { url: "https://site.test/fa/roof", title: "Roof garden" };
  const en = {
    url: "https://site.test/en/roof",
    title: "Design a roof garden",
  };
  expect(suggestClusterPages(hub, [en])).toEqual([]);
  expect(suggestClusterPages(fa, [en])).toEqual([]);
});
it("rejects links between siblings based on local and site labels alone", () => {
  const pillar = { url: "https://example.com/home", title: "تأسیسات" };
  const a = {
    url: "https://example.com/plumbing",
    title: "لوله کشی در غرب تهران | آرامکس",
  };
  const b = {
    url: "https://example.com/repairs",
    title: "تعمیر ماشین در غرب تهران | آرامکس",
  };
  expect(clusterLinkTargets({ pillar, pages: [a, b] }, a.url)).toEqual([
    pillar,
  ]);
});
it("plans pillar links and only the two most related sibling articles", () => {
  const pillar = { url: "https://example.com/hub", title: "مرجع" };
  const pages = [
    { url: "https://example.com/a", title: "آبیاری باغ سبز" },
    { url: "https://example.com/b", title: "نگهداری باغ" },
    { url: "https://example.com/c", title: "روش آبیاری باغ" },
    { url: "https://example.com/d", title: "کاشت باغ" },
    { url: "https://example.com/e", title: "تعمیر خودرو" },
  ];
  const cluster = { pillar, pages };
  expect(clusterLinkTargets(cluster, pillar.url)).toEqual(pages);
  expect(clusterLinkTargets(cluster, pages[0].url)).toEqual([
    pillar,
    pages[2],
    pages[1],
  ]);
  expect(clusterLinkTargets(cluster, pages[4].url)).toEqual([pillar]);
  expect(clusterLinkTargets(cluster, "unknown")).toEqual([]);
  expect(
    clusterRelation(pillar, { ...pages[0], categoryUrls: [pillar.url] }),
  ).toBe("عضو دسته‌بندی");
  expect(clusterRelation(pillar, { ...pages[0], parentUrl: pillar.url })).toBe(
    "زیر‌دستهٔ ثبت‌شده",
  );
  expect(clusterRelation(pages[0], pages[2])).toContain("آبیاری، باغ");
  expect(clusterRelation(pillar, pages[4])).toBe("ارتباط نیازمند بررسی دستی");
});
it("proposes disjoint groups, deduplicates URLs and leaves unrelated pages unassigned", () => {
  const pages = [
    { url: "https://example.com/a", title: "طراحی باغ" },
    { url: "https://example.com/b", title: "هزینه طراحی باغ" },
    { url: "https://example.com/c", title: "تعمیر موتور" },
  ];
  expect(suggestContentClusters([...pages, pages[0]])).toEqual([
    { pillar: pages[0], pages: [pages[1]] },
  ]);
  expect(suggestContentClusters([])).toEqual([]);
  expect(suggestContentClusters([pages[0], pages[2]])).toEqual([]);
});

it("ranks article titles even outside category membership and ignores generic title words", () => {
  const pillar = {
    url: "https://example.com/category/roof",
    title: "روف گاردن",
    kind: "category" as const,
  };
  const article = {
    url: "https://example.com/care",
    title: "راهنمای نگهداری روف گاردن",
    kind: "article" as const,
  };
  expect(suggestClusterPages(pillar, [pillar, article])).toEqual([article]);
  expect(suggestContentClusters([pillar, article])[0].pages).toEqual([article]);
  expect(
    suggestContentClusters([
      { ...article, title: "راهنمای خرید خودرو" },
      {
        ...article,
        url: "https://example.com/other",
        title: "راهنمای نگهداری باغ",
      },
    ]),
  ).toEqual([]);
  expect(
    suggestClusterPages({ ...pillar, kind: undefined }, [
      { ...article, url: "https://example.com/weak", title: "طراحی گاردن" },
      article,
    ])[0],
  ).toEqual(article);
});
it("decodes category URLs into search topics without fetching the supplied URL", () => {
  expect(
    clusterSearchTopic(
      "https://example.com/category/%D8%B1%D9%88%D9%81-%DA%AF%D8%A7%D8%B1%D8%AF%D9%86/",
    ),
  ).toBe("روف گاردن");
  expect(clusterSearchTopic("  طراحی باغ  ")).toBe("طراحی باغ");
  expect(clusterSearchTopic("https://example.com/")).toBe("");
  expect(clusterSearchTopic("https://example.com/%invalid")).toBe(
    "https://example.com/%invalid",
  );
});
it("restricts cluster pages to the project host and safe protocols", () => {
  expect(sameSitePage("https://www.example.com/article", "example.com")).toBe(
    true,
  );
  for (const url of [
    "https://example.com.evil.test/a",
    "javascript:alert(1)",
    "https://user:pass@example.com/a",
    "https://other.test/a",
  ])
    expect(sameSitePage(url, "example.com")).toBe(false);
});
it("suggests overlapping titles without including the pillar itself", () => {
  const pillar = { url: "https://example.com/a", title: "راهنمای طراحی باغ" };
  const related = { url: "https://example.com/b", title: "آبیاری باغ" };
  expect(
    suggestClusterPages(pillar, [
      pillar,
      related,
      { url: "https://example.com/c", title: "تعمیر موتور" },
    ]),
  ).toEqual([related]);
  expect(contentClustersSchema.parse([{ pillar, pages: [] }])).toEqual([
    { pillar, pages: [] },
  ]);
  expect(contentClustersSchema.safeParse([{ pages: [] }]).success).toBe(false);
  expect(
    contentClustersSchema.safeParse([
      { pillar, pages: Array(21).fill(related) },
    ]).success,
  ).toBe(false);
});

it("ranks recorded membership, nested topic paths, then genuine title and slug matches", () => {
  const pillar = { url: "https://site.test/roof-garden", title: "روف گاردن" };
  const member = {
    url: "https://site.test/123",
    title: "سازه",
    categoryUrls: [pillar.url],
  };
  const child = { url: pillar.url + "/cost", title: "برآورد هزینه" };
  const title = { url: "https://site.test/a", title: "طراحی روف گاردن" };
  const slug = {
    url: "https://site.test/blog/roof-garden-maintenance",
    title: "مراقبت فصلی",
  };
  const encoded = {
    url: "https://site.test/blog/" + encodeURIComponent("روف-گاردن"),
    title: "برنامه سالانه",
  };
  expect(
    suggestClusterPages(pillar, [slug, encoded, title, child, member, pillar]),
  ).toEqual([member, child, title, slug, encoded]);
  expect(clusterRelation(pillar, child)).toContain("زیر مسیر");
  expect(clusterRelation(pillar, slug)).toContain("نشانی‌ها");
  expect(clusterRelation(pillar, encoded)).toContain("عنوان و نشانی");
});
it("ignores site branding, boilerplate, dates, query parameters, unrelated folders and ancestor pages", () => {
  const pillar = {
    url: "https://site.test/blog",
    title: "راهنمای خرید باغ | چکادبام",
  };
  const noise = {
    url: "https://site.test/blog/2026?id=باغ",
    title: "راهنمای خرید خودرو | چکادبام",
  };
  expect(
    suggestClusterPages(pillar, [
      noise,
      { ...noise, url: "https://other.test/garden", title: "باغ" },
    ]),
  ).toEqual([]);
  const hub = { ...pillar, url: "https://site.test/garden" };
  expect(
    suggestClusterPages({ ...hub, url: hub.url + "/watering" }, [hub]),
  ).toEqual([]);
  expect(
    suggestClusterPages(hub, [{ ...noise, url: "https://site.test/gardener" }]),
  ).toEqual([]);
  expect(
    suggestClusterPages(hub, [{ ...hub, url: hub.url + "/#prices" }]),
  ).toEqual([]);
});

it("recommends an opaque page for a distinct Search Console subtopic, without requiring lexical overlap between titles", () => {
  const hub = { url: "https://site.test/h", title: "روف گاردن" };
  const page = {
    url: "https://site.test/a",
    title: "آبیاری قطره‌ای",
    gsc: {
      start: "2026-10-01",
      end: "2026-10-28",
      terms: ["آبیاری قطره‌ای روف گاردن"],
    },
  };
  expect(suggestClusterPages(hub, [page])).toEqual([page]);
  expect(clusterRelation(hub, page)).toContain(page.gsc.terms[0]);
  expect(
    suggestClusterPages(hub, [
      { ...page, gsc: { ...page.gsc, terms: ["روف گاردن"] } },
    ]),
  ).toEqual([]);
});

it("keeps duplicate targets and utility pages out of automatic suggestions, including nested URLs", () => {
  const hub = {
    url: "https://site.test/garden",
    title: "راهنمای روف گاردن",
    gsc: {
      start: "2026-10-01",
      end: "2026-10-28",
      terms: ["راهنمای روف گاردن"],
    },
  };
  const alternate = {
    ...hub,
    title: "آموزش روف گاردن",
    url: hub.url + "/learn",
  };
  expect(
    suggestClusterPages(hub, [
      alternate,
      { ...alternate, title: hub.title },
      { ...alternate, title: "سبد خرید" },
    ]),
  ).toEqual([]);
  expect(clusterRelation(hub, alternate)).toContain("نیازمند بررسی هم‌پوشانی");
  expect(clusterRelation(alternate, hub)).toContain("نیازمند بررسی هم‌پوشانی");
  expect(
    suggestClusterPages(hub, [
      {
        ...alternate,
        gsc: { ...hub.gsc, start: "2026-09-01", end: "2026-09-28" },
      },
    ]),
  ).toHaveLength(1);
  const distinct = { ...alternate, title: "خرید تجهیزات روف گاردن" };
  expect(suggestClusterPages(hub, [distinct])).toEqual([distinct]);
  expect(clusterRelation(hub, distinct)).toContain("عبارت مشترک");
});
