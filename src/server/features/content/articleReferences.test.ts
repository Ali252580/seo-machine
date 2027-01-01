import { expect, it, vi } from "vitest";
import { collectArticleReferences } from "./articleReferences";
const page = (title: string, body: string) =>
  `<title>${title}</title><aside><p>hidden navigation ${"roof ".repeat(20)}</p></aside><main><h2>Drainage</h2><ol><li>Inspect</li></ol><p>${body}</p></main>`;
it("reads five distinct relevant hosts including two project rivals and an English institution", async () => {
  const keyword = "روف گاردن";
  const results = [
    "college.edu",
    "first.ir",
    "second.ir",
    "blog.net",
    "docs.net",
    "blog.net",
  ].map((host, i) => ({
    url: "https://" + host + "/guide",
    title: i ? keyword : "Green roof construction",
    rank: i + 1,
    referringDomains: null,
    translatedTopic: "green roof",
  }));
  const result = await collectArticleReferences(
    "own.ir",
    {
      keyword,
      deep: true,
      results,
      competitors: ["first.ir", "second.ir"],
      selected: [],
    },
    async (url) =>
      url.includes("college")
        ? page(
            "Green roof",
            "Green roof drainage and soil conditions must be checked before construction.",
          )
        : page(
            keyword,
            "راهنمای اجرای روف گاردن و بررسی وضعیت زهکشی در مراحل آماده‌سازی بام ساختمان",
          ),
  );
  expect(result.references).toHaveLength(5);
  expect(
    result.references.filter((r) => r.reason.includes("رقیب ثبت")),
  ).toHaveLength(2);
  expect(result.references[0].reason).toContain("انگلیسی");
});
it("does not count an unrelated page that shares only one generic word", async () => {
  const result = await collectArticleReferences(
    "own.ir",
    {
      keyword: "آموزش باغبانی",
      deep: true,
      results: [],
      selected: ["https://manual.org/example"],
    },
    async () =>
      page(
        "آموزش نقاشی",
        "آموزش ترکیب رنگ و انتخاب ابزار مناسب برای نقاشی با رنگ روغن روی بوم سفید",
      ),
  );
  expect(result.references).toEqual([]);
});
const item = (url: string) => ({
  url,
  title: "Green roof maintenance",
  referringDomains: null,
});
it("prefers selected and institutional pages, reads distinct external sites, and returns actual body text", async () => {
  const read = vi.fn(async () =>
    page(
      "Roof guide",
      "Green roof drainage needs periodic inspection, particularly after storms and before winter.",
    ),
  );
  const result = await collectArticleReferences(
    "example.com",
    {
      keyword: "roof drainage",
      selected: ["https://manual.org/drainage"],
      results: [
        "https://blog.example.com/a",
        "https://blog.net/a",
        "https://blog.net/b",
        "https://college.edu/a",
        "https://fourth.net/a",
      ].map(item),
    },
    read,
  );
  expect(result.attempted).toBe(3);
  expect(result.references.map((r) => r.url)).toEqual([
    "https://manual.org/drainage",
    "https://college.edu/a",
    "https://blog.net/a",
  ]);
  expect(result.references[0].structure).toEqual({
    headings: ["Drainage"],
    formats: ["مراحل شماره‌دار"],
  });
  expect(result.references[0].excerpt).toContain("after storms");
  expect(result.references[0].excerpt).not.toContain("hidden navigation");
});
it("never substitutes a search snippet or error page for an unreadable or unrelated document", async () => {
  const read = vi.fn(async (url: string) =>
    url.includes("missing")
      ? null
      : page(
          "Other subject",
          "This unrelated page discusses cooking a meal and washing the vegetables before dinner.",
        ),
  );
  const data = {
    keyword: "irrigation",
    selected: [],
    results: ["https://missing.net/path", "https://other.net/title"].map(item),
  };
  expect(
    (await collectArticleReferences("example.com", data, read)).references,
  ).toEqual([]);
});

