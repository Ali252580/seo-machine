import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ContentEditorHeader } from "./ContentEditorHeader";
vi.mock("@/client/features/projects/useProjectMarket", () => ({
  useProjectMarket: () => ({ name: "Sample", domain: "example.com" }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
  }: {
    to: string;
    search?: { mode: string };
    children: ReactNode;
  }) =>
    createElement(
      "a",
      { href: to + (search ? "?mode=" + search.mode : "") },
      children,
    ),
}));
it("shows the project site and article tools on the overview", () => {
  const html = renderToStaticMarkup(
    createElement(ContentEditorHeader, { projectId: "p" }),
  );
  expect(html).toContain("مقالات و صفحات خدمات");
  expect(html).toContain("example.com");
  expect(html).toContain("/clusters");
  expect(html).toContain("/sam");
  expect(html).not.toContain("بازگشت");
});
it.each(["article", "page"] as const)(
  "returns to the selected %s mode from the editor",
  (mode) => {
    const html = renderToStaticMarkup(
      createElement(ContentEditorHeader, { projectId: "p", mode }),
    );
    expect(html).toContain("content?mode=" + mode);
    expect(html).toContain(mode === "article" ? "نگارش مقاله" : "نگارش صفحه");
  },
);
it("keeps an existing page available separately from the editor", () => {
  const html = renderToStaticMarkup(
    createElement(ContentEditorHeader, {
      projectId: "p",
      targetPage: "https://example.com/roof/",
      mode: "page",
    }),
  );
  expect(html).toContain("بهبود صفحه");
  expect(html).toContain('href="https://example.com/roof/"');
  expect(html).toContain('rel="noreferrer"');
});
