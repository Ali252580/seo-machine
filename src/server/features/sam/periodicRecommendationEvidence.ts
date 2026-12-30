import type { Origin } from "./auditValidity";
import { technicalActions, type AuditRun } from "./auditActions";
import { searchPageAction } from "@/shared/searchPageAction";
import { GscService } from "@/server/features/gsc/services/GscService";
import { sort } from "remeda";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import { SearchOpportunityService } from "@/server/features/ga4/services/SearchOpportunityService";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { getLatestResults } from "@/server/features/rank-tracking/services/rankTrackingResults";
import {
  getOrganicLandingPages,
  type OrganicLandingPage,
} from "./organicLandingPages";
import {
  queryKey,
  summarizeRival,
  type CompetitionRow,
} from "@/server/features/rank-tracking/services/competition";

export type RecommendationCandidate = {
  id: string;
  auditId?: string;
  auditType?: string;
  origin?: Origin;
  skill: "keyword-research" | "seo-audit" | "seo-coach";
  title: string;
  action: string;
  evidence: string;
  page: string | null;
};

type GscRow = {
  query: string;
  page: string;
  impressions: number;
  clicks: number;
  position: number;
  ctr: number;
};

type JoinedRow = {
  hasAnalytics?: boolean;
  page: string;
  impressions: number;
  clicks: number;
  position: number;
  score: number | null;
  engagementRate?: number;
  sessions: number;
  keyEvents: number;
};

type RankRow = {
  keyword: string;
  page: string | null;
  current: number | null;
  previous: number | null;
};

export type RecommendationEvidence = {
  sources: { gsc: string; ga4: string; rank: string; audit?: string };
  audit?: AuditRun;
  gscRows: GscRow[];
  joinedRows: JoinedRow[];
  rankRows: RankRow[];
  rivals?: CompetitionRow[];
  organicLandingPages?: OrganicLandingPage[];
};

