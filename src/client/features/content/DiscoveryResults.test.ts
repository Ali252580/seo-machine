import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import {
  DiscoveryResults,
  PageEvidence,
  sharedQueries,
} from "./DiscoveryResults";
import {
  mergeDiscoveredPages,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";

const google: DiscoveredClusterPage = {
  url: "https://example.com/a",
  title: "الف",
  sources: ["gsc"],
  gsc: {
    terms: ["باغ", "باغ", "باغ بام"],
    start: "2026-10-01",
    end: "2026-10-28",
  },
};
it("retains a dated snapshot and adds sources across runs without duplicating a URL", () => {
  const [page] = mergeDiscoveredPages([
    google,
    { url: google.url, title: "الف", sources: ["sitemap"] },
  ]);
  expect(page.sources).toEqual(["gsc", "sitemap"]);
  expect(page.gsc).toEqual(google.gsc);
  expect(renderToStaticMarkup(createElement(PageEvidence, { page }))).toContain(
    "2026-10-28",
  );
  expect(
    renderToStaticMarkup(
      createElement(PageEvidence, {
        page: { url: google.url, title: "قدیمی" },
      }),
    ),
  ).toContain("منبع این صفحه در دریافت قبلی ثبت نشده");
});
it("groups only queries observed for separate pages and displays both role actions", () => {
  const second = {
    ...google,
    url: "https://example.com/b",
    gsc: { ...google.gsc!, terms: ["باغ"] },
  };
  const pages = [
    google,
    second,
    { url: "https://example.com/c", title: "باغ" },
  ];
  expect(sharedQueries(pages)).toEqual([["باغ", [google, second]]]);
  const html = renderToStaticMarkup(
    createElement(DiscoveryResults, {
      pages,
      actions: {
        pillarUrl: google.url,
        selected: [second.url],
        locked: false,
        onPillar: () => {},
        onMember: () => {},
      },
    }),
  );
  for (const text of [
    "بررسی هم‌پوشانی",
    "پیلار انتخاب‌شده",
    "به کلاستر اضافه شد",
    "افزودن به کلاستر",
  ])
    expect(html).toContain(text);
});
