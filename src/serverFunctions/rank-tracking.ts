import { createServerFn } from "@tanstack/react-start";
import { waitUntil } from "cloudflare:workers";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { RankTrackingService } from "@/server/features/rank-tracking/services/RankTrackingService";
import { getLatestResults } from "@/server/features/rank-tracking/services/rankTrackingResults";
import { AppError, asAppError } from "@/server/lib/errors";
import { captureServerEvent } from "@/server/lib/posthog";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { resolveVercelRankProvider } from "@/server/lib/serpapi/rank-provider";
import { checkIranRankServiceHealth } from "@/server/lib/serpapi/iran-playwright-client";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { dataforseoGet } from "@/server/lib/dataforseo/core";
import {
  getConfigsSchema,
  createConfigSchema,
  updateConfigSchema,
  triggerCheckSchema,
  getLatestResultsSchema,
  getLatestRunSchema,
  estimateCostSchema,
  addKeywordsSchema,
  removeKeywordsSchema,
  refreshMetricsSchema,
  getKeywordHistorySchema,
  getConfigTrendSchema,
  getPositionMatrixSchema,
} from "@/types/schemas/rank-tracking";

export interface RankKeywordHistoryPoint {
  device: "desktop" | "mobile";
  checkedAt: string;
  position: number | null;
}

interface RankConfigTrendPoint {
  runId: string;
  checkedAt: string;
  top3: number;
  top4to10: number;
  top11to20: number;
  notRanking: number;
}

export interface RankPositionMatrixCell {
  runId: string;
  checkedAt: string;
  trackingKeywordId: string;
  position: number | null;
}

async function requireConfig(configId: string, projectId: string) {
  const config = await RankTrackingRepository.getConfigById({
    configId,
    projectId,
  });
  if (!config) {
    throw new AppError("INTERNAL_ERROR", "Rank tracking config not found");
  }
  return config;
}

export const getRankTrackingConfigs = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getConfigsSchema)
  .handler(async ({ context }) => {
    return RankTrackingRepository.getConfigsForProject(context.projectId);
  });

export const getRankTrackingConfigSummaries = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getConfigsSchema)
  .handler(async ({ context }) => {
    return RankTrackingRepository.getConfigSummaries(context.projectId);
  });

export const createRankTrackingConfig = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(createConfigSchema)
  .handler(async ({ data, context }) => {
    const result = await RankTrackingService.createConfig({
      projectId: context.projectId,
      projectMarket: context.project,
      domain: data.domain,
      locationCode: data.locationCode,
      languageCode: data.languageCode,
      locationName: data.locationName,
      devices: data.devices,
      serpDepth: data.serpDepth,
      scheduleInterval: data.scheduleInterval,
    });

    waitUntil(
      captureServerEvent({
        distinctId: context.userId,
        event: "rank_tracking:config_create",
        organizationId: context.organizationId,
        properties: {
          project_id: context.projectId,
          domain: data.domain,
          devices: data.devices ?? "both",
          schedule: data.scheduleInterval ?? "weekly",
        },
      }),
    );

    return result;
  });

export const updateRankTrackingConfig = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(updateConfigSchema)
  .handler(async ({ data, context }) => {
    await RankTrackingService.updateConfig(data.configId, context.projectId, {
      domain: data.domain,
      locationCode: data.locationCode,
      languageCode: data.languageCode,
      locationName: data.locationName,
      devices: data.devices,
      serpDepth: data.serpDepth,
      scheduleInterval: data.scheduleInterval,
      isActive: data.isActive,
    });
    return { success: true };
  });

export const triggerRankCheck = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(triggerCheckSchema)
  .handler(async ({ data, context }) => {
    const result = await RankTrackingService.triggerCheck({
      configId: data.configId,
      projectId: context.projectId,
      billingCustomer: context,
      keywordIds: data.keywordIds,
    });

    if (result.ok) {
      waitUntil(
        captureServerEvent({
          distinctId: context.userId,
          event: "rank_tracking:check_trigger",
          organizationId: context.organizationId,
          properties: {
            project_id: context.projectId,
            config_id: data.configId,
            run_id: result.runId,
          },
        }),
      );
    }

    return result;
  });

export const getLatestRankResults = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getLatestResultsSchema)
  .handler(async ({ data, context }) => {
    return getLatestResults(
      data.configId,
      context.projectId,
      data.comparePeriod,
    );
  });

