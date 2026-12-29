import { it, expect } from "vitest";
import { evaluate, score, percentage, type Snapshot } from "./rules";
import { profile } from "./fixture";
import { observe } from "./observe";
it("AV-04 normalizes weights, missing data and exclusions", () => {
  expect(percentage(60, 20, 20)).toMatchObject({ score: 75, coverage: 80 });
  expect(percentage(69, 0, 31).score).toBeNull();
  expect(percentage(0, 0, 0)).toMatchObject({ coverage: null, score: null });
  expect(
    score([
      { rule: 1, state: "pass" },
      { rule: 1, state: "fail" },
      { rule: 1, state: "na" },
    ]),
  ).toMatchObject({ score: 50, pass: 10, fail: 10 });
});
it("AV-04 reports home block independently and tests ten rules", () => {
  const origin = "https://example.com",
    url = origin + "/";
  const p = {
    ...profile,
    about: url,
    contact: url,
    pages: [{ ...profile.pages[0], url }],
  };
  const proof = observe(
    '<h1>چکاد بام</h1><p>02112345678</p><h2>بام سبز چیست؟</h2><p>فضای سبز</p><script type="application/ld+json">{"@type":"Organization","name":"چکاد بام"}</script>',
    url,
    p,
    "v",
  );
  const s: Snapshot = {
    id: "a",
    at: "now",
    urls: [url],
    sitemaps: [],
    rules: { origin, status: 200, body: "User-agent: Googlebot\nDisallow: /" },
    proofs: { [url]: proof },
    pages: [
      {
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
        hasStructuredData: true,
      },
    ],
  };
  const a = evaluate(s, p, "Googlebot");
  expect(a.rows.map((x) => x.state)).toEqual([
    "fail",
    ...Array.from({ length: 9 }, () => "pass"),
  ]);
  expect(a.critical).toBe(true);
  expect(
    observe("<h2>بام سبز چیست؟</h2><h3>بعدی</h3><p>پاسخ</p>", url, p, "v")
      .answer,
  ).toBe(false);
});
