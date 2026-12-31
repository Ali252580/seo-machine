import { expect, it } from "vitest";
import { getProjectNavGroups } from "./items";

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
      to: "/p/$projectId/recommendations",
      hash: "speed",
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
