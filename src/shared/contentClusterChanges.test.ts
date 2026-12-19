import { expect, it } from "vitest";
import { mapProblem, previewGroup } from "./contentClusterChanges";

const domain = "example.com";
const pillar = {
  url: "https://example.com/تراس-سبز/",
  title: "تراس سبز",
  pillarTopics: ["تراس سبز"],
};
const page = {
  url: "https://example.com/terrace-design/",
  title: "طراحی تراس",
};
const group = { pillar, pages: [page] };
const alias = "https://example.com/terrace/";
const payload = JSON.stringify({ group, aliases: [alias] });
it("previews a group without applying it to the wrong project or overwriting another group", () => {
  expect(previewGroup(payload, domain, [])).toEqual({ group });
  expect(previewGroup(payload, "elsewhere.example", []).error).toContain(
    "دامنه",
  );
  for (const url of [
    alias,
    encodeURI(pillar.url),
    pillar.url.replace("example.com", "www.example.com"),
  ]) {
    expect(
      previewGroup(payload, domain, [
        { pillar: { url, title: "تراس" }, pages: [] },
      ]).error,
    ).toContain("از قبل");
  }
  expect(
    previewGroup(payload, domain, [
      { ...group, pillar: { ...pillar, url: "https://example.com/another" } },
    ]).error,
  ).toContain("از قبل");
});
it("rejects malformed, duplicate, gallery and unrelated page imports", () => {
  expect(previewGroup("bad", domain, []).error).toBeTruthy();
  for (const member of [
    { ...page, bodyKind: "visual" },
    { ...page, url: alias },
    { ...page, url: encodeURI(pillar.url) },
    { ...page, url: "https://outside.test" },
  ]) {
    expect(
      previewGroup(
        JSON.stringify({
          group: { pillar, pages: [member] },
          aliases: [alias],
        }),
        domain,
        [],
      ).error,
    ).toBeTruthy();
  }
});
it("identifies the offending page in Persian and allows preserving unrelated old entries", () => {
  const old = {
    pillar,
    pages: [page, { ...page, url: page.url + "?utm_source=x" }],
  };
  expect(mapProblem([old], domain)).toContain(page.title);
  expect(mapProblem([old], domain, [old])).toBeNull();
  expect(mapProblem([old, group], domain, [old])).toContain("قبلاً");
  expect(
    mapProblem(
      [{ pillar, pages: [{ ...page, url: "https://elsewhere.test" }] }],
      domain,
    ),
  ).toContain("دامنه");
});
