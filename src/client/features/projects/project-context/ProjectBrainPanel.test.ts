import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { BrainMatches, ProjectBrainPanel } from "./ProjectBrainPanel";

vi.mock("@/serverFunctions/projectBrain", () => ({
  getBrain: vi.fn(),
  saveBrain: vi.fn(),
}));

it("keeps memory actions available without a manual synonym editor", () => {
  const client = new QueryClient();
  const projectId = "demo";
  const render = () =>
    renderToStaticMarkup(
      h(QueryClientProvider, { client }, h(ProjectBrainPanel, { projectId })),
    );
  const key = ["semanticBrain", projectId, ""];
  const base = {
    canEdit: true,
    domain: "example.ir",
    rules: "alpha = beta",
    total: 0,
    indexed: 0,
  };
  client.setQueryData(key, base);
  expect(render()).toContain("ساخت حافظه");
  expect(render()).not.toContain("<textarea");
  client.setQueryData(key, {
    ...base,
    total: 1,
    indexed: 1,
    pages: [],
    pageCount: 1,
    keywords: 0,
    examples: [],
    updated: "2026-01-01",
    costUsd: 0,
    runs: 0,
    credits: 0,
    tokens: 0,
    model: "test",
  });
  const html = render();
  expect(html).toContain("به‌روزرسانی حافظه");
  expect(html).toContain("۱ صفحه");
  expect(html).not.toContain("alpha = beta");
  expect(html).not.toContain("<textarea");
  client.clear();
});

it("shows related keywords without listing saved synonyms", () => {
  const client = new QueryClient();
  const projectId = "demo";
  client.setQueryData(["semanticBrain", projectId, "alpha"], {
    updated: "2026-01-01",
    aliases: ["alpha", "beta"],
    pages: [],
    terms: ["gamma"],
  });
  const html = renderToStaticMarkup(
    h(
      QueryClientProvider,
      { client },
      h(BrainMatches, { projectId, keyword: "alpha" }),
    ),
  );
  expect(html).toContain("gamma");
  expect(html).not.toContain("beta");
  client.clear();
});
