import { it, expect, vi, afterEach } from "vitest";
import {
  inventory,
  batch,
  matches,
  synonymsFor,
  compress,
  embeddingModel,
  dimensions,
  type Index,
} from "./semanticIndex";
import { embedProject } from "./embedProject";
const mocks = vi.hoisted(() => ({
  balance: vi.fn(),
  charge: vi.fn<(input: { costUsd: number }) => Promise<unknown>>(),
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async () => "test",
}));
vi.mock("@/server/billing/subscription", () => ({
  checkUsageCreditsDepleted: mocks.balance,
  trackUsageCreditSpend: mocks.charge,
}));
const vec = (n: number) =>
  Array.from({ length: dimensions }, (_, i) => (i === n ? 1 : 0));
const domain = "one.ir";
const baseIndex: Omit<Index, "docs"> = {
  domain,
  projectId: "p",
  model: embeddingModel,
  updated: new Date().toISOString(),
  rules: "",
  tokens: 0,
  credits: 0,
  costUsd: 0,
  runs: 0,
};
const customer = {
  projectId: "one",
  organizationId: "org",
  userId: "u",
  userEmail: "a@example.org",
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("scopes pages, deduplicates URL variants and skips gallery, category and thin pages in matches", () => {
  const pages = ["a", "a/#b", "gallery", "category/a", "thin", "product/a"].map(
    (k) => ({
      url: "https://one.ir/" + k,
      title: "روف گاردن",
      bodyKind:
        k === "thin"
          ? ("thin" as const)
          : k === "gallery"
            ? ("visual" as const)
            : undefined,
    }),
  );
  const docs = inventory(
    domain,
    [
      ...pages,
      { url: "https://two.ir/a", title: "روف گاردن" },
      {
        url: "https://one.ir/t",
        canonicalUrl: "https://two.ir/b",
        title: "روف گاردن",
      },
    ],
    ["روف گاردن", "روف‌گاردن"],
  );
  expect(docs).toHaveLength(6);
  expect(
    matches({ ...baseIndex, docs, rules: "" }, "روف گاردن").map((r) => r.url),
  ).toEqual(["https://one.ir/a"]);
});
it("ranks a semantic match without word overlap and never labels title-only matching semantic", () => {
  const docs = inventory(
    domain,
    [
      { url: "https://one.ir/a", title: "آبیاری گیاهان" },
      { url: "https://one.ir/b", title: "دیوار سبز" },
    ],
    ["آبدهی قطره‌ای"],
  );
  docs.forEach((d, i) => (d.vector = compress(vec(i % 2))));
  expect(
    matches({ ...baseIndex, docs, rules: "" }, "آبدهی قطره‌ای"),
  ).toMatchObject([{ title: "آبیاری گیاهان", semantic: true }]);
  expect(
    matches(
      { ...baseIndex, docs, rules: "آبیاری گیاهان = آب دادن" },
      "آب دادن",
    )[0].semantic,
  ).toBe(false);
  expect(synonymsFor("بام سبز = روف گاردن", "طرح بام سبزه")).toEqual([]);
});
it("bounds spend, reuses unchanged vectors, drops removed pages and indexes changed text", () => {
  const docs = inventory(
    domain,
    Array.from({ length: 950 }, (_, i) => ({
      title: "موضوع ".repeat(24) + i,
      url: "https://one.ir/" + i,
    })),
    [],
  );
  const { inputs } = batch(docs);
  expect(inputs.length).toBeGreaterThan(1);
  expect(new TextEncoder().encode(inputs.join("")).length).toBeLessThanOrEqual(
    30000,
  );
  const old = {
    ...baseIndex,
    docs: docs.slice(0, 3).map((d) => ({ ...d, vector: compress(vec(1)) })),
  };
  expect(batch([docs[0], { ...docs[1], text: "تغییر" }], old).inputs).toEqual([
    "تغییر",
  ]);
});
it("submits only text, pairs response indices with the right input and records actual usage once", async () => {
  mocks.balance.mockResolvedValue({ depleted: false, monthlyRemaining: 1 });
  mocks.charge.mockResolvedValue({ monthlyCredits: 1, topupCredits: 0 });
  const fetcher = vi
    .fn<(url: string, request: { body: string }) => Promise<Response>>()
    .mockResolvedValue(
      Response.json({
        model: embeddingModel,
        data: [
          { index: 1, embedding: vec(2) },
          { index: 0, embedding: vec(1) },
        ],
        usage: { total_tokens: 900 },
      }),
    );
  vi.stubGlobal("fetch", fetcher);
  const result = await embedProject(["الف", "ب"], customer);
  expect(result.vectors.get("الف")).toBe(compress(vec(1)));
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    model: embeddingModel,
    input: ["الف", "ب"],
    encoding_format: "float",
    dimensions,
  });
  expect(mocks.charge).toHaveBeenCalledTimes(1);
  expect(mocks.charge.mock.calls[0][0].costUsd).toBeCloseTo(0.000018, 9);
});
it("refuses requests with an empty wallet and rejects incomplete responses without debiting", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({
      model: embeddingModel,
      data: [],
      usage: { total_tokens: 1 },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  mocks.balance
    .mockResolvedValueOnce({ depleted: true, monthlyRemaining: 0 })
    .mockResolvedValueOnce({ depleted: false, monthlyRemaining: 1 });
  await expect(embedProject(["test"], customer)).rejects.toMatchObject({
    code: "INSUFFICIENT_CREDITS",
  });
  expect(fetcher).not.toHaveBeenCalled();
  await expect(embedProject(["test"], customer)).rejects.toMatchObject({
    code: "EMBEDDING_FAILED",
  });
  expect(mocks.charge).not.toHaveBeenCalled();
});
