import { afterEach, expect, it, vi } from "vitest";
import { requestArticleImage } from "./requestArticleImage";

const keys = { openrouter: "router-key", openai: "openai-key" };
const jpeg = { b64_json: "/9j/" };
const ok = () => Response.json({ data: [jpeg], usage: { cost: 0.014 } });
function mockRequests() {
  const request = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", request);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return request;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("stops immediately on a valid image, including a missing MIME field", async () => {
  const request = mockRequests().mockResolvedValueOnce(ok());
  expect(await requestArticleImage("test", keys)).toMatchObject({
    mediaType: "image/jpeg",
    attempts: 1,
    cost: 0.014,
  });
  expect(request).toHaveBeenCalledTimes(1);
});

it("does not retry a safety refusal", async () => {
  const request = mockRequests().mockResolvedValueOnce(
    Response.json(
      { error: { code: "content_policy_violation" } },
      { status: 400 },
    ),
  );
  await expect(requestArticleImage("test", keys)).rejects.toMatchObject({
    code: "IMAGE_PROMPT_REJECTED",
  });
  expect(request).toHaveBeenCalledTimes(1);
});

it("refuses any alternative provider when the direct key is absent", async () => {
  const fetcher = mockRequests();
  await expect(
    requestArticleImage("test", { openrouter: "key" }),
  ).rejects.toMatchObject({ code: "IMAGE_PROVIDER_CONFIG" });
  expect(fetcher).not.toHaveBeenCalled();
});
it.each([401, 402, 403, 429, 503])(
  "stops after a single direct attempt on %i",
  async (status) => {
    const fetcher = mockRequests().mockResolvedValueOnce(
      Response.json({}, { status }),
    );
    await expect(requestArticleImage("test", keys)).rejects.toMatchObject({
      code:
        status === 429
          ? "RATE_LIMITED"
          : status === 503
            ? "UPSTREAM_UNAVAILABLE"
            : "IMAGE_PROVIDER_CONFIG",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://api.openai.com/v1/images/generations",
    );
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: "Bearer openai-key",
    });
  },
);
it("does not replay an ambiguous network error", async () => {
  const fetcher = mockRequests().mockRejectedValueOnce(
    new TypeError("timeout"),
  );
  await expect(requestArticleImage("test", keys)).rejects.toMatchObject({
    code: "UPSTREAM_UNAVAILABLE",
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
