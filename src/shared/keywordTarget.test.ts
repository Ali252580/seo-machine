import { it, expect } from "vitest";
import { resolveKeywordTarget } from "./keywordTarget";
const keyword = "نصب رادیاتور",
  url = "https://aramax24.ir/install";
const page = { url, title: keyword + " در غرب تهران" };
it("distinguishes a regional page, a competing page, a sample miss and unknown", () => {
  expect(
    resolveKeywordTarget("aramax24.ir", [page], [], [])(keyword).page,
  ).toBe(url);
  expect(
    resolveKeywordTarget("aramax24.ir", [page], [], [])("تعمیر پکیج").status,
  ).toBe("NO_MATCH_IN_COVERED_INVENTORY");
  expect(resolveKeywordTarget("aramax24.ir", [], [], [])(keyword).status).toBe(
    "UNKNOWN",
  );
  expect(
    resolveKeywordTarget(
      "aramax24.ir",
      [page],
      [{ keys: [keyword, url + "?type=2"], impressions: 5 }],
      [],
    )(keyword).status,
  ).toBe("MULTIPLE_CANDIDATES");
});

it("prioritizes a dedicated service page over a broad category", () => {
  const result = resolveKeywordTarget(
    "aramax24.ir",
    [page, { url: url + "-group", title: "خدمات پکیج و نصب رادیاتور" }],
    [],
    [],
  )(keyword);
  expect(result).toMatchObject({ status: "EXISTING_APPROPRIATE", page: url });
  expect(result.options.length).toBe(2);
});
