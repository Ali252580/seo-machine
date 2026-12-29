import { changedLines } from "@/shared/visibility/compare";
import { expect, it } from "vitest";
import { profile } from "./fixture";
import { artifacts } from "./artifacts";
import { evaluate, type Snapshot } from "./rules";
import { observe } from "./observe";
import { publicUrl } from "./urls";
it("AV-06 restricts drafts to public verified URLs and visible answers", () => {
  expect(changedLines("a\r\nb", "a\nc")).toBe("- 2 b\n+ 2 c");
  const origin = "https://example.com",
    home = origin + "/";
  const p = {
    ...profile,
    pages: [{ ...profile.pages[0], url: home, answer: "پوشش گیاهی" }],
  };
  const visible = observe(
    "<h1>چکاد بام</h1><h2>بام سبز چیست؟</h2><p>پوشش گیاهی</p>",
    home,
    p,
    "v",
  );
  const urls = [home, origin + "/private", origin + "/a?token=abcd"];
  const s: Snapshot = {
    id: "a",
    at: "now",
    urls,
    sitemaps: [],
    rules: { origin, status: 404, body: null },
    proofs: { [home]: visible },
    pages: urls.map((url) => ({
      url,
      statusCode: 200,
      fetchClass: "ok",
      wordCount: 9,
      robotsMeta: null,
      xRobotsTag: null,
      canonicalUrl: null,
      headerCanonicalUrl: null,
      inSitemap: true,
      crawlDepth: 0,
      title: "بام سبز",
      h1Count: 1,
      hasStructuredData: false,
    })),
  };
  const r = {
    snapshot: "a",
    profile: "v",
    hash: "x",
    at: "now",
    version: "v1" as const,
    externalRequests: 0 as const,
    access: {},
    snippet: 0,
    sitemaps: [],
    confirmed: visible.confirmedAnswer ? [home] : [],
    conflicts: [],
    urls,
    runs: [evaluate(s, p, "Googlebot")],
  };
  const files = artifacts(
    {
      ...p,
      about: urls[1],
      pages: [...p.pages, { ...p.pages[0], url: urls[2] }],
    },
    "today",
    r,
    "example.com",
  );
  expect(files.find((f) => f.name === "brand.txt")?.body).toContain(home);
  for (const name of ["organization.json", "faq-1.json"])
    expect(JSON.parse(files.find((f) => f.name === name)!.body)).toHaveProperty(
      "@type",
    );
  expect(files.find((f) => f.name === "llms.txt")?.body).not.toMatch(
    /private|token/,
  );
  expect(
    artifacts(
      p,
      "today",
      { ...r, conflicts: [home], confirmed: [] },
      "example.com",
    ).some((x) => x.name.endsWith(".json")),
  ).toBe(false);
  for (const url of [
    "https://127.0.0.1",
    "https://example.com/%70rivate",
    "http://metadata.google.internal",
    "https://example.com:9080",
  ])
    expect(publicUrl(url)).toBeNull();
});
