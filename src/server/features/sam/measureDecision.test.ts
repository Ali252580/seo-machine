import { it, expect, vi } from "vitest";
const read = vi.hoisted(() =>
  vi.fn<(query: { type: string; dataState: string }) => Promise<unknown>>(),
);
vi.mock("../gsc/services/GscService", () => ({
  GscService: { getPerformance: read },
}));
import { measureDecision } from "./measureDecision";
it("AT31 waits for finalized data, distinguishes insufficient samples and compares settled rows", async () => {
  expect(
    await measureDecision("p", "url", new Date().toISOString(), "clicks"),
  ).toBe("verifying");
  expect(read).not.toHaveBeenCalled();
  const measure = () =>
    measureDecision("p", "url", "2023-01-01T00:00:00Z", "clicks");
  const pair = (n: number) =>
    read
      .mockResolvedValueOnce({
        siteUrl: "p",
        rows: [{ impressions: 201, clicks: n }],
      })
      .mockResolvedValueOnce({
        siteUrl: "p",
        rows: [{ impressions: 201, clicks: 10 }],
      });
  pair(2);
  expect(await measure()).toBe("verifying");
  pair(6);
  expect(await measure()).toBe("verified");
  expect(
    read.mock.calls.every(([q]) => q.dataState === "final" && q.type === "web"),
  ).toBe(true);
});
