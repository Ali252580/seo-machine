import { isEditorialPage } from "./contentClusters";
import { describe, expect, it } from "vitest";
import {
  transitionExecution,
  executionReview,
  executionAction,
  type ExecutionAction,
} from "./keywordExecution";
import {
  keywordPlanSchema,
  matchPlanPages,
  type KeywordPlan,
} from "./keywordPlan";
import { declaredCanonical } from "@/server/features/content/inspectPageType";
const domain = "site.test";
const now = "2026-01-02T00:00:00.000Z";
const home = {
  url: "https://site.test/roof/",
  title: "روف گاردن چیست؟ » نام برند",
};
const pricing = {
  url: "https://site.test/cost/",
  title: "هزینه اجرای روف گاردن – قیمت روف گاردن » برند",
};
const inventory = [
  home,
  pricing,
  { title: "قیمت روف گاردن", url: "https://other.test/cost" },
];
const first: KeywordPlan = {
  id: "p",
  createdAt: now,
  goal: "growth",
  languageCode: "fa",
  locationCode: 2364,
  pages: [
    { keyword: "روف گاردن", secondary: ["روف گاردن چیست"], format: "guide" },
    { keyword: "قیمت روف گاردن", secondary: [], format: "comparison" },
    { keyword: "هزینه اجرای روف گاردن", secondary: [], format: "comparison" },
    { keyword: "تصاویر روف گاردن", secondary: [], format: "gallery" },
  ],
};
const run = (plan: KeywordPlan, action: ExecutionAction) =>
  transitionExecution({ plan, domain, inventory, plans: [plan], now }, action);
function step(plan: KeywordPlan, action: ExecutionAction) {
  const execution = run(plan, action);
  expect(execution).toBeTruthy();
  return keywordPlanSchema.parse({ ...plan, execution });
}
const approval = {
  type: "approve" as const,
  keyword: "روف گاردن",
  title: "راهنمای روف گاردن",
  target: home.url,
  content:
    "<h2>شروع طراحی</h2><p>" +
    "فضای سبز ".repeat(100) +
    "</p><h2>روش اجرا</h2><p>پایان</p>",
};
describe("approval gates", () => {
  it("excludes numbered commerce endpoints without filtering related articles", () => {
    for (const path of [
      "checkout-2",
      "cart-2",
      "my-account-2",
      "checkout",
      "login-3",
    ])
      expect(isEditorialPage("https://site.test/" + path + "/")).toBe(false);
    expect(isEditorialPage("https://site.test/checkout-2-guide/")).toBe(true);
  });
  it("requires a real target, persists each approval, and will not queue an accepted URL twice", () => {
    expect(run(first, { type: "prepare", target: home.url })).toBeNull();
    const a = step(first, { type: "start" });
    expect(run(a, { type: "start" })).toBeNull();
    expect(run(a, { type: "prepare" })).toBeNull();
    expect(
      run(a, { type: "prepare", target: "https://other.test/roof" }),
    ).toBeNull();
    const b = step(a, { type: "prepare", target: home.url });
    expect(b.execution?.active?.brief).not.toContain(pricing.url);
    expect(run(b, { type: "skip" })).toBeNull();
    expect(run(b, { type: "prepare", target: home.url })).toBeNull();
    const c = step(b, approval);
    expect(c.execution?.active).toBeUndefined();
    expect(c.execution?.history).toHaveLength(1);
    expect(JSON.stringify(c)).not.toContain("<h2>");
    expect(run(c, approval)).toBeNull();
    const d = step(c, { type: "prepare", target: pricing.url });
    expect(d.execution?.active?.brief).toContain(home.url);
    const e = step(d, {
      ...approval,
      keyword: first.pages[1].keyword,
      target: pricing.url,
    });
    expect(executionReview(e, [e], inventory, domain).choices).toHaveLength(0);
    expect(run(e, { type: "prepare", target: pricing.url })).toBeNull();
    expect(run(e, { type: "prepare" })).toBeNull();
    const f = step(e, { type: "skip" });
    const g = step(f, { type: "prepare" });
    expect(g.execution?.active?.mode).toBe("page");
    const h = step(g, { type: "back" });
    expect(h.execution?.active).toBeUndefined();
    const done = step(h, { type: "skip" });
    expect(done.execution?.revision).toBe(9);
    expect(run(done, { type: "skip" })).toBeNull();
  });
  it("fails closed for the wrong domain, target, keyword and unsupported or unfinished drafts", () => {
    const a = step(step(first, { type: "start" }), {
      type: "prepare",
      target: home.url,
    });
    expect(
      transitionExecution(
        { plan: a, domain: "other.test", inventory, plans: [a], now },
        approval,
      ),
    ).toBeNull();
    for (const patch of [
      { target: pricing.url },
      { keyword: "تراس سبز" },
      { content: "<p>کوتاه</p>" },
      { content: approval.content + "<script/>" },
    ])
      expect(run(a, { ...approval, ...patch })).toBeNull();
    expect(executionAction.safeParse({ type: "publish" }).success).toBe(false);
  });
  it("resolves verified canonical aliases and preserves meaningful gallery and cost intent", () => {
    const canonical = "https://site.test/terrace/";
    const alias = {
      url: "https://site.test/balcony",
      title: "تراس سبز",
      canonicalUrl: canonical,
    };
    const gallery = {
      title: "گالری",
      url: "https://site.test/category/نمونه-پروژه-روف-گاردن/",
    };
    const pages = matchPlanPages(
      [
        { ...first.pages[0], keyword: "تراس سبز", secondary: [] },
        first.pages[3],
        first.pages[1],
      ],
      [alias, { url: canonical, title: "تراس سبز" }, gallery, pricing],
      domain,
    );
    expect(pages.map((h) => h.map((p) => p.url))).toEqual([
      [canonical],
      [gallery.url],
      [pricing.url],
    ]);
    expect(
      declaredCanonical('<link rel="canonical" href="/terrace/">', alias.url),
    ).toBe(canonical);
    expect(
      declaredCanonical(
        '<link rel="canonical" href="https://other.test/">',
        alias.url,
      ),
    ).toBeUndefined();
    expect(
      matchPlanPages(
        [{ ...first.pages[0], keyword: "تراس سبز" }],
        [alias],
        domain,
      )[0][0].url,
    ).toBe(alias.url);
  });
});
