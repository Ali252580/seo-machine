import { afterEach, expect, it, vi } from "vitest";
import { brandNetwork } from "./brandNetwork";
import type { nodePageFetch } from "@/server/lib/audit/node-fetch";

const home = "https://example.com/";
afterEach(() => vi.useRealTimers());
it("recovers from a DNS timeout and a gateway error within the same request", async () => {
  vi.useFakeTimers();
  const request = vi
    .fn<typeof nodePageFetch>()
    .mockRejectedValueOnce(new Error("DNS timeout"))
    .mockResolvedValueOnce(new Response(null, { status: 502 }))
    .mockResolvedValueOnce(new Response("User-agent: *"));
  const scan = brandNetwork(request);
  const answer = scan.fetchPage(home + "robots.txt");
  await vi.runAllTimersAsync();
  expect(await (await answer).text()).toContain("User-agent");
  expect(request.mock.calls.map((args) => args[1]?.attempt)).toEqual([0, 1, 2]);
  expect(scan.unavailable).toBe(false);
});
it("never retries a denial or a missing page and respects retry-after across the whole scan", async () => {
  const request = vi
    .fn<typeof nodePageFetch>()
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { "retry-after": "60" } }),
    );
  const scan = brandNetwork(request);
  expect((await scan.fetchPage(home)).status).toBe(403);
  expect((await scan.fetchPage(home + "missing")).status).toBe(404);
  expect(scan.unavailable).toBe(false);
  await scan.fetchPage(home + "limited");
  await scan.fetchPage(home + "next");
  expect(request).toHaveBeenCalledTimes(3);
  expect(scan.unavailable).toBe(true);
});
it("uses the remaining budget for the socket and stops before starting a late page", async () => {
  vi.useFakeTimers();
  const request = vi
    .fn<typeof nodePageFetch>()
    .mockResolvedValue(new Response("ok"));
  const scan = brandNetwork(request, 5000);
  vi.advanceTimersByTime(4500);
  await scan.fetchPage(home);
  expect(request).toHaveBeenCalledWith(home, { timeoutMs: 500, attempt: 0 });
  vi.advanceTimersByTime(501);
  expect((await scan.fetchPage(home + "services")).status).toBe(503);
  expect(request).toHaveBeenCalledTimes(1);
});
it("does not retry or relax the public destination checks", async () => {
  const request = vi
    .fn<typeof nodePageFetch>()
    .mockRejectedValue(new Error("Crawl destination is not public"));
  await expect(brandNetwork(request).fetchPage(home)).rejects.toThrow(
    "not public",
  );
  expect(request).toHaveBeenCalledTimes(1);
});
