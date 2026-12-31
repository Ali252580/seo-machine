import { it, expect, vi, beforeEach } from "vitest";
import { measureResponse } from "./directProbe";
import { nodePageFetch } from "@/server/lib/audit/node-fetch";
vi.mock("./storage", () => ({}));
vi.mock("./inventory", () => ({}));
vi.mock("@/server/lib/audit/node-fetch", () => ({ nodePageFetch: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
it("times a public HTML response, with no scores or field data", async () => {
  vi.mocked(nodePageFetch).mockImplementationOnce(async (_, options) => {
    options?.onHeaders?.();
    return new Response("home", { headers: { "content-type": "text/html" } });
  });
  const result = await measureResponse("https://example.org/", "example.org");
  expect(result).toMatchObject({ bytes: 4, redirects: 0 });
  expect(result.ms).toBeLessThanOrEqual(result.download);
  expect(result).not.toHaveProperty("score");
});
it("blocks redirects leaving the project and rejects error pages", async () => {
  vi.mocked(nodePageFetch).mockResolvedValueOnce(
    Response.redirect("https://other.example.org/", 302),
  );
  await expect(
    measureResponse("https://example.org/", "example.org"),
  ).rejects.toThrow();
  expect(nodePageFetch).toHaveBeenCalledTimes(1);
  vi.mocked(nodePageFetch).mockResolvedValueOnce(
    new Response("not found", { status: 404 }),
  );
  await expect(
    measureResponse("https://example.org/", "example.org"),
  ).rejects.toThrow();
});
