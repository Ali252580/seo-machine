import { z } from "zod";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { AppError } from "@/server/lib/errors";
import {
  checkUsageCreditsDepleted,
  trackUsageCreditSpend,
  type BillingCustomerContext,
} from "@/server/billing/subscription";
import { embeddingModel, dimensions, compress } from "./semanticIndex";

const payload = z.object({
  model: z.literal(embeddingModel),
  usage: z.object({ total_tokens: z.number().int().positive().max(39000) }),
  data: z.array(
    z.object({
      index: z.number().int().nonnegative(),
      embedding: z.array(z.number().finite()).length(dimensions),
    }),
  ),
});
export async function embedProject(
  inputs: string[],
  customer: BillingCustomerContext,
) {
  if (
    !inputs.length ||
    inputs.length > 400 ||
    new TextEncoder().encode(inputs.join("")).length > 30000
  )
    throw new AppError("VALIDATION_ERROR");
  const key = (await getOptionalEnvValue("OPENAI_API_KEY"))?.trim();
  if (!key) throw new AppError("OPENAI_SEARCH_CONFIG");
  const balance = await checkUsageCreditsDepleted(customer);
  if (balance.depleted || balance.monthlyRemaining < 1)
    throw new AppError("INSUFFICIENT_CREDITS");
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(25000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      input: inputs,
      model: embeddingModel,
      dimensions,
      encoding_format: "float",
    }),
  }).catch(() => {
    throw new AppError("EMBEDDING_FAILED");
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = z
      .object({ error: z.object({ code: z.string() }) })
      .safeParse(body).data?.error.code;
    if ([401, 403].includes(response.status))
      throw new AppError("OPENAI_SEARCH_CONFIG");
    if (
      response.status === 402 ||
      code === "insufficient_quota" ||
      code === "billing_hard_limit_reached"
    )
      throw new AppError("OPENAI_SEARCH_QUOTA");
    throw new AppError(
      response.status === 429 ? "RATE_LIMITED" : "EMBEDDING_FAILED",
    );
  }
  const checked = payload.safeParse(body);
  if (!checked.success || checked.data.data.length !== inputs.length)
    throw new AppError("EMBEDDING_FAILED");
  const vectors = new Map<string, string>();
  for (const item of checked.data.data) {
    const input = inputs[item.index];
    if (!input || vectors.has(input) || !item.embedding.some((v) => v !== 0))
      throw new AppError("EMBEDDING_FAILED");
    vectors.set(input, compress(item.embedding));
  }
  const tokens = checked.data.usage.total_tokens;
  const costUsd = (tokens * 0.02) / 1_000_000;
  const charge = await trackUsageCreditSpend({
    customer,
    customerId: customer.organizationId,
    creditFeature: "agent",
    costUsd,
    monthlyRemaining: balance.monthlyRemaining,
    properties: {
      provider: "openai",
      operation: "project_embedding",
      model: embeddingModel,
    },
  });
  return {
    vectors,
    tokens,
    costUsd,
    credits: charge.monthlyCredits + charge.topupCredits,
  };
}
