import { QueryClient } from "@tanstack/react-query";
import { vi, it, expect } from "vitest";
import { buildBlueprint } from "./buildBlueprint";
import {
  parseDecision,
  blueprintInput,
  mergeBlueprint,
} from "@/shared/clusterBlueprint";
const hub = { url: "https://site.ir/roof", title: "روف گاردن" };
const support = {
  url: "https://site.ir/garden-cost",
  title: "هزینه اجرای روف گاردن",
};
const conflict = { url: "https://site.ir/price", title: "قیمت روف گاردن" };
const { search, decide } = vi.hoisted(() => ({
  search: vi.fn(),
  decide: vi.fn(),
}));
vi.mock("@/serverFunctions/keywordPlans", () => ({
  getKeywordPlans: async () => ({
    plans: [{ pages: [{ keyword: "نورپردازی روف گاردن", secondary: [] }] }],
  }),
}));
vi.mock("@/serverFunctions/clusterBlueprint", () => ({
  prepareBlueprint: async () => ({
    domain: "site.ir",
    keyword: hub.title,
    keywords: ["گیاهان روف گاردن"],
    knownPages: [
      support,
      { url: "https://site.ir/photos", title: "نمونه کارهای روف گاردن" },
    ],
    inspected: [],
    search: { conflicts: [{ pages: [conflict] }] },
    status: "connected",
    choices: [
      {
        page: hub,
        primary: true,
        priority: 3,
        aliases: [],
        members: [support, conflict].map((page) => ({ page, reason: "مرتبط" })),
      },
    ],
  }),
  decideBlueprint: decide,
}));
vi.mock("./researchQueries", () => ({
  pillarStudyKey: () => ["study"],
  searchSources: search,
  studySources: async (
    _c: unknown,
    _p: string,
    _k: string,
    items: unknown[],
  ) => ({ references: items, topics: [] }),
}));
const run = () =>
  buildBlueprint(
    new QueryClient(),
    "id",
    "",
    { groups: [], inventory: [] },
    () => {},
  );
it("synthesizes both studies and project data without assigning competing URLs", async () => {
  search.mockImplementation(async (_c, _p, _k, rival) => ({
    items: [
      {
        url: rival ? "https://rival.ir/garden" : "https://other.ir/roof",
        title: hub.title,
        excerpt: rival ? "مواد مناسب برای زهکشی بام" : "سیستم زهکشی روف گاردن",
      },
    ],
  }));
  decide.mockResolvedValue({
    pillar: 0,
    members: [1, 2, 39],
    gaps: [
      "معنی/چیست روف گاردن",
      "تصاویر و نمونه روف گاردن",
      "قیمت روف گاردن در تهران",
      "زهکشی روف گاردن",
      support.title,
      "https://other.ir",
    ],
    reason: "تحلیل",
  });
  const r = await run();
  const input = blueprintInput.parse(decide.mock.calls[0][0].data);
  expect(input.references).toHaveLength(2);
  expect(input.saved).toHaveLength(1);
  expect(input.planned).toHaveLength(1);
  expect(r.reason).toContain(hub.title);
  expect(r.pages).toEqual([support]);
  expect(r.relatedPages).toContainEqual({
    term: "قیمت روف گاردن در تهران",
    url: conflict.url,
  });
  expect(r.planned).toEqual(["زهکشی روف گاردن"]);
  expect(r.issues).toEqual([]);
});
it("surfaces missing sources and preserves other groups", async () => {
  search.mockRejectedValue(new Error("offline"));
  decide.mockResolvedValue(null);
  const r = await run();
  expect(r.issues).toHaveLength(3);
  const old = { pillar: conflict, pages: [] };
  expect(
    mergeBlueprint([old], { pillar: hub, pages: r.pages, planned: r.planned }),
  ).toEqual([old, expect.objectContaining({ planned: r.planned })]);
  expect(parseDecision('{"pillar":"https://other.ir"}')).toBeNull();
});

it("can propose a verified guide already in a gallery and move it only on confirmation", async () => {
  const gallery = {
    title: "نمونه کارهای روف گاردن",
    url: "https://site.ir/gallery",
  };
  const original = {
    pillar: gallery,
    pages: [hub, conflict],
    planned: ["تصاویر جدید"],
  };
  search.mockResolvedValue({ items: [] });
  decide.mockResolvedValue({
    pillar: 0,
    members: [1],
    gaps: [],
    reason: "انتخاب",
  });
  const result = await buildBlueprint(
    new QueryClient(),
    "id",
    hub.title,
    { groups: [original], inventory: [] },
    () => {},
  );
  expect(result.pillar).toEqual(hub);
  const updated = mergeBlueprint([original], {
    pillar: hub,
    pages: result.pages,
  });
  expect(updated).toEqual([
    { ...original, pages: [conflict] },
    { pillar: hub, pages: [support] },
  ]);
  expect(original.pages).toEqual([hub, conflict]);
});
