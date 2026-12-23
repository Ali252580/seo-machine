import { it, expect } from "vitest";
import { rankPillars, assignPillar } from "./keywordPillar";
import {
  contentClustersSchema,
  type DiscoveredClusterPage,
} from "./contentClusters";
import { executionReview, transitionExecution } from "./keywordExecution";
import type { KeywordPlan } from "./keywordPlan";
const domain = "example.org",
  term = "تراس سبز";
const page = {
  url: "https://example.org/hub",
  title: "تراس سبز » طراحی روف گاردن",
};
const other = { url: "https://example.org/2", title: "تراس سبز چیست" };
const alias = {
  ...page,
  url: "https://example.org/old",
  canonicalUrl: page.url,
};
const metric = (url: string, clicks: number, position = 3) => ({
  url,
  clicks,
  impressions: 100,
  position,
});
it("groups canonical aliases and excludes brand suffix, other projects and checkout", () => {
  const inventory = [
    alias,
    page,
    { ...page, url: "https://else.net/hub" },
    { ...page, url: "https://example.org/checkout" },
  ];
  const found = rankPillars(term, domain, inventory, [
    metric(alias.url, 2, 1),
    metric(page.url, 6),
    metric(inventory[2].url, 45),
  ]);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({
    page,
    aliases: [alias.url],
    metric: { clicks: 8, position: 2, impressions: 200 },
    most: true,
  });
  expect(rankPillars("روف گاردن", domain, inventory, [])).toEqual([]);
});
it("keeps subtopics below a verified primary heading even with more traffic", () => {
  const info = {
    bodyKind: "text" as const,
    bodyTerms: ["تراس", "سبز"],
  };
  const general = {
    ...other,
    ...info,
    title: "تراس سبز چیست؟",
    bodyWords: 450,
  };
  const local = {
    ...page,
    ...info,
    title: "زیباترین تراس‌های سبز تهران » تراس سبز",
    bodyWords: 950,
  };
  const empty = {
    ...general,
    url: "https://example.org/empty",
    bodyTerms: ["باران"],
  };
  const rank = (metrics: ReturnType<typeof metric>[]) =>
    rankPillars(term, domain, [local, empty, general], metrics, {
      verified: true,
      priority: () => 3,
    }).map((item) => item.page.url);
  expect(rank([])).toEqual([general.url, local.url]);
  expect(rank([metric(local.url, 12)])).toEqual([general.url, local.url]);
});
it("shows a portfolio click leader separately and prefers an on-topic article", () => {
  const portfolio: DiscoveredClusterPage = { ...other, pageType: "portfolio" };
  const result = rankPillars(
    term,
    domain,
    [portfolio, page],
    [metric(other.url, 30), metric(page.url, 8)],
  );
  expect(result.map((r) => r.page.url)).toEqual([page.url, portfolio.url]);
  expect(result[1]).toMatchObject({ most: true, narrow: true });
  expect(
    rankPillars(
      term,
      domain,
      [page, other],
      [metric(other.url, 30), metric(page.url, 8)],
    )[0].page.url,
  ).toBe(other.url);
  expect(rankPillars(term, domain, [page, other], [])[0].metric).toBeNull();
});
it("saves a standalone pillar, preserves existing support pages and rejects collisions", () => {
  expect(
    contentClustersSchema.parse(assignPillar([], term, page, []))[0].pages,
  ).toEqual([]);
  const group = { pillar: alias, pages: [other] };
  const updated = assignPillar([group], term, page, [alias.url])!;
  expect(updated).toHaveLength(1);
  expect(updated[0].pages).toEqual([other]);
  expect(updated[0].pillar.url).toBe(page.url);
  expect(assignPillar(updated, term, other, [])).toBeNull();
  expect(assignPillar([group], term, other, [alias.url])).toBeNull();
});
it("routes a confirmed page to the existing-content queue instead of creating a duplicate", () => {
  const plan: KeywordPlan = {
    id: "test",
    locationCode: 2364,
    languageCode: "fa",
    goal: "coverage",
    createdAt: "now",
    pages: [{ keyword: term, secondary: [], format: "guide" }],
    execution: { domain, startedAt: "now", revision: 1, history: [] },
  };
  const approved = contentClustersSchema.parse(
    assignPillar(
      [],
      term,
      { url: "https://example.org/opaque", title: "راهنمای جامع" },
      [],
    ),
  )[0].pillar;
  const inventory = [page, other, approved];
  expect(executionReview(plan, [plan], inventory, domain).choices).toEqual([
    approved,
  ]);
  const context = { plan, plans: [plan], inventory, domain, now: "now" };
  expect(transitionExecution(context, { type: "prepare" })).toBeNull();
  expect(
    transitionExecution(context, { type: "prepare", target: approved.url })
      ?.active?.target,
  ).toBe(approved.url);
});

it("separates a broad guide from related pages and verifies its body", () => {
  const topic = "روف گاردن";
  const make = (path: string, title: string) => ({
    title,
    url: "https://example.org/" + path,
    bodyKind: "text" as const,
    bodyTerms: topic.split(" "),
  });
  const guide = make("guide", "روف گاردن چیست؟ » نام سایت");
  const local = make("cities", "روف گاردن، ایده آل برای کلان شهرها");
  const cost = make("cost", "هزینه اجرای روف گاردن");
  const weak = { ...make("false", "روف گاردن"), bodyTerms: ["خرید"] };
  const list = rankPillars(
    topic,
    domain,
    [weak, local, cost, guide],
    [metric(local.url, 31), metric(cost.url, 50), metric(weak.url, 60)],
    { verified: true, limit: 8 },
  );
  expect(list.filter((p) => p.primary).map((p) => p.page.url)).toEqual([
    guide.url,
  ]);
  expect(list[0].page.url).toBe(guide.url);
  expect(
    rankPillars(
      "هزینه اجرای روف گاردن",
      domain,
      [{ ...cost, bodyTerms: ["قیمت", "اجرای", "روف", "گاردن"] }],
      [],
      { verified: true },
    )[0]?.primary,
  ).toBe(true);
});
