import { expect, it, vi } from "vitest";
import { collectArticleReferences } from "./articleReferences";
const page = (title: string, body: string) =>
  `<title>${title}</title><aside><p>hidden navigation ${"roof ".repeat(20)}</p></aside><main><p>${body}</p></main>`;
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
