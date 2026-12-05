import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { IRAN_GOOGLE_CHALLENGE_MESSAGE } from "@/shared/rank-tracking";

const REQUEST_TIMEOUT_MS = 45_000;
// Keep in sync with the standalone Iran SERP service.
export const IRAN_SERP_MAX_CONCURRENT_SEARCHES = 2;

export class IranGoogleChallengeError extends AppError {
  constructor() {
    super("UPSTREAM_UNAVAILABLE", IRAN_GOOGLE_CHALLENGE_MESSAGE);
  }
}

export async function getIranSerpConfig() {
  const [endpoint, secret] = await Promise.all([
    getOptionalEnvValue("IRAN_SERP_API_URL"),
    getOptionalEnvValue("IRAN_SERP_API_SECRET"),
  ]);
  if (!endpoint?.trim() || !secret?.trim()) {
    throw new AppError(
      "AUTH_CONFIG_MISSING",
      "برای ردیابی ایران، مدیر سایت باید DATAFORSEO_API_KEY یا هر دو متغیر IRAN_SERP_API_URL و IRAN_SERP_API_SECRET را در سرور تنظیم کند.",
    );
  }
  return { endpoint: endpoint.trim(), secret: secret.trim() };
}

export async function resolveIranRankProvider() {
  if ((await getOptionalEnvValue("DATAFORSEO_API_KEY"))?.trim()) {
    return { provider: "dataforseo" } as const;
  }

  return {
    provider: "iran-playwright",
    ...(await getIranSerpConfig()),
  } as const;
}

const iranPlaywrightResponseSchema = z
  .object({
    search_metadata: z
      .object({ status: z.string().optional() })
      .passthrough()
      .optional(),
    search_information: z
      .object({ total_results: z.number().nonnegative().optional() })
      .passthrough()
      .optional(),
    organic_results: z
      .array(
        z
          .object({
            position: z.number().int().positive(),
            link: z.string().min(1),
            title: z.string().optional(),
          })
          .passthrough(),
      )
      .optional(),
    serp_features: z.array(z.string()).optional(),
    pages_used: z.number().int().positive().optional(),
    error: z.string().optional(),
  })
  .passthrough();

export type IranPlaywrightResponse = z.infer<
  typeof iranPlaywrightResponseSchema
>;

export interface IranPlaywrightRequest {
  keyword: string;
  languageCode: string;
  locationName?: string;
  device: "desktop" | "mobile";
  depth: number;
}

/** Calls the private browser service used only for Iranian Google results. */
export async function fetchIranPlaywrightResults(
  endpoint: string,
  secret: string | undefined,
  input: IranPlaywrightRequest,
): Promise<IranPlaywrightResponse> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
      },
      body: JSON.stringify({
        query: input.keyword,
        country: "ir",
        language: input.languageCode || "fa",
        device: input.device,
        depth: input.depth,
        location: input.locationName ?? "Tehran,Tehran Province,Iran",
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      error instanceof Error
        ? error.message
        : "Iran Playwright rank service request failed",
    );
  }

  if (!response.ok) {
    if (response.status === 503) {
      const body = await response.json().catch(() => null);
      if (
        body &&
        typeof body === "object" &&
        "error_code" in body &&
        body.error_code === "GOOGLE_CHALLENGE"
      ) {
        throw new IranGoogleChallengeError();
      }
    }
    const code =
      response.status === 401 || response.status === 403
        ? "AUTH_CONFIG_MISSING"
        : response.status === 429
          ? "RATE_LIMITED"
          : response.status >= 500
            ? "UPSTREAM_UNAVAILABLE"
            : "VALIDATION_ERROR";
    throw new AppError(
      code,
      `سرویس ردیابی گوگل ایران پاسخ معتبر نداد (HTTP ${response.status}).`,
    );
  }

  const parsed = iranPlaywrightResponseSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (
    !parsed.success ||
    parsed.data.search_metadata?.status !== "Success" ||
    !parsed.data.organic_results
  ) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Iran Playwright rank service returned an invalid response",
    );
  }
  if (parsed.data.error) {
    throw new AppError("UPSTREAM_UNAVAILABLE", parsed.data.error);
  }
  return parsed.data;
}
