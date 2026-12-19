import { expect, it } from "vitest";
import {
  automaticTopics,
  inspectionList,
  suggestedMembers,
} from "./automaticClusters";
import type { DiscoveredClusterPage } from "@/shared/contentClusters";

const domain = "example.test";
const keyword = "لوله کشی";
const page = (title: string, path: string): DiscoveredClusterPage => ({
  title,
  url: "https://example.test/" + path,
  bodyKind: "text",
  bodyTerms: ["لوله", "کشی", "نصب", "ساختمان"],
});
const pillar = page(keyword, "plumbing");
const member = page("نصب لوله کشی ساختمان", "install");
const review = (pages: DiscoveredClusterPage[]) =>
  suggestedMembers(domain, keyword, { pillar, aliases: [] }, pages, []);
it("keeps suggestions scoped to verified content, language and host", () => {
  const unrelated = page("طراحی فضای سبز", "garden");
  const result = review([
    pillar,
    member,
    unrelated,
    { ...member, url: "https://other.test/service" },
    { ...member, url: member.url + "/" },
    {
      ...member,
      url: "https://example.test/en/another",
      title: "لوله کشی ساختمان",
    },
    { ...member, bodyKind: "thin" },
    {
      ...member,
      pageType: "category",
      url: "https://example.test/category/x",
      title: "همه خدمات لوله کشی",
    },
  ]);
  expect(result.map((r) => r.page.url)).toEqual([member.url]);
  expect(
    suggestedMembers(
      domain,
      keyword,
      { pillar, aliases: [] },
      [member],
      [{ pillar, pages: [member] }],
    ),
  ).toHaveLength(0);
});
it("suggests the project's repeated phrase without a file and respects the inspection limit", () => {
  const pages = Array.from({ length: 40 }, (_, i) =>
    page(keyword + " شهر " + i, "plumbing-" + i),
  );
  expect(automaticTopics(domain, [pillar, ...pages], [], [], [])).toContain(
    keyword,
  );
  expect(inspectionList(domain, keyword, pages, [pillar])).toHaveLength(18);
  expect(
    automaticTopics(
      domain,
      [{ ...pillar, url: "https://other.test/x" }],
      [],
      [],
      [],
    ),
  ).toEqual([]);
});
it("does not substitute title text for missing body evidence", () => {
  expect(
    review([
      { ...member, bodyTerms: ["متن", "نامرتبط"] },
      { ...member, bodyKind: "visual" },
    ]),
  ).toEqual([]);
});
