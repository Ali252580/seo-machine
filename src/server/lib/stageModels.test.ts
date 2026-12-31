import { afterEach, expect, it, vi } from "vitest";
import { getTextModel, openAITextCostUsd, stageModels } from "./text-model";
import { generateText } from "ai";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("routes planning separately from article generation", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test");
  const cfg = await getTextModel({ article: true });
  expect(cfg?.model("low").modelId).toBe("gpt-5.4");
  expect(cfg?.model("low", "article_plan").modelId).toBe("gpt-5.4-mini");
  expect(stageModels.article_source_search).toBe("gpt-5.4-mini");
  expect(stageModels.research_answer).toBe("gpt-5.4");
});
it.each([
  ["keyword_ranking", "gpt-5.4-mini", 4.9125],
  ["article_outline", "gpt-5.4-mini", 4.9125],
  ["article_write", "gpt-5.4", 16.375],
] as const)(
  "bills %s from the actual model and cached input",
  async (stage, model, expected) => {
    vi.stubEnv("OPENAI_API_KEY", "test");
    const cfg = await getTextModel();
    if (!cfg) throw new Error();
    const api = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({
        id: "test",
        object: "chat.completion",
        created: 123,
        model,
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "ok" },
            finish_reason: "stop",
          },
        ],
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 1000,
          total_tokens: 2000,
          prompt_tokens_details: { cached_tokens: 500 },
        },
      }),
    );
    vi.stubGlobal("fetch", api);
    const res = await generateText({
      model: cfg.model("low", stage),
      prompt: "test",
      maxRetries: 0,
    });
    const sent = api.mock.calls[0][1].body;
    if (typeof sent !== "string") throw Error("Expected JSON");
    expect(JSON.parse(sent)).toMatchObject({ model });
    expect(res.providerMetadata?.openai?.costUsd).toBeCloseTo(
      expected / 1000,
      9,
    );
    expect(openAITextCostUsd(1000, 1000, 500, model)).toBeCloseTo(
      expected / 1000,
      9,
    );
  },
);
it("never falls back to a third party for article text", async () => {
  vi.stubEnv("OPENAI_API_KEY", " ");
  vi.stubEnv("APINEX_API_KEY", "test");
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  expect(await getTextModel({ article: true })).toBeNull();
  expect(await getTextModel()).toBeTruthy();
});
