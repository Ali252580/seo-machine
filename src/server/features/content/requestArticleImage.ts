import { isRecord } from "../storedFields";
import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import {
  decodeGeneratedImage,
  isArticleImageMime,
} from "@/server/features/wordpress/generatedImage";

const reply = z.object({
  data: z
    .array(z.object({ b64_json: z.string(), media_type: z.string().nullish() }))
    .min(1),
  usage: z
    .object({
      cost: z.number().nonnegative().nullish(),
      input_tokens: z.number().int().nonnegative().optional(),
      output_tokens: z.number().int().nonnegative().optional(),
      input_tokens_details: z
        .object({ cached_tokens: z.number().int().nonnegative().optional() })
        .nullish(),
    })
    .nullish(),
});

const routerModels = [
  "black-forest-labs/flux.2-klein-4b",
  "recraft/recraft-v4.1-flash-v2",
  "microsoft/mai-image-2.7-flash",
];

function readImage(body: unknown, direct: boolean) {
  const { data, usage } = reply.parse(body);
  const { b64_json: encoded, media_type } = data[0];
  const mediaType =
    media_type ??
    (encoded.startsWith("/9j/")
      ? "image/jpeg"
      : encoded.startsWith("iVBOR")
        ? "image/png"
        : encoded.startsWith("UklGR")
          ? "image/webp"
          : "");
  if (!isArticleImageMime(mediaType))
    throw new Error("Unsupported image format");
  decodeGeneratedImage(encoded, mediaType);
  let cost = usage?.cost;
  if (direct && usage?.input_tokens != null && usage.output_tokens != null) {
    // Text-only input, GPT Image 2.5 Flare rates per million tokens.
    const cached = Math.min(
      usage.input_tokens,
      usage.input_tokens_details?.cached_tokens ?? 0,
    );
    cost =
      ((usage.input_tokens - cached) * 5 +
        cached * 1.25 +
        usage.output_tokens * 30) /
      1_000_000;
  }
  return { encoded, mediaType, cost };
}

export async function requestArticleImage(
  prompt: string,
  keys: { openrouter?: string; openai?: string },
) {
  const router = keys.openrouter?.trim();
  const openai = keys.openai?.trim();
  if (!router && !openai) throw new AppError("IMAGE_PROVIDER_CONFIG");
  let rejectedKey = false;
  let limited = false;
  let attempts = 0;
  for (const model of [...routerModels, "gpt-image-2.5-flare"]) {
    const direct = model === "gpt-image-2.5-flare";
    const key = direct ? openai : rejectedKey ? undefined : router;
    if (!key) continue;
    const provider = direct ? "openai" : "openrouter";
    attempts++;
    let status = 0;
    try {
      const response = await fetch(
        direct
          ? "https://api.openai.com/v1/images/generations"
          : "https://openrouter.ai/api/v1/images",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(direct ? 75_000 : 35_000),
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            prompt,
            n: 1,
            ...(direct
              ? {
                  size: "1536x1024",
                  quality: "low",
                  output_format: "jpeg",
                  output_compression: 85,
                }
              : {
                  aspect_ratio: "3:2",
                  ...(!model.startsWith("microsoft/") && {
                    output_format: "jpeg",
                  }),
                }),
          }),
        },
      );
      status = response.status;
      const body: unknown = await response.json().catch(() => null);
      const bodyError = isRecord(body) ? body.error : undefined;
      const error = JSON.stringify(bodyError ?? "").slice(0, 2000);
      if (
        /content[_ -]?(policy|filter)|moderation|safety|unsafe|nsfw|prompt[_ -]?blocked/i.test(
          error,
        )
      )
        throw new AppError("IMAGE_PROMPT_REJECTED");
      if (response.ok && !bodyError)
        return { ...readImage(body, direct), model, provider, attempts };
      if (
        status === 401 ||
        status === 402 ||
        status === 403 ||
        /insufficient_quota/.test(error)
      )
        rejectedKey = true;
      if (status === 429) limited = true;
    } catch (error) {
      if (error instanceof AppError && error.code === "IMAGE_PROMPT_REJECTED")
        throw error;
      // Invalid image data, network failures and timeouts can be model-specific.
    }
    console.warn("[article-image] failed attempt", { provider, model, status });
  }
  throw new AppError(
    limited
      ? "RATE_LIMITED"
      : rejectedKey
        ? "IMAGE_PROVIDER_CONFIG"
        : "UPSTREAM_UNAVAILABLE",
  );
}
