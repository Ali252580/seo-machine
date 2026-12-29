import { storedField } from "../storedFields";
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

it("recovers from timeouts and invalid bytes using distinct models", async () => {
  const request = mockRequests()
    .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(
      Response.json({ data: [{ b64_json: "YWJj", media_type: "image/png" }] }),
    )
    .mockResolvedValueOnce(ok());
  expect(await requestArticleImage("test", keys)).toMatchObject({
    attempts: 3,
  });
  expect(
    new Set(
      request.mock.calls.map(([, init]) =>
        storedField(typeof init?.body === "string" ? init.body : null, "model"),
      ),
    ).size,
  ).toBe(3);
});

it.each([401, 402])(
  "skips other router models on %i and uses only the direct key on OpenAI",
  async (status) => {
    const request = mockRequests()
      .mockResolvedValueOnce(new Response("", { status }))
      .mockResolvedValueOnce(
        Response.json({
          data: [jpeg],
          usage: { input_tokens: 100, output_tokens: 200 },
        }),
      );
    expect(await requestArticleImage("test", keys)).toMatchObject({
      provider: "openai",
      attempts: 2,
      cost: 0.0065,
    });
    expect(request.mock.calls[1][0]).toBe(
      "https://api.openai.com/v1/images/generations",
    );
    expect(request.mock.calls[1][1]?.headers).toMatchObject({
      Authorization: "Bearer openai-key",
    });
  },
);

it("uses direct generation when the router is not configured", async () => {
  mockRequests().mockResolvedValueOnce(ok());
  expect(await requestArticleImage("test", { openai: "key" })).toMatchObject({
    provider: "openai",
    attempts: 1,
  });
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

it("bounds all failed attempts and does not call an unconfigured provider", async () => {
  const request = mockRequests().mockImplementation(
    async () => new Response("", { status: 503 }),
  );
  await expect(requestArticleImage("test", {})).rejects.toMatchObject({
    code: "IMAGE_PROVIDER_CONFIG",
  });
  expect(request).not.toHaveBeenCalled();
  await expect(
    requestArticleImage("test", { openrouter: "key" }),
  ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
  expect(request).toHaveBeenCalledTimes(3);
});

it("falls through rate limits, unavailable models and malformed JSON", async () => {
  mockRequests()
    .mockResolvedValueOnce(new Response("", { status: 429 }))
    .mockResolvedValueOnce(new Response("", { status: 404 }))
    .mockResolvedValueOnce(new Response("<html>"))
    .mockResolvedValueOnce(ok());
  expect(await requestArticleImage("test", keys)).toMatchObject({
    attempts: 4,
    provider: "openai",
  });
});
