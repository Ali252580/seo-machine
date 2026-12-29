import { observeDay } from "@/server/billing/product-days";
import { waitUntil } from "@vercel/functions";
import { encodeRankSnapshot } from "./competitionSnapshot";
import { createPageSampler } from "./competitionPages";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import {
  IranGoogleChallengeError,
  IRAN_SERP_MAX_CONCURRENT_SEARCHES,
} from "@/server/lib/serpapi/iran-playwright-client";
import { resolveVercelRankProvider } from "@/server/lib/serpapi/rank-provider";
import { isRankProviderPaymentMessage } from "@/shared/rank-tracking";
import { createSerpApiRankClient } from "@/server/lib/serpapi/rank-tracking";
import { AppError } from "@/server/lib/errors";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import type {
  RankCheckTriggerResult,
  RankTrackingConfig,
} from "@/types/schemas/rank-tracking";

type Keyword = { id: string; keyword: string };
type Config = Pick<
  RankTrackingConfig,
  | "id"
  | "domain"
  | "devices"
  | "serpDepth"
  | "locationCode"
  | "languageCode"
  | "locationName"
>;
const STALE_RUN_MS = 10 * 60 * 1000;
const KEYWORDS_PER_BATCH = 5;

export async function beginVercelRankCheck(input: {
  config: Config;
  projectId: string;
  billingCustomer: BillingCustomerContext;
  keywords: Keyword[];
  keywordIds?: string[];
  /** Cron awaits each domain to avoid bursting provider requests across domains. */
  deadline?: number;
}): Promise<RankCheckTriggerResult> {
  const selected = input.keywordIds?.length
    ? input.keywords.filter((keyword) => input.keywordIds?.includes(keyword.id))
    : input.keywords;
  if (selected.length === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Select at least one tracked keyword.",
    );
  }
  const isIran = getIsoCountryCode(input.config.locationCode) === "ir";
  await resolveVercelRankProvider(input.config.locationCode);

  let created = false;
  let runId = "";
  for (let attempt = 0; attempt < 2 && !created; attempt++) {
    runId = crypto.randomUUID();
    created = await RankTrackingRepository.tryCreateRun({
      id: runId,
      configId: input.config.id,
      projectId: input.projectId,
      keywordsTotal: selected.length,
      isSubsetRun: Boolean(input.keywordIds?.length),
    });
    if (!created && attempt === 0) {
      const active = await RankTrackingRepository.getActiveRunForConfig(
        input.config.id,
      );
      if (
        active &&
        Date.now() - new Date(active.startedAt).getTime() > STALE_RUN_MS
      ) {
        await RankTrackingRepository.updateRun(active.id, {
          status: "failed",
          errorMessage: "Previous Vercel rank check timed out.",
          completedAt: new Date().toISOString(),
        });
      }
    }
  }
  if (!created) {
    const active = await RankTrackingRepository.getActiveRunForConfig(
      input.config.id,
    );
    return {
      ok: false,
      reason: "already_running",
      blockingRunId: active?.id ?? null,
    };
  }

  try {
    const job = runVercelRankCheck({
      ...input,
      keywords: selected,
      runId,
      isIran,
      deadline: input.deadline ?? Date.now() + 210_000,
    });
    if (input.deadline !== undefined) await job;
    else waitUntil(job);
  } catch (error) {
    await RankTrackingRepository.updateRun(runId, {
      status: "failed",
      errorMessage: "Could not start the Vercel rank check.",
      completedAt: new Date().toISOString(),
    });
    throw error;
  }
  return { ok: true, runId };
}

