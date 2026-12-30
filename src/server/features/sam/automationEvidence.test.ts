import { it, expect } from "vitest";
import {
  termMap,
  topicRoute,
  identity,
  relation,
  capability,
} from "./automationEvidence";
const own = "https://aramax24.ir/";
const page = {
  url: "https://test.ir/a",
  title: "خبرگزاری",
  excerpt: "",
  outbound: ["aramax24.ir"],
};
it("AT18 separates owned, possible affiliates and publisher from direct rivals", () => {
  expect(identity({ ...page, url: own }, own, true)).toBe("OWN_BRAND");
  expect(identity({ ...page, title: "aramax24" }, own, true)).toBe(
    "AFFILIATE_UNKNOWN",
  );
  expect(identity(page, own, false)).toBe("SERP_PUBLISHER");
});
it("AT19 protects an overlapping radiator page and defers unknown inventory", () => {
  expect(
    topicRoute(
      "نشت رادیاتور بعد از هواگیری",
      [{ title: "آب دادن رادياتور پس از هواگيری", url: own }],
      false,
    ).action,
  ).toBe("update_existing");
  expect(topicRoute("تعمیر", [], false).action).toBe("needs_research");
});
it("AT20 retains all query pairs, tags brands and defers duplicates", () => {
  const pairs = Array.from({ length: 40 }, (_, i) => ({
    query: i === 0 ? "aramax24" : i % 2 ? "پكيج ۲" : "پکیج 2",
    url: own,
  }));
  const terms = termMap(pairs, own);
  expect(terms).toHaveLength(40);
  expect(terms[0].reason).toBe("brand");
  expect(terms[2].reason).toBe("duplicate");
});
it("AT21 distinguishes observed links from possible outreach without assuming contacts", () => {
  expect(relation(page, own)).toBe("existing_link");
  expect(relation({ ...page, outbound: [] }, own)).toBe("unknown");
});
it("AT22 provides Iranian local on-page review without suggesting a listing", () => {
  expect(capability(2364)).toEqual({ onPage: true, maps: "unavailable" });
});
