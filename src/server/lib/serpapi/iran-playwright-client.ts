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

function iranConnectionIssue(error: unknown) {
  const cause = error instanceof Error ? error.cause : undefined;
  const code =
    cause && typeof cause === "object" && "code" in cause
      ? String(cause.code)
      : "";
  return ["ENOTFOUND", "EAI_AGAIN"].includes(code)
    ? "نام میزبان سرویس ایران پیدا نشد. DNS و نشانی IRAN_SERP_API_URL را بررسی کنید."
    : code === "ECONNREFUSED"
      ? "میزبان سرویس ایران اتصال را نپذیرفت. اجرای سرویس و پورت آن را بررسی کنید."
      : (error instanceof Error &&
            ["AbortError", "TimeoutError"].includes(error.name)) ||
          ["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"].includes(code)
        ? "سرویس ایران در مهلت مقرر پاسخ نداد. دسترسی شبکه از سرور برنامه به سرویس ایران را بررسی کنید."
        : /CERT|TLS|SSL/.test(code)
          ? "اتصال امن به سرویس ایران برقرار نشد. گواهی HTTPS میزبان را بررسی کنید."
          : "اتصال به سرویس رتبهٔ ایران برقرار نشد. در دسترس بودن سرویس و نشانی IRAN_SERP_API_URL را از سرور برنامه بررسی کنید.";
}

export async function checkIranRankServiceHealth() {
  const { endpoint } = await getIranSerpConfig();
  let url: URL;
  try {
    url = new URL("health", endpoint);
  } catch {
    return { ok: false, message: "نشانی IRAN_SERP_API_URL معتبر نیست." };
  }
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok)
      return {
        ok: false,
        message: `مسیر سلامت سرویس ایران پاسخ HTTP ${response.status} داد. نشانی سرویس و مسیر /health را بررسی کنید.`,
      };
    const body: unknown = await response.json().catch(() => null);
    return body && typeof body === "object" && "ok" in body && body.ok === true
      ? {
          ok: true,
          message:
            "سرویس ایران از سرور برنامه در دسترس است. این آزمون به گوگل درخواست نمی‌فرستد.",
        }
      : {
          ok: false,
          message:
            "مسیر سلامت، پاسخ مورد انتظار سرویس ایران را برنگرداند. نشانی سرویس را بررسی کنید.",
        };
  } catch (error) {
    return { ok: false, message: iranConnectionIssue(error) };
  }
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
    throw new AppError("UPSTREAM_UNAVAILABLE", iranConnectionIssue(error));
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
