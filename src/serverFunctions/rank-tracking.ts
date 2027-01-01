import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { competitionReport } from "@/server/features/rank-tracking/services/competitionReport";
import { waitUntil } from "cloudflare:workers";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { RankTrackingService } from "@/server/features/rank-tracking/services/RankTrackingService";
import { getLatestResults } from "@/server/features/rank-tracking/services/rankTrackingResults";
import { AppError } from "@/server/lib/errors";
import { captureServerEvent } from "@/server/lib/posthog";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { resolveVercelRankProvider } from "@/server/lib/serpapi/rank-provider";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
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

import { observation } from "@/server/features/rank-tracking/services/competitionSnapshot";
export interface RankKeywordHistoryPoint {
  observation?: ReturnType<typeof observation>;
  runId: string;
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

export const getMonthlyCompetition = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    getLatestRunSchema.extend({
      offset: z.number().int().min(0).max(11),
      domain: z.string().max(255),
      page: z.number().int().min(0).max(10000),
      onlyAhead: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const config = await requireConfig(data.configId, context.projectId);
    const report = await competitionReport(
      context.projectId,
      config,
      data.offset,
    );
    const { rows, ...meta } = report;
    const selected = rows.filter(
      (row) =>
        (!data.domain || row.domain === data.domain) &&
        (!data.onlyAhead || row.ahead),
    );
    return {
      ...meta,
      total: selected.length,
      passed: rows.filter((row) => row.overtook).length,
      ahead: rows.filter((row) => row.ahead).length,
      rows: selected.slice(data.page * 20, data.page * 20 + 20),
    };
  });

export const getRankTrackingConfigSummaries = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getConfigsSchema)
  .handler(async ({ context }) => {
    const items = await RankTrackingRepository.getConfigSummaries(
      context.projectId,
    );
    return items.map((item) => ({
      ...item,
      independent:
        !context.project.domain ||
        context.project.domain.replace(/^www\./, "") !==
          item.domain.replace(/^www\./, ""),
    }));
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

export const estimateRankCheckCost = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(estimateCostSchema)
  .handler(async ({ data, context }) => {
    return RankTrackingService.estimateCost(data.configId, context.projectId);
  });

export const addTrackingKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(addKeywordsSchema)
  .handler(async ({ data, context }) => {
    return RankTrackingService.addKeywords(
      data.configId,
      context.projectId,
      data.keywords,
      { kind: "direct_user_action" },
      data.matchCase,
    );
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
    const config = await requireConfig(data.configId, context.projectId);
    const history = await RankTrackingRepository.getKeywordHistory(
      data.configId,
      data.trackingKeywordId,
      data.sinceDays,
    );
    return history.map(({ evidence, ...point }) => ({
      ...point,
      observation: observation(evidence, config, point.position, point.runId),
    }));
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
