import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { Results } from "./Results";
import { distribution } from "./Overview";
import { LiveRank } from "./LiveRank";
import { ObservationForm } from "./Forms";
import { getProjectNavGroups } from "@/client/navigation/items";
import { record, type Run } from "@/shared/liveRank";
vi.mock("@/serverFunctions/liveRank", () => ({
  liveHistory: vi.fn(),
  changeLiveRun: vi.fn(),
}));
const run: Run = {
  id: "test",
  created: new Date().toISOString(),
  target: {
    query: "روف‌گاردن & بام",
    device: "mobile",
    country: "IR",
    city: "تهران",
    locale: "fa-IR",
    depth: 100,
    mode: "subdomains",
    target: "example.ir",
  },
};
it("keeps both project links adjacent", () => {
  const links = getProjectNavGroups("demo")
    .flatMap((g) => g.items)
    .map((i) => i.to);
  expect(links[links.indexOf("/p/$projectId/rank-tracking") + 1]).toBe(
    "/p/$projectId/live-rank",
  );
});
it("opens only a user-initiated Google link with the exact query", () => {
  const html = render(
    h(ObservationForm, {
      run,
      busy: false,
      close: vi.fn(),
      save: vi.fn(),
      cancel: vi.fn(),
    }),
  );
  expect(html).toContain(
    new URLSearchParams({ q: run.target.query }).toString(),
  );
  expect(html).toContain("فهرست لینک‌ها");
  expect(html).toContain("منتظر مشاهده");
});
it("renders a resumable check and partial history separately", () => {
  const client = new QueryClient();
  const partial = record(run, {
    observedAt: run.created,
    country: "IR",
    city: "تهران",
    device: "mobile",
    count: 30,
    confirmed: true,
    evidence: { kind: "missing" },
  });
  client.setQueryData(["personal-live-rank", "demo"], {
    domain: "example.ir",
    language: "fa",
    country: "IR",
    editable: true,
    runs: [partial, { ...run, id: "pending" }],
  });
  const html = render(
    h(QueryClientProvider, { client }, h(LiveRank, { projectId: "demo" })),
  );
  const table = render(h(Results, { runs: [partial], period: "1d" }));
  expect(table).toContain("در ۳۰ نتیجه یافت نشد");
  expect(distribution([partial], 30)[0].notRanking).toBe(1);
  expect(table).toContain("بررسی ناقص");
  expect(html).toContain("منتظر مشاهده");
  expect(html).toContain("دامنه‌های تحت ردیابی");
  expect(html).toContain("دریافت خودکار غیرفعال");
  expect(table).not.toContain("در ۱۰۰ نتیجه یافت نشد");
});
