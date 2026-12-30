import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/serverFunctions/decisions", () => ({ actOnDecision: vi.fn() }));
const mocks = vi.hoisted(() => ({
  query:
    vi.fn<
      (options: {
        queryKey: unknown[];
        queryFn: () => Promise<unknown>;
        refetchInterval: (query: {
          state: { data?: { status: string } };
        }) => number | false;
      }) => unknown
    >(),
  read: vi.fn(),
  refresh: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: mocks.query,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: mocks.mutation,
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: string }) =>
    createElement("a", null, children),
}));
vi.mock("@/serverFunctions/dashboard", () => ({
  getDashboardRecommendations: mocks.read,
  refreshDashboardRecommendations: mocks.refresh,
}));
import { PeriodicRecommendationsCard } from "./PeriodicRecommendationsCard";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mutation.mockReturnValue({
    isPending: false,
    isError: false,
    mutate: mocks.refresh,
  });
  mocks.query.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
  });
});

it("polls only a running analysis and reads the selected project's result", async () => {
  renderToStaticMarkup(
    createElement(PeriodicRecommendationsCard, { projectId: "project-b" }),
  );
  const options = mocks.query.mock.calls[0][0];
  expect(options.queryKey).toEqual(["dashboardRecommendations", "project-b"]);
  await options.queryFn();
  expect(mocks.read).toHaveBeenCalledWith({ data: { projectId: "project-b" } });
  expect(mocks.refresh).not.toHaveBeenCalled();
  expect(
    options.refetchInterval({ state: { data: { status: "running" } } }),
  ).toBe(5000);
  for (const status of ["ready", "error", "no_data"]) {
    expect(options.refetchInterval({ state: { data: { status } } })).toBe(
      false,
    );
  }
  expect(options.refetchInterval({ state: {} })).toBe(false);
});

it("offers a separate retry for failed reads", () => {
  mocks.query.mockReturnValue({
    isError: true,
    isPending: false,
    isFetching: false,
    refetch: vi.fn(),
  });
  const html = renderToStaticMarkup(
    createElement(PeriodicRecommendationsCard, { projectId: "project-b" }),
  );
  expect(html).toContain("دریافت دوبارهٔ نتیجه");
  expect(html).toContain('role="alert"');
});

it("distinguishes a first run, a completed empty run and a deferred request", () => {
  const data = {
    status: "no_data",
    updatedAt: null,
    sources: { gsc: "empty", ga4: "not_connected", rank: "not_configured" },
    items: [],
  };
  mocks.query.mockReturnValue({ data });
  const card = createElement(PeriodicRecommendationsCard, {
    projectId: "project-b",
  });
  expect(renderToStaticMarkup(card)).toContain("هنوز نتیجه‌ای ثبت نشده است");
  mocks.query.mockReturnValue({
    data: { ...data, updatedAt: "2026-01-01T10:00:00Z" },
  });
  mocks.mutation.mockReturnValue({ data: { started: false } });
  const markup = renderToStaticMarkup(card);
  expect(markup).toContain("این بررسی پیشنهادی پیدا نکرد");
  expect(markup).toContain("بررسی تازه شروع نشد");
});

const item = (priority: "high" | "low") => ({
  id: priority,
  title: `Example ${priority}`,
  skill: "seo-audit",
  action: "Example action",
  evidence: "Example evidence",
  page: null,
  plan: {
    decision: "improve",
    rationale: "Example rationale",
    steps: [],
    outline: [],
    planning: {
      priority,
      effort: "small",
      dependencies: [],
      reviewAfterDays: 14,
    },
  },
});

it("puts explicitly high-priority actions first", () => {
  const items = [item("low"), item("high")];
  mocks.query.mockReturnValue({
    data: { status: "ready", sources: {}, items },
  });
  const markup = renderToStaticMarkup(
    createElement(PeriodicRecommendationsCard, { projectId: "project-b" }),
  );
  expect(markup.indexOf("Example high")).toBeLessThan(
    markup.indexOf("Example low"),
  );
  expect(items[0].id).toBe("low");
});
