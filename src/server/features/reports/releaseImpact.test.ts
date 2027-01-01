import { expect, it, vi } from "vitest";
import { cohorts, estimate, searchGoal } from "./releaseImpact";
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
it("uses matched pages, distinguishes noindex and refuses thin samples", () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    url: "https://site.test/" + i,
    title: "a",
    canonical: null,
    header: null,
    robots: null,
    tag: null,
    schema: true,
    status: 200,
  }));
  const groups = cohorts(
    rows,
    rows.map((r, i) =>
      i < 5 ? { ...r, title: "b", robots: i ? "none" : "noindex" } : r,
    ),
  );
  expect(groups.risk).toBe(5);
  const before = rows.map((r) => ({ keys: [r.url], clicks: 0 })),
    after = before.map((r, i) => ({ ...r, clicks: i < 5 ? 8 : 3 }));
  expect(estimate(groups, before, after)).toMatchObject({
    difference: 5,
    se: 0,
  });
  expect(estimate(groups, before.slice(1), after)).toBeUndefined();
  expect(searchGoal([], "events").level).toBe("missing");
});
