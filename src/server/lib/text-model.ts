import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import { buildChatAgentModel, DEFAULT_CHAT_AGENT_MODEL } from "./openrouter";
import { getEnvValueSync, getOptionalEnvValue } from "./runtime-env";

const APINEX_MODEL = "free/qwen-3.8-max";
const OPENAI_TEXT_MODEL = "gpt-5.4-mini";
// Standard USD per million input, cached input and output tokens.
const rates = {
  "gpt-5.4-mini": [0.75, 0.075, 4.5],
  "gpt-5.4": [2.5, 0.25, 15],
} as const;
type ModelId = keyof typeof rates;
export const stageModels = {
  keyword_ranking: OPENAI_TEXT_MODEL,
  topic_discovery: OPENAI_TEXT_MODEL,
  headline: OPENAI_TEXT_MODEL,
  article_source_search: OPENAI_TEXT_MODEL,
  research_answer: "gpt-5.4",
  article_outline: OPENAI_TEXT_MODEL,
  article_plan: OPENAI_TEXT_MODEL,
  article_write: "gpt-5.4",
  review: OPENAI_TEXT_MODEL,
  assistant: OPENAI_TEXT_MODEL,
} as const satisfies Record<string, ModelId>;
type Stage = keyof typeof stageModels;
const freeUsage = z.object({ usage: z.object({ cost_tokens: z.literal(0) }) });
const openAIUsage = z.object({
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative(),
    completion_tokens: z.number().int().nonnegative(),
    prompt_tokens_details: z
      .object({ cached_tokens: z.number().int().nonnegative() })
      .nullish(),
  }),
});

export function openAITextCostUsd(
  input: number,
  output: number,
  cachedInput: number,
  model: ModelId = OPENAI_TEXT_MODEL,
) {
  const cached = Math.min(input, cachedInput);
  const [normal, hit, generated] = rates[model];
  return (
    ((input - cached) * normal + cached * hit + output * generated) / 1_000_000
  );
}

function openAICost(body: unknown, model: ModelId) {
  const parsed = openAIUsage.safeParse(body);
  if (!parsed.success) return undefined;
  const usage = parsed.data.usage;
  return {
    openai: {
      costUsd: openAITextCostUsd(
        usage.prompt_tokens,
        usage.completion_tokens,
        usage.prompt_tokens_details?.cached_tokens ?? 0,
        model,
      ),
    },
  };
}

function reportedFreeUsage(body: unknown) {
  return freeUsage.safeParse(body).success
    ? { apinex: { costUsd: 0 } }
    : undefined;
}

function selectModel(
  apinexKey?: string,
  routerKey?: string,
  routerModel?: string,
  openAIKey?: string,
  defaultStage: Stage = "assistant",
) {
  if (openAIKey?.trim()) {
    const key = openAIKey.trim();
    return {
      provider: "openai" as const,
      model: (_effort: "low" | "max", stage: Stage = defaultStage) => {
        const modelId = stageModels[stage];
        const openai = createOpenAICompatible({
          name: "openai",
          baseURL: "https://api.openai.com/v1",
          apiKey: key,
          includeUsage: true,
          supportsStructuredOutputs: true,
          transformRequestBody: ({ max_tokens, ...body }) => ({
            ...body,
            max_completion_tokens:
              typeof max_tokens === "number" ? max_tokens : undefined,
            reasoning_effort:
              stage === "article_write" || stage === "article_plan"
                ? "low"
                : "none",
          }),
          metadataExtractor: {
            extractMetadata: async ({ parsedBody }) =>
              openAICost(parsedBody, modelId),
            createStreamExtractor: () => {
              let metadata: ReturnType<typeof openAICost>;
              return {
                processChunk(chunk) {
                  metadata = openAICost(chunk, modelId) ?? metadata;
                },
                buildMetadata: () => metadata,
              };
            },
          },
          fetch: (url, init) => fetch(url, { ...init, redirect: "error" }),
        });
        return openai.chatModel(modelId);
      },
    };
  }
  if (apinexKey) {
    const apinex = createOpenAICompatible({
      name: "apinex",
      baseURL: "https://api.apinex.bond/v1",
      apiKey: apinexKey,
      includeUsage: true,
      metadataExtractor: {
        extractMetadata: async ({ parsedBody }) =>
          reportedFreeUsage(parsedBody),
        createStreamExtractor: () => {
          let usage: ReturnType<typeof reportedFreeUsage>;
          return {
            processChunk(chunk) {
              usage = reportedFreeUsage(chunk) ?? usage;
            },
            buildMetadata: () => usage,
          };
        },
      },
      fetch: (url, init) => fetch(url, { ...init, redirect: "error" }),
    });
    return {
      provider: "apinex" as const,
      model: () => apinex.chatModel(APINEX_MODEL),
    };
  }
  if (!routerKey) return null;
  return {
    provider: "openrouter" as const,
    model: (effort: "low" | "max") =>
      buildChatAgentModel(routerKey, routerModel, effort),
  };
}

function readTextModelSettings() {
  return Promise.all([
    getOptionalEnvValue("APINEX_API_KEY"),
    getOptionalEnvValue("OPENROUTER_API_KEY"),
    getOptionalEnvValue("OPENROUTER_MODEL"),
    getOptionalEnvValue("OPENAI_API_KEY"),
  ]);
}

export async function getTextModel({ article = false } = {}) {
  const [apinex, router, model, openai] = await readTextModelSettings();
  if (article && !openai?.trim()) return null;
  return selectModel(
    apinex,
    router,
    model,
    openai,
    article ? "article_write" : "assistant",
  );
}

export async function listTextModels() {
  const [apinex, router, routerModel, openai] = await readTextModelSettings();
  const active = openai?.trim() ? "openai" : null;
  return [
    {
      provider: "openai",
      model: stageModels.article_write,
      configured: Boolean(openai?.trim()),
    },
    { provider: "apinex", model: APINEX_MODEL, configured: Boolean(apinex) },
    {
      provider: "openrouter",
      model: routerModel ?? DEFAULT_CHAT_AGENT_MODEL,
      configured: Boolean(router),
    },
  ].map((row) => ({ ...row, active: row.provider === active }));
}

export function getTextModelSync(env: object) {
  return selectModel(
    getEnvValueSync(env, "APINEX_API_KEY"),
    getEnvValueSync(env, "OPENROUTER_API_KEY"),
    getEnvValueSync(env, "OPENROUTER_MODEL"),
    getEnvValueSync(env, "OPENAI_API_KEY"),
  );
}

export async function inspectTextModel() {
  const config = await getTextModel({ article: true });
  if (!config) return { status: "unconfigured" as const };
  const { provider } = config;
  const model = config.model("low").modelId;
  if (provider !== "openai")
    return { provider, model, status: "selected" as const };

  const key = (await getOptionalEnvValue("OPENAI_API_KEY"))?.trim();
  if (!key) return { status: "unconfigured" as const };
  try {
    const response = await fetch(
      `https://api.openai.com/v1/models/${encodeURIComponent(model)}`,
      {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(6000),
        redirect: "error",
      },
    );
    return {
      provider,
      model,
      status: response.ok ? ("accessible" as const) : ("rejected" as const),
      httpStatus: response.status,
    };
  } catch {
    return { provider, model, status: "unreachable" as const };
  }
}