async function runVercelRankCheck(input: {
  config: Config;
  projectId: string;
  billingCustomer: BillingCustomerContext;
  keywords: Keyword[];
  runId: string;
  isIran: boolean;
  deadline: number;
}) {
  try {
    await RankTrackingRepository.updateRun(input.runId, { status: "running" });
    const client = createSerpApiRankClient(input.billingCustomer);
    const samplePages = await createPageSampler(
      input.projectId,
      input.deadline,
    );
    const devices: Array<"desktop" | "mobile"> =
      input.config.devices === "both"
        ? ["desktop", "mobile"]
        : [input.config.devices];
    // On a time-limited run, advance to the least recently sampled keywords
    // first so later runs don't keep checking the same prefix of a large list.
    const keywords = [...input.keywords];
    if (keywords.length > KEYWORDS_PER_BATCH) {
      const latest = await RankTrackingRepository.getLatestSnapshotsForKeywords(
        input.config.id,
      );
      const lastSample = new Map<string, number>();
      for (const row of latest) {
        if (!devices.some((device) => device === row.device)) continue;
        const time = Date.parse(row.checkedAt);
        if (Number.isFinite(time))
          lastSample.set(
            row.trackingKeywordId,
            Math.max(time, lastSample.get(row.trackingKeywordId) ?? 0),
          );
      }
      keywords.sort(
        (a, b) => (lastSample.get(a.id) ?? 0) - (lastSample.get(b.id) ?? 0),
      );
    }
    const keywordsPerBatch = input.isIran
      ? Math.floor(IRAN_SERP_MAX_CONCURRENT_SEARCHES / devices.length)
      : KEYWORDS_PER_BATCH;
    let checked = 0;
    let firstError: string | null = null;
    let blockedByGoogle = false;

    for (let offset = 0; offset < keywords.length; offset += keywordsPerBatch) {
      if (Date.now() >= input.deadline) {
        firstError ??=
          "مهلت این بررسی تمام شد. برای بررسی کلمات باقی‌مانده، اجرای دیگری لازم است.";
        break;
      }
      const batch = keywords.slice(offset, offset + keywordsPerBatch);
      const requests = batch.flatMap((keyword) =>
        devices.map(async (device) => {
          const result = await client.rankCheck({
            runId: input.runId,
            keywordId: keyword.id,
            keyword: keyword.keyword,
            locationCode: input.config.locationCode,
            languageCode: input.config.languageCode,
            locationName: input.config.locationName ?? undefined,
            device,
            targetDomain: input.config.domain,
            depth: input.config.serpDepth,
          });
          await samplePages(result.organic ?? []);
          return {
            runId: input.runId,
            trackingKeywordId: keyword.id,
            keyword: keyword.keyword,
            device,
            position: result.position,
            url: result.url,
            serpFeatures: encodeRankSnapshot(input.config, result),
            estimatedSearchVolume: result.estimatedSearchVolume,
            estimatedKeywordDifficulty: result.estimatedKeywordDifficulty,
            estimatedCpc: result.estimatedCpc,
          };
        }),
      );
      const settled = await Promise.allSettled(requests);
      const snapshots = settled.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      for (const result of settled) {
        if (result.status !== "rejected") continue;
        const reason: unknown = result.reason;
        if (reason instanceof IranGoogleChallengeError) {
          blockedByGoogle = true;
          firstError = reason.message;
        } else {
          firstError ??=
            reason instanceof Error ? reason.message : "Rank check failed.";
        }
      }
      if (snapshots.length)
        await RankTrackingRepository.insertSnapshots(
          snapshots.map(
            ({
              estimatedSearchVolume: _volume,
              estimatedKeywordDifficulty: _kd,
              estimatedCpc: _cpc,
              ...snapshot
            }) => snapshot,
          ),
        );
      const metricsByKeyword = new Map<
        string,
        {
          id: string;
          searchVolume: number;
          keywordDifficulty: number;
          cpc: number;
          metricsFetchedAt: string;
        }
      >();
      const metricsFetchedAt = new Date().toISOString();
      for (const snapshot of snapshots) {
        const {
          estimatedSearchVolume: searchVolume,
          estimatedKeywordDifficulty: keywordDifficulty,
          estimatedCpc: cpc,
        } = snapshot;
        // A SERP layout is not a measurement of Iranian search demand or ad prices.
        if (
          input.isIran ||
          searchVolume === undefined ||
          keywordDifficulty === undefined ||
          cpc === undefined
        ) {
          continue;
        }
        if (
          !metricsByKeyword.has(snapshot.trackingKeywordId) ||
          snapshot.device === "desktop"
        ) {
          metricsByKeyword.set(snapshot.trackingKeywordId, {
            id: snapshot.trackingKeywordId,
            searchVolume,
            keywordDifficulty,
            cpc,
            metricsFetchedAt,
          });
        }
      }
      if (metricsByKeyword.size > 0) {
        await RankTrackingRepository.updateKeywordMetrics([
          ...metricsByKeyword.values(),
        ]);
      }
      checked += new Set(
        snapshots.map((snapshot) => snapshot.trackingKeywordId),
      ).size;
      await RankTrackingRepository.updateRun(input.runId, {
        keywordsChecked: checked,
        ...(firstError ? { errorMessage: firstError } : {}),
      });
      if (blockedByGoogle || isRankProviderPaymentMessage(firstError)) break;
    }

    const completedAt = new Date().toISOString();
    const status = checked > 0 ? "completed" : "failed";
    await RankTrackingRepository.updateRun(input.runId, {
      status,
      keywordsChecked: checked,
      completedAt,
      errorMessage:
        checked < input.keywords.length
          ? (firstError ?? "Some keywords could not be checked.")
          : firstError,
    });
    await observeDay(
      input.billingCustomer.userId,
      status === "completed" ? "report_completed" : "job_failed",
    );
    if (status === "completed") {
      await RankTrackingRepository.updateConfig(
        input.config.id,
        input.projectId,
        {
          lastCheckedAt: completedAt,
          lastSkipReason: null,
        },
      );
    }
  } catch (error) {
    console.error("Vercel rank check failed:", error);
    await RankTrackingRepository.updateRun(input.runId, {
      status: "failed",
      errorMessage:
        error instanceof Error ? error.message : "Rank check failed.",
      completedAt: new Date().toISOString(),
    });
  }
}