const roofPage = page(
  "Green roof systems",
  "Roof maintenance depends on suitable drainage and regular inspection by the building owner.",
);
it("keeps a topical merchant alongside a manual page and an academic result, even behind multiple academic pages", async () => {
  const rows = [
    "https://college.edu/roof",
    "https://college2.edu/roof",
    "https://vendor.co.uk/products/green-roof",
    "https://example.com/products/roof",
  ].map((url, i) => ({ ...item(url), rank: i + 1 }));
  const { references } = await collectArticleReferences(
    "example.com",
    { keyword: "roof", selected: ["https://manual.net/roof"], results: rows },
    async () => roofPage,
  );
  expect(references.map((r) => r.url)).toEqual([
    "https://manual.net/roof",
    rows[0].url,
    rows[2].url,
  ]);
  expect(references[2].commercial).toBe(true);
  expect(references[2].reason).toContain("رتبهٔ ۳");
});
it("discovers a saved supplier's editorial page from project-scoped competitor domains and its own catalogue", async () => {
  const rows = [
    "https://college.edu/roof",
    "https://another.edu/roof",
    "https://supplier.com.evil.net/blog",
    "https://guides.supplier.com/blog/drainage",
  ].map(item);
  const source =
    '<nav><a href="https://www.supplier.com/fa/cat/5">محصولات ما</a></nav>' +
    roofPage;
  const { references } = await collectArticleReferences(
    "example.com",
    {
      keyword: "roof",
      competitors: ["supplier.com"],
      selected: [],
      results: rows,
    },
    async () => source,
  );
  expect(references[1].url).toBe(rows[3].url);
  expect(references[1].reason).toContain("رقیب ثبت‌شده");
  expect(references[1].commercial).toBe(true);
});
it("does not label editorial sites commercial solely because of rank, suffix, snippet or outbound shopping links", async () => {
  const row = {
    ...item("https://magazine.com/roof"),
    rank: 1,
    description: "Our products are featured here",
  };
  const { references } = await collectArticleReferences(
    "example.com",
    { keyword: "roof", selected: [], results: [row] },
    async () =>
      '<nav><a href="https://third-party.net/shop">Ad</a></nav>' + roofPage,
  );
  expect(references[0].commercial).toBe(false);
});
it("respects three manual choices and does not read unrelated commercial homepages outside results", async () => {
  const selected = ["https://a.org/1", "https://b.org/2", "https://c.org/3"];
  const read = vi.fn(async () => roofPage);
  const { references } = await collectArticleReferences(
    "example.com",
    {
      keyword: "roof",
      selected,
      competitors: ["another-vendor.com"],
      results: [{ ...item("https://vendor.com/products/roof"), rank: 1 }],
    },
    read,
  );
  expect(references.map((r) => r.url)).toEqual(selected);
  expect(read).toHaveBeenCalledTimes(3);
});
it("replaces an unreadable English source even after four Farsi articles succeed", async () => {
  const results = [
    "failed.edu",
    "one.ir",
    "two.ir",
    "three.ir",
    "four.ir",
    "good.org",
  ].map((host, i) => ({
    url: "https://" + host + "/guide",
    rank: i + 1,
    title: i === 0 || i === 5 ? "Green roofs" : "بام سبز",
    referringDomains: null,
    translatedTopic: "green roof",
  }));
  const data = { keyword: "روف گاردن چیه", selected: [], deep: true, results };
  const read = async (url: string) =>
    url.includes("failed")
      ? null
      : url.includes("good.org")
        ? page(
            "Green roofs",
            "Green roofs must allow easy access for maintenance and regular inspection of the garden.",
          )
        : page(
            "بام سبز",
            "در طراحی بام سبز لازم است مسیر دسترسی به گیاهان برای آبیاری و نگهداری روزانه در نظر گرفته شود.",
          );
  const result = await collectArticleReferences("chekadbam.com", data, read);
  expect(result.attempted).toBe(6);
  expect(
    result.references.filter((r) => r.language === "en").map((r) => r.url),
  ).toEqual(["https://good.org/guide"]);
  expect(result.references.filter((r) => r.language === "fa")).toHaveLength(4);
  const other = await collectArticleReferences("other.ir", data, read);
  expect(other.references.some((r) => r.language === "fa")).toBe(false);
});
it("ignores a keyword-rich headline and sales pitch with no usable article evidence", async () => {
  const result = await collectArticleReferences(
    "own.ir",
    {
      keyword: "روف گاردن",
      selected: [],
      deep: true,
      results: [
        {
          url: "https://site.test/roof",
          title: "روف گاردن",
          referringDomains: null,
        },
      ],
    },
    async () =>
      page(
        "روف گاردن",
        "برای طراحی روف گاردن و مشاوره رایگان با شماره‌های زیر در ساعات اداری تماس بگیرید.",
      ),
  );
  expect(result.references).toHaveLength(0);
});

it("ranks focused translated evidence above generic introductions and keeps complete sentences", async () => {
  const generic =
    "Green roofs are an increasingly popular design feature for commercial and residential buildings. ";
  const focus =
    "Extensive green roofs require less maintenance than intensive green roofs in comparable settings.";
  const { references } = await collectArticleReferences(
    "own.ir",
    {
      keyword: "بام سبز",
      translatedTopic: "green roofs extensive intensive maintenance",
      selected: ["https://example.org"],
      results: [],
      deep: true,
    },
    async () => page("Green roofs", generic.repeat(6) + focus),
  );
  expect(references[0].excerpt.startsWith(focus)).toBe(true);
});