export const getLatestRankRun = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getLatestRunSchema)
  .handler(async ({ data, context }) => {
    return RankTrackingService.getLatestRun(data.configId, context.projectId);
  });

export const getRankProviderSetup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getLatestRunSchema)
  .handler(async ({ data, context }) => {
    const config = await requireConfig(data.configId, context.projectId);
    try {
      if (process.env.VERCEL === "1") {
        const { provider } = await resolveVercelRankProvider(
          config.locationCode,
        );
        const iranFallback =
          provider === "dataforseo" &&
          getIsoCountryCode(config.locationCode) === "ir"
            ? (
                await Promise.all([
                  getOptionalEnvValue("IRAN_SERP_API_URL"),
                  getOptionalEnvValue("IRAN_SERP_API_SECRET"),
                ])
              ).every((value) => Boolean(value?.trim()))
            : undefined;
        return {
          configured: true,
          provider,
          issue: null,
          iranFallback,
        } as const;
      }
      if ((await getOptionalEnvValue("DATAFORSEO_API_KEY"))?.trim()) {
        return {
          configured: true,
          provider: "dataforseo",
          issue: null,
        } as const;
      }
      return {
        configured: false,
        provider: null,
        issue: "کلید DataForSEO در سرور تنظیم نشده است.",
      } as const;
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== "AUTH_CONFIG_MISSING")
        throw error;
      return {
        configured: false,
        provider: null,
        issue: error.message,
      } as const;
    }
  });

export const testIranRankConnection = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getLatestRunSchema)
  .handler(async ({ data, context }) => {
    const config = await requireConfig(data.configId, context.projectId);
    if (
      getIsoCountryCode(config.locationCode) !== "ir" ||
      process.env.VERCEL !== "1"
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "این آزمون مخصوص سرویس ردیابی ایران است.",
      );
    }
    return checkIranRankServiceHealth();
  });

