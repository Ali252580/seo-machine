import { createElement, type ReactNode } from "react";
import type * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ClusterGraph } from "./ClusterGraph";

const state = vi.hoisted(() => ({ offset: undefined as number | undefined }));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useState: (initial: number | string) => [
    typeof initial === "number" ? (state.offset ?? initial) : initial,
    vi.fn(),
  ],
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    search,
  }: {
    children: ReactNode;
    search: { page: string };
  }) => createElement("a", { href: search.page }, children),
}));
const cluster = {
  pillar: { url: "https://example.com", title: "مرجع" },
  pages: Array.from({ length: 20 }, (_, i) => ({
    url: `https://example.com/${i}`,
    title: `article-${i}-end`,
  })),
};
const props = { cluster, projectId: "project", saved: true };
it("bounds the graph to five branches and keeps the last branches reachable", () => {
  state.offset = 0;
  const first = renderToStaticMarkup(createElement(ClusterGraph, props));
  expect(first).toContain("article-0-end");
  expect(first).not.toContain("article-5-end");
  state.offset = 3;
  const last = renderToStaticMarkup(createElement(ClusterGraph, props));
  expect(last).toContain("article-19-end");
  expect(last).not.toContain("article-0-end");
  const smaller = renderToStaticMarkup(
    createElement(ClusterGraph, {
      ...props,
      cluster: { ...cluster, pages: cluster.pages.slice(0, 2) },
    }),
  );
  expect(smaller).toContain("article-0-end");
  expect(smaller).not.toContain("زیرشاخه‌های بعدی");
});

it("opens a matching branch beyond the first group of five and gates writing on save", () => {
  state.offset = undefined;
  const html = renderToStaticMarkup(
    createElement(ClusterGraph, {
      ...props,
      initialUrl: cluster.pages[15].url,
      saved: false,
    }),
  );
  expect(html).toContain("article-15-end");
  expect(html).toContain("صفحهٔ انتخاب‌شده");
  expect(html).not.toContain("article-0-end");
  expect(html).not.toContain("نگارش و بهبود");
});
it("keeps the role of the selected portfolio visible in the map", () => {
  state.offset = undefined;
  const project = {
    url: "https://example.com/22",
    title: "باغ بام",
    pageType: "portfolio" as const,
  };
  const html = renderToStaticMarkup(
    createElement(ClusterGraph, {
      ...props,
      cluster: { pillar: cluster.pillar, pages: [project] },
      initialUrl: project.url,
    }),
  );
  expect(html).toContain("نمونه‌کار");
  expect(html).not.toContain("مقالهٔ انتخاب‌شده");
});

it("links the selected name without printing a second encoded address", () => {
  state.offset = undefined;
  const title = "نمونه کارهای تراس سبز";
  const url =
    "https://chekadbam.com/category/" +
    encodeURIComponent("نمونه-پروژه-تراس-سبز") +
    "/";
  const html = renderToStaticMarkup(
    createElement(ClusterGraph, {
      ...props,
      cluster: { pillar: { title, url }, pages: [] },
    }),
  );
  expect(html).toContain('href="' + url + '"');
  expect(html).toMatch(
    /پیلار انتخاب‌شده<\/p><a[^>]*>[^]*?نمونه کارهای تراس سبز[^]*?<\/a>/,
  );
  expect(html.replace(/<[^>]*>/g, "")).not.toMatch(/https?:|%D9|chekadbam/);
});
