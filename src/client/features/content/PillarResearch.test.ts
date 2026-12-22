import { createElement as h } from "react";
import { it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PillarResearch } from "./PillarResearch";
import { pillarStudyKey } from "./researchQueries";
const calls = vi.hoisted(() => ({
  answerResearchQuestion: vi.fn(),
  searchArticleEvidence: vi.fn(),
  readArticleReferences: vi.fn(),
}));
vi.mock("@/serverFunctions/webResearch", () => calls);
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    search,
  }: {
    children: string;
    search: { page?: string };
  }) => h("a", { href: search.page }, children),
}));
it("shows source URLs and the existing article handoff only for the active project, without triggering charges", () => {
  const c = new QueryClient();
  const keyword = "روف گاردن";
  const page = { url: "https://own.ir/main", title: "روف گاردن چیست؟" };
  const render = (projectId: string) =>
    renderToStaticMarkup(
      h(
        QueryClientProvider,
        { client: c },
        h(PillarResearch, {
          projectId,
          domain: "own.ir",
          keyword,
          pages: [],
          bound: { pillar: page, pages: [] },
          choices: [],
        }),
      ),
    );
  const references = ["one.ir", "two.ir"].map((host) => ({
    title: "مقاله",
    url: "https://" + host + "/guide",
    excerpt: "متن مرتبط",
  }));
  c.setQueryData(pillarStudyKey("own", keyword), {
    search: { items: references, provider: "openai" },
    reading: { references, attempted: 2, topics: [] },
  });
  const html = render("own");
  expect(html).toContain("تحقیق گسترده در وب با OpenAI");
  expect(html).toContain("جست‌وجوی وب OpenAI ·");
  expect(html).toContain("جمع‌بندی با ارجاع");
  expect(html).toContain('href="https://own.ir/main"');
  expect(html).toContain('href="https://one.ir/guide"');
  expect(render("other")).not.toContain("one.ir");
  for (const call of Object.values(calls)) expect(call).not.toHaveBeenCalled();
  c.clear();
});