export const testDataforseoRankConnection = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getLatestRunSchema)
  .handler(async ({ data, context }) => {
    await requireConfig(data.configId, context.projectId);
    try {
      // Free account endpoint. Keep provider account details on the server.
      const response = await dataforseoGet("/v3/appendix/user_data", {
        maxServerErrorRetries: 0,
      });
      if (
        response?.status_code === 20000 &&
        response.tasks?.[0]?.status_code === 20000
      )
        return {
          ok: true,
          message:
            "اتصال و دسترسی DataForSEO تأیید شد. این آزمون، رتبهٔ گوگل یا امکان اجرای درخواست پولی را بررسی نمی‌کند.",
        };
      return {
        ok: false,
        message:
          "پاسخ حساب DataForSEO معتبر نبود. مدیر سایت باید وضعیت سرویس را بررسی کند.",
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (
        /\bHTTP (?:401|403)\b/.test(message) ||
        asAppError(error)?.code === "AUTH_CONFIG_MISSING"
      )
        return {
          ok: false,
          message:
            "دسترسی DataForSEO تأیید نشد. مدیر سایت باید کلید سرویس را بررسی کند.",
        };
      if (/\bHTTP 402\b/.test(message))
        return {
          ok: false,
          message: "DataForSEO دسترسی را به دلیل وضعیت پرداخت رد کرد.",
        };
      return {
        ok: false,
        message: "اتصال از سرور برنامه به DataForSEO تأیید نشد.",
      };
    }
  });

export const estimateRankCheckCost = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(estimateCostSchema)
  .handler(async ({ data, context }) => {
    return RankTrackingService.estimateCost(data.configId, context.projectId);
  });

function logAutoActionFailure(action: string, err: unknown) {
  const appErr = asAppError(err);
  if (appErr?.code === "PAYMENT_REQUIRED") {
    console.info(`[rank-tracking] ${action} skipped: paid plan required`);
  } else if (appErr?.code === "INSUFFICIENT_CREDITS") {
    console.info(`[rank-tracking] ${action} skipped: insufficient credits`);
  } else {
    console.error(`[rank-tracking] ${action} failed:`, err);
  }
}

export const addTrackingKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(addKeywordsSchema)
  .handler(async ({ data, context }) => {
    const result = await RankTrackingService.addKeywords(
      data.configId,
      context.projectId,
      data.keywords,
      { kind: "direct_user_action" },
      data.matchCase,
    );

    let checkTriggered = false;
    let checkIssue: string | null = null;
    if (result.addedIds.length > 0) {
      try {
        const triggerResult = await RankTrackingService.triggerCheck({
          configId: data.configId,
          projectId: context.projectId,
          billingCustomer: context,
          keywordIds: result.addedIds,
        });
        checkTriggered = triggerResult.ok;
        if (!triggerResult.ok) {
          checkIssue =
            "بررسی قبلی هنوز در حال اجراست. پس از پایان آن، بررسی رتبه‌ها را بزنید.";
          console.info(
            "[rank-tracking] auto-check skipped: %s",
            triggerResult.reason,
          );
        }
      } catch (err) {
        const cause = asAppError(err);
        checkIssue =
          cause?.code === "PAYMENT_REQUIRED"
            ? "برای اجرای بررسی، طرح دارای ردیابی رتبه لازم است."
            : cause?.code === "INSUFFICIENT_CREDITS"
              ? "اعتبار کافی برای دریافت رتبه ندارید."
              : cause?.code === "AUTH_CONFIG_MISSING"
                ? "اتصال به سرویس رتبه برای بازار انتخابی تنظیم نشده است. تنظیمات سرویس را در سرور بررسی کنید."
                : "اولین بررسی شروع نشد. در صفحهٔ دامنه «بررسی رتبه‌ها» را بزنید.";
        logAutoActionFailure("auto-check", err);
      }
    }

    // Fetch keyword metrics (awaited so they're in the DB before client re-fetches)
    if (result.added > 0 && process.env.VERCEL !== "1") {
      try {
        await RankTrackingService.refreshKeywordMetrics(
          data.configId,
          context.projectId,
          context,
        );
      } catch (err) {
        logAutoActionFailure("auto-metrics-refresh", err);
      }
    }

    return { ...result, checkTriggered, checkIssue };
  });

export const removeTrackingKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(removeKeywordsSchema)
  .handler(async ({ data, context }) => {
    return RankTrackingService.removeKeywords(
      data.configId,
      context.projectId,
      data.keywordIds,
    );
  });

export const refreshTrackingKeywordMetrics = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(refreshMetricsSchema)
  .handler(async ({ data, context }) => {
    const result = await RankTrackingService.refreshKeywordMetrics(
      data.configId,
      context.projectId,
      context,
    );

    waitUntil(
      captureServerEvent({
        distinctId: context.userId,
        event: "rank_tracking:metrics_refresh",
        organizationId: context.organizationId,
        properties: {
          project_id: context.projectId,
          config_id: data.configId,
          updated: result.updated,
        },
      }),
    );

    return result;
  });

export const getRankKeywordHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getKeywordHistorySchema)
  .handler(async ({ data, context }): Promise<RankKeywordHistoryPoint[]> => {
    await requireConfig(data.configId, context.projectId);
    return RankTrackingRepository.getKeywordHistory(
      data.configId,
      data.trackingKeywordId,
      data.sinceDays,
    );
  });

export const getRankConfigTrend = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getConfigTrendSchema)
  .handler(async ({ data, context }): Promise<RankConfigTrendPoint[]> => {
    await requireConfig(data.configId, context.projectId);
    const rows = await RankTrackingRepository.getConfigTrend(
      data.configId,
      data.device,
      data.sinceDays,
    );
    // SQLite sum()/count() can return strings; coerce and derive "not ranking"
    // (position > 20 or null) as the remainder so the buckets cover every kw.
    return rows.map((row) => {
      const top3 = Number(row.top3) || 0;
      const top4to10 = Number(row.top4to10) || 0;
      const top11to20 = Number(row.top11to20) || 0;
      const total = Number(row.total) || 0;
      return {
        runId: row.runId,
        checkedAt: row.checkedAt,
        top3,
        top4to10,
        top11to20,
        notRanking: Math.max(0, total - top3 - top4to10 - top11to20),
      };
    });
  });

export const getRankPositionMatrix = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getPositionMatrixSchema)
  .handler(async ({ data, context }): Promise<RankPositionMatrixCell[]> => {
    await requireConfig(data.configId, context.projectId);
    return RankTrackingRepository.getPositionMatrix(
      data.configId,
      data.device,
      data.runLimit,
    );
  });
