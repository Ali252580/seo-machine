import { it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { KeywordPlans } from "./KeywordPlans";
import { KeywordQueue } from "./KeywordQueue";
import { createElement, type ReactNode } from "react";
const state = vi.hoisted(() => ({
  approved: false,
  review: false,
  saved: false,
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) =>
    createElement("a", {}, children),
  useNavigate: () => vi.fn(),
}));
vi.mock("@/serverFunctions/keywordPlans", () => ({}));
vi.mock("@/serverFunctions/contentClusters", () => ({}));
vi.mock("@/serverFunctions/keywordPillar", () => ({}));
vi.mock("@/serverFunctions/webResearch", () => ({}));
vi.mock("./KeywordArchitecture", () => ({ KeywordArchitecture: () => null }));
vi.mock("./contentWorkspaceData", () => ({}));
vi.mock("@/client/components/table/url", () => ({
  ExternalUrlCell: ({ label }: { label: string }) =>
    createElement("a", {}, label),
}));
const title = "تراس سبز";
const page = { title, url: "https://example.org/main" };
const alias = { title, url: "https://example.org/alias" };
vi.mock("@tanstack/react-query", () => ({
  skipToken: Symbol("skip"),
  useQueryClient: () => ({}),
  useMutation: () => ({}),
  useQuery: ({ queryKey: [key] }: { queryKey: string[] }) => {
    if (key === "keywordPlans")
      return {
        data: {
          canManage: true,
          plans: [
            {
              id: "1",
              createdAt: "now",
              goal: "growth",
              pages: [
                { keyword: title, secondary: [], format: "guide" },
                { keyword: "طراحی تراس", secondary: [], format: "article" },
              ],
              execution: state.approved
                ? { domain: "example.org", revision: 1, history: [] }
                : undefined,
            },
          ],
        },
      };
    if (key === "pillarAdvice")
      return {
        data: {
          keyword: title,
          topics: [],
          choices: [
            {
              page,
              aliases: [alias.url],
              fit: 3,
              priority: 3,
              members: [
                {
                  page: {
                    title: "طراحی تراس کوچک",
                    url: "https://example.org/small",
                    bodyKind: "text",
                  },
                  reason: "ارتباط موضوعی با متن اصلی",
                  insight: {
                    review: state.review,
                    total: {
                      clicks: 3,
                      impressions: 500,
                      position: 6,
                      ctr: 0.006,
                    },
                    phrases: [],
                    action: { lowCtr: true },
                  },
                },
              ],
            },
          ],
          status: "connected",
          hasMetrics: true,
          source: "gsc",
          registered: 1,
        },
      };
    return {
      data: {
        canManage: true,
        domain: "example.org",
        pages: [page, alias],
        clusters: state.saved
          ? [
              {
                pillar: { ...page, pillarTopics: [title] },
                pages: [
                  {
                    url: "https://example.org/small",
                    title: "طراحی تراس کوچک",
                  },
                ],
              },
            ]
          : [],
      },
    };
  },
}));
it("shows only the authoritative suggestion in planning and waits for handoff before showing any queue steps", () => {
  const html = renderToStaticMarkup(
    createElement(KeywordPlans, {
      projectId: "p",
      inventory: [page, alias],
      clusters: [],
      domain: "example.org",
      onMap: vi.fn(),
    }),
  );
  expect(html).toContain("نقشهٔ ثبت‌شده در سرچ کنسول");
  expect(html.match(/تأیید و ذخیرهٔ گروه با ۱ پشتیبان/g)).toHaveLength(1);
  expect(html).toContain("هنوز ذخیره نشده");
  expect(html).toContain('type="checkbox"');
  expect(html).toContain("طراحی تراس کوچک");
  expect(html).toContain("ارتباط موضوعی با متن اصلی");
  expect(html).toContain("طراحی تراس");
  expect(html).not.toMatch(
    /چند صفحهٔ احتمالی|بهبود صفحهٔ موجود|شروع پیش‌نویس|راهنمای نگارش/,
  );
  const queue = () =>
    renderToStaticMarkup(createElement(KeywordQueue, { projectId: "p" }));
  expect(queue()).not.toContain(title);
  state.approved = true;
  expect(queue()).toContain("تأیید هدف و بررسی موضوع");
});
it("leaves potential conflicts unchecked and shows the existing support page's own metrics after approval", () => {
  const render = () =>
    renderToStaticMarkup(
      createElement(KeywordPlans, {
        projectId: "p",
        inventory: [page],
        clusters: [],
        domain: "example.org",
        onMap: vi.fn(),
      }),
    );
  try {
    state.review = true;
    const preview = render();
    expect(preview).toContain("احتمال رقابت داخلی");
    expect(preview).toContain("۰ انتخاب شده");
    expect(preview).not.toContain('checked=""');
    state.saved = true;
    const saved = render();
    expect(saved).toContain("پشتیبان موجود");
    expect(saved).toContain("۳ کلیک از ۵۰۰ نمایش");
    expect(saved).not.toContain('type="checkbox"');
  } finally {
    state.review = false;
    state.saved = false;
  }
});
