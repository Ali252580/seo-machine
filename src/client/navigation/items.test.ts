import { expect, it } from "vitest";
import { IRAN_LOCATION_CODE } from "@/shared/keyword-locations";
import { matchesFilter } from "@/client/lib/text-filter";
import { getProjectNavGroups, menuTerms } from "./items";

it("keeps every project section reachable once and scoped to the selected project", () => {
  for (const projectId of ["first-project", "second-project"]) {
    const items = getProjectNavGroups(projectId).flatMap(
      (group) => group.items,
    );
    expect(
      new Set(items.map((item) => item.to + ("hash" in item ? item.hash : "")))
        .size,
    ).toBe(items.length);
    expect(items.map((item) => item.to)).toEqual(
      expect.arrayContaining([
        "/p/$projectId/content",
        "/p/$projectId/clusters",
        "/p/$projectId/context",
        "/p/$projectId/recommendations",
        "/p/$projectId/rank-tracking",
        "/p/$projectId/quick-wins",
      ]),
    );
    expect(items.some((item) => String(item.to).endsWith("/blog"))).toBe(false);
    expect(items.find((item) => item.label === "سرعت سایت")).toMatchObject({
      to: "/p/$projectId/speed",
      params: { projectId },
    });
    expect(items.find((item) => item.to === "/ai")).toMatchObject({
      search: { projectId },
    });
    for (const item of items) {
      if ("params" in item) {
        expect(item.params).toEqual({ projectId });
        expect(item.search).toEqual({});
      }
    }
  }
});

it("shows the full search report once in Iran and preserves domain research for other markets", () => {
  const items = (code?: number) =>
    getProjectNavGroups("one", true, true, code).flatMap((g) => g.items);
  for (const code of [undefined, IRAN_LOCATION_CODE]) {
    const links = items(code);
    expect(links.some((i) => i.to === "/p/$projectId/domain")).toBe(false);
    const matches = links.filter((i) =>
      matchesFilter("نمای کلی دامنه", i.label, menuTerms(i)),
    );
    expect(matches.map((i) => i.to)).toEqual([
      "/p/$projectId/search-performance",
    ]);
  }
  expect(
    items(2840).filter((i) => i.to === "/p/$projectId/domain"),
  ).toHaveLength(1);
});
