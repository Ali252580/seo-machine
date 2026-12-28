import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { ReadDiagnostics } from "./ReadDiagnostics";
import { Markdown } from "@/client/components/Markdown";
const url =
  "https://aramax24.ir/services/" +
  encodeURIComponent("خدمات-لوله-کشی-غرب-تهران") +
  "/";
it("keeps complete destinations but displays short Persian labels for both hops", () => {
  const finalUrl = url + "?ref=test";
  const html = renderToStaticMarkup(
    createElement(ReadDiagnostics, {
      current: {
        name: "seo-project-setup",
        tools: [],
        status: "partial",
        report: "test",
        updatedAt: new Date().toISOString(),
        diagnostics: [
          { url, finalUrl, ms: 450, status: 200, reason: "خوانده شد" },
        ],
      },
    }),
  );
  expect(html).toContain('href="' + url + '"');
  expect(html).toContain('href="' + finalUrl + '"');
  expect(html).toContain("خدمات لوله کشی غرب تهران");
  expect(html.replace(/<[^>]*>/g, "")).not.toContain("%D8");
});
it("shortens bare and inline code links in reports", () => {
  const tick = String.fromCharCode(96);
  for (const children of [url, tick + url + tick]) {
    const html = renderToStaticMarkup(createElement(Markdown, null, children));
    expect(html).toContain('href="' + url + '"');
    expect(html).toContain("خدمات لوله کشی غرب تهران");
  }
});
