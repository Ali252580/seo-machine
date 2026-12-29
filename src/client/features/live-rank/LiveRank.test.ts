import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { Results } from "./Results";
import { distribution } from "./Overview";
import { LiveRank } from "./LiveRank";
import { NewCheck } from "./Forms";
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
  expect(
    getProjectNavGroups("demo")
      .flatMap((g) => g.items)
      .map((i) => i.to),
  ).not.toContain("/p/$projectId/live-rank");
  const links = getProjectNavGroups("demo", true)
    .flatMap((g) => g.items)
    .map((i) => i.to);
  expect(links[links.indexOf("/p/$projectId/rank-tracking") + 1]).toBe(
    "/p/$projectId/live-rank",
  );
});
it("starts a server job without asking for rank entry", () => {
  const html = render(
    h(NewCheck, {
      domain: "example.ir",
      language: "fa",
      country: "IR",
      busy: false,
      start: vi.fn(),
    }),
  );
  expect(html).toContain("شروع بررسی");
  expect(html).not.toContain('name="rank"');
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
    worker: { online: false, paired: false, lastSeen: null },
    runs: [partial, { ...run, id: "pending" }],
  });
  const html = render(
    h(QueryClientProvider, { client }, h(LiveRank, { projectId: "demo" })),
  );
  const table = render(h(Results, { runs: [partial], period: "1d" }));
  expect(table).toContain("در ۳۰ نتیجه یافت نشد");
  expect(distribution([partial], 30)[0].notRanking).toBe(1);
  expect(table).toContain("بررسی ناقص");
  expect(html).toContain("در صف یا در حال اجرا");
  expect(html).toContain("دامنه‌های تحت ردیابی");
  expect(html).toContain("متصل نشده");
  expect(table).not.toContain("در ۱۰۰ نتیجه یافت نشد");
});
