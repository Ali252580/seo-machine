import { it, vi, expect, afterEach } from "vitest";
import { reviewResponses } from "./reviewResponses";
import { withRunCredits, awaitingReceipt } from "@/server/billing/runCredits";
afterEach(() => vi.unstubAllGlobals());
const args = {
  key: "fixture",
  ids: ["A"],
  remaining: 500,
  system: "test",
  prompt: "{}",
  settle: vi.fn(async () => {}),
};
it("AT08/28 one POST and no retry after uncertain response", async () =>
  withRunCredits(async () => {
    const request = vi
      .fn<(url: unknown, init: { body: string }) => Promise<Response>>()
      .mockRejectedValue(Error("timeout"));
    vi.stubGlobal("fetch", request);
    await expect(reviewResponses(args)).rejects.toThrow("timeout");
    expect(awaitingReceipt()).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({
      store: false,
      text: { format: { strict: true } },
    });
  }));
it("AT26/30 refuses unapproved budget before POST and validates the paid response after settlement", async () => {
  const request = vi.fn().mockResolvedValue(
    Response.json({
      status: "completed",
      id: "test",
      model: "gpt-5.4-mini",
      usage: { input_tokens: 50, output_tokens: 40 },
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: '{"plans":[{"id":"not-supplied"}]}',
            },
          ],
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", request);
  await expect(reviewResponses({ ...args, remaining: 0 })).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  await expect(reviewResponses(args)).rejects.toThrow();
  expect(args.settle).toHaveBeenCalledTimes(1);
});