function normalizedPage(page: string): string {
  try {
    const url = new URL(page);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}`;
  } catch {
    return page;
  }
}

/** Only stored first-party observations enter the suggestion shortlist. */
export function buildRecommendationCandidates(
  evidence: RecommendationEvidence,
): RecommendationCandidate[] {
  const candidates = technicalActions(evidence);
  const coveredPages = new Set(
    candidates.map((item) => normalizedPage(item.page!)),
  );
  // Never send an unreachable page for rewriting, even outside the two displayed audit tasks.
  for (const finding of evidence.audit?.findings ?? []) {
    if (
      ["server-error", "broken-page", "redirect-loop", "noindex-page"].includes(
        finding.type,
      )
    )
      coveredPages.add(normalizedPage(finding.url));
  }
  const rivalLimit = candidates.length + 2;

  for (const row of evidence.rivals ?? []) {
    if (!row.ahead || !row.hit) continue;
    const match = evidence.gscRows.find(
      (g) =>
        queryKey(g.query) === queryKey(row.keyword) &&
        (!row.ownUrl || normalizedPage(g.page) === normalizedPage(row.ownUrl)),
    );
    if (!match?.impressions) continue;
    const page = normalizedPage(match.page);
    if (coveredPages.has(page)) continue;
    coveredPages.add(page);
    candidates.push({
      id: "competition:" + page,
      skill: "seo-coach",
      title:
        (row.overtook ? "سبقت رقیب برای «" : "فرصت رقابت برای «") +
        row.keyword +
        "»",
      action:
        "پاسخ ابتدای صفحه و زیرعنوان‌ها را با صفحهٔ رقیب مقایسه کنید. پاسخ جاافتاده را تکمیل و تغییر کلیک و رتبه را بسنجید. علت رشد یا رپورتاژ بدون مدرک مشخص نیست.",
      evidence:
        summarizeRival(row) +
        " · سرچ کنسول صفحه در ۲۸ روز، همهٔ دستگاه‌ها، " +
        match.clicks +
        " کلیک و " +
        match.impressions +
        " نمایش",
      page: match.page,
    });
    if (candidates.length === rivalLimit) break;
  }
  const organicLimit = candidates.length + 2;

  for (const row of evidence.organicLandingPages ?? []) {
    const lostKeyEvents =
      row.sessions >= 50 &&
      row.previousSessions >= 50 &&
      row.previousKeyEvents >= 5 &&
      row.previousKeyEventRate > 0 &&
      row.keyEventRate <= row.previousKeyEventRate * 0.6;
    const lostTraffic =
      row.previousSessions >= 50 && row.sessions <= row.previousSessions * 0.7;
    if (!lostKeyEvents && !lostTraffic) continue;
    const page = normalizedPage(row.page);
    if (coveredPages.has(page)) continue;
    coveredPages.add(page);
    candidates.push({
      id: `ga4:${page}`,
      skill: "seo-audit",
      title: lostKeyEvents
        ? "بررسی افت نرخ رویداد کلیدی صفحه"
        : "بررسی افت ورودی ارگانیک صفحه",
      action: lostKeyEvents
        ? "ابتدا ثبت رویدادهای کلیدی این صفحه را آزمایش کنید. سپس دکمهٔ تماس، فرم و مسیر انجام اقدام را بررسی کنید."
        : "افت نشست را با کلیک و نمایش همین صفحه در سرچ کنسول مقایسه کنید و تغییرات صفحه و اندازه‌گیری را بررسی کنید.",
      evidence: `GA4، جست‌وجوی ارگانیک، دورهٔ جاری و قبلی (${row.ranges}): نشست ${row.sessions} در برابر ${row.previousSessions}، نرخ تعامل ${(row.engagementRate * 100).toFixed(1)}٪ در برابر ${(row.previousEngagementRate * 100).toFixed(1)}٪، نرخ نشست دارای رویداد کلیدی ${(row.keyEventRate * 100).toFixed(1)}٪ در برابر ${(row.previousKeyEventRate * 100).toFixed(1)}٪.`,
      page: row.page,
    });
    if (candidates.length >= organicLimit) break;
  }

  for (const row of sort(
    evidence.joinedRows.filter(
      (item) => item.score !== null && item.impressions >= 30,
    ),
    (a, b) => (b.score ?? 0) - (a.score ?? 0),
  ).slice(0, 4)) {
    const page = normalizedPage(row.page);
    if (coveredPages.has(page)) continue;
    coveredPages.add(page);
    candidates.push({
      id: `joined:${page}`,
      skill: "seo-audit",
      title: "بهبود صفحهٔ دارای فرصت رشد",
      action: searchPageAction(row),
      evidence: `GSC: ${row.impressions} نمایش، ${row.clicks} کلیک، میانگین رتبه ${row.position.toFixed(1)}؛ GA4: ${row.sessions} نشست ارگانیک، ${row.keyEvents} رویداد کلیدی؛ امتیاز فرصت ${row.score}.`,
      page: row.page,
    });
  }

  for (const row of sort(
    evidence.gscRows.filter(
      (item) =>
        item.impressions >= 30 && item.position >= 4 && item.position <= 20,
    ),
    (a, b) => b.impressions - a.impressions,
  ).slice(0, 8)) {
    const page = normalizedPage(row.page);
    if (coveredPages.has(page)) continue;
    coveredPages.add(page);
    candidates.push({
      id: `gsc:${row.query}:${page}`,
      skill: "keyword-research",
      title: `فرصت بهبود برای «${row.query}»`,
      action:
        "صفحهٔ موجود را با نیاز جست‌وجوگر تطبیق دهید؛ پیش از ساخت صفحهٔ تازه، هم‌پوشانی محتوا را بررسی کنید.",
      evidence: `GSC در ۲۸ روز: ${row.impressions} نمایش، ${row.clicks} کلیک، میانگین رتبه ${row.position.toFixed(1)}، CTR ${(row.ctr * 100).toFixed(1)}٪.`,
      page: row.page,
    });
  }

  for (const row of sort(
    evidence.rankRows.filter(
      (item) =>
        item.previous !== null &&
        item.previous <= 20 &&
        (item.current === null || item.current - item.previous >= 3),
    ),
    (a, b) =>
      (b.current ?? 101) -
      (b.previous ?? 0) -
      ((a.current ?? 101) - (a.previous ?? 0)),
  ).slice(0, 4)) {
    if (row.page && coveredPages.has(normalizedPage(row.page))) continue;
    candidates.push({
      id: `rank:${row.keyword}:${normalizedPage(row.page ?? "")}`,
      skill: "seo-audit",
      title: `بررسی افت رتبهٔ «${row.keyword}»`,
      action:
        "تغییرات صفحه و نتایج جست‌وجو را بررسی کنید؛ افت رتبه به‌تنهایی دلیل ساخت مقالهٔ تازه نیست.",
      evidence: `رتبهٔ قبلی ${row.previous}؛ رتبهٔ فعلی ${row.current ?? "خارج از نتایج ثبت‌شده"}.`,
      page: row.page,
    });
  }

  return candidates.slice(0, 10);
}

export async function collectRecommendationEvidence(
  projectId: string,
): Promise<RecommendationEvidence> {
  const [gsc, ga4, configs, auditResult] = await Promise.allSettled([
    GscService.getPerformance({
      projectId,
      dimensions: ["query", "page"],
      dateRange: "last_28_days",
      rowLimit: 250,
      type: "web",
      dataState: "final",
    }),
    Ga4ConnectionRepository.getByProjectId(projectId),
    RankTrackingRepository.getConfigsForProject(projectId),
    import("../audit/services/auditEvidence").then(({ collectAuditEvidence }) =>
      collectAuditEvidence(projectId),
    ),
  ]);
  const ga4Connected = ga4.status === "fulfilled" && ga4.value !== null;
  const [joinedResult, organicReport, rivals] = await Promise.allSettled([
    gsc.status === "fulfilled" && ga4Connected
      ? SearchOpportunityService.getOpportunities({ projectId, limit: 20 })
      : null,
    ga4.status === "fulfilled" && ga4.value
      ? getOrganicLandingPages(projectId, ga4.value.propertyTimeZone)
      : null,
    gsc.status === "fulfilled" && gsc.value.siteUrl
      ? import("@/server/features/rank-tracking/services/competitionReport").then(
          ({ projectRivals }) =>
            projectRivals(projectId, { site: gsc.value.siteUrl }),
        )
      : [],
  ]);
  const rankConfigs = configs.status === "fulfilled" ? configs.value : [];
  const rankResults = await Promise.allSettled(
    rankConfigs
      .slice(0, 3)
      .map((config) => getLatestResults(config.id, projectId, "7d")),
  );
  const recentRankRows = rankResults.flatMap((result) => {
    if (result.status !== "fulfilled" || !result.value.run?.lastCheckedAt)
      return [];
    if (
      Date.now() - new Date(result.value.run.lastCheckedAt).getTime() >
      30 * 24 * 60 * 60 * 1000
    )
      return [];
    return result.value.rows.map((row) => {
      const device = row.desktop.position !== null ? row.desktop : row.mobile;
      return {
        keyword: row.keyword,
        page: device.rankingUrl,
        current: device.position,
        previous: device.previousPosition,
      };
    });
  });

  return {
    ...(rivals.status === "fulfilled" && rivals.value.length
      ? { rivals: rivals.value }
      : {}),
    ...(auditResult.status === "fulfilled" &&
    auditResult.value.status === "connected"
      ? { audit: auditResult.value.run }
      : {}),
    sources: {
      audit:
        auditResult.status === "fulfilled"
          ? auditResult.value.status
          : "unavailable",
      gsc:
        gsc.status === "fulfilled"
          ? gsc.value.rows.length > 0
            ? "connected"
            : "empty"
          : gsc.reason instanceof GscNotConnectedError
            ? "not_connected"
            : "unavailable",
      ga4:
        ga4.status === "rejected"
          ? "unavailable"
          : !ga4Connected
            ? "not_connected"
            : (organicReport.status === "fulfilled" &&
                  organicReport.value?.status === "connected") ||
                (joinedResult.status === "fulfilled" &&
                  joinedResult.value?.rows.some((row) => row.ga4))
              ? "connected"
              : organicReport.status === "fulfilled"
                ? (organicReport.value?.status ?? "empty")
                : "unavailable",
      rank:
        configs.status === "rejected"
          ? "unavailable"
          : rankConfigs.length === 0
            ? "not_configured"
            : recentRankRows.length > 0
              ? "connected"
              : "empty",
    },
    gscRows:
      gsc.status === "fulfilled"
        ? gsc.value.rows.map((row) => ({
            query: row.keys?.[0] ?? "",
            page: row.keys?.[1] ?? "",
            impressions: row.impressions,
            clicks: row.clicks,
            position: row.position,
            ctr: row.ctr,
          }))
        : [],
    joinedRows:
      joinedResult.status === "fulfilled" && joinedResult.value
        ? joinedResult.value.rows.map((row) => ({
            page: row.page,
            impressions: row.impressions,
            clicks: row.clicks,
            position: row.position,
            score: row.score,
            hasAnalytics: !!row.ga4,
            sessions: row.ga4?.sessions ?? 0,
            engagementRate: row.ga4?.engagementRate,
            keyEvents: row.ga4?.keyEvents ?? 0,
          }))
        : [],
    rankRows: recentRankRows,
    organicLandingPages:
      organicReport.status === "fulfilled"
        ? organicReport.value?.rows
        : undefined,
  };
}
