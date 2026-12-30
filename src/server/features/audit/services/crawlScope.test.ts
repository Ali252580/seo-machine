import { vi, it, expect } from "vitest";
import { scopeQueue } from "./crawlScope";
vi.mock("@/db/schema", () => ({}));
vi.mock("@/db", () => ({ db: {} }));
const base = "https://aramax24.ir/";
it("keeps the default queue, isolates sitemaps and refuses mixed or empty lists", () => {
  expect(scopeQueue(base, "full", []).pending).toHaveLength(1);
  expect(scopeQueue(base, "sitemap", []).pending).toHaveLength(0);
  expect(scopeQueue(base, "list", [base + "a"]).seen).toEqual([base + "a"]);
  expect(scopeQueue(base, "resume", [base + "a"]).sitemaps).toEqual([]);
  expect(() =>
    scopeQueue(base, "list", [base + "b", "https://other.example/x"]),
  ).toThrow();
  expect(() => scopeQueue(base, "key", [])).toThrow();
});
