import { it, expect, vi, afterEach } from "vitest";
import { analyzePublicTerms } from "./publicIdeas";
afterEach(() => {
  vi.unstubAllGlobals();
});
const group = {
  topic: "قیمت",
  title: "هزینهٔ اجرا",
  intent: "commercial",
  ids: [1, 0],
};
const terms = ["هزینه", "قیمت"];
function mock(ids: number[]) {
  const api = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify({ items: [{ ...group, ids }] }) },
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", api);
  return api;
}
it("sends no credentials and restores keywords by ID", async () => {
  const api = mock([1, 0]);
  const result = await analyzePublicTerms(terms);
  expect(result.items[0]?.keywords).toEqual(["قیمت", "هزینه"]);
  const [url, init] = api.mock.calls[0];
  expect(url).toBe("https://ai-gateway.kilo.ai/api/v1/chat/completions");
  expect(init.headers).toEqual({ "Content-Type": "application/json" });
  if (typeof init.body !== "string") throw new Error("Missing JSON body");
  expect(JSON.parse(init.body)).toMatchObject({ model: "kilo-auto/free" });
});
it("rejects duplicated, invented and omitted IDs", async () => {
  for (const ids of [[0, 0], [1, 2], [0]]) {
    mock(ids);
    await expect(analyzePublicTerms(terms)).rejects.toThrow();
  }
});
it("does not retry or fall back on quota failure", async () => {
  const api = vi.fn(async () => new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", api);
  expect((await analyzePublicTerms(terms)).status).toBe("limited");
  expect(api).toHaveBeenCalledTimes(1);
});
it("limits batch size before calling the API", async () => {
  const api = mock([0]);
  await expect(
    analyzePublicTerms(Array<string>(11).fill("a")),
  ).rejects.toThrow();
  expect(api).not.toHaveBeenCalled();
});
