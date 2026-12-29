import { sort as sortCopy } from "remeda";
import { getDatabaseProvider } from "@/db/provider";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { RankTrackingRepository as repo } from "../repositories/RankTrackingRepository";
import { toSqliteTimestamp } from "../rankTrackingTimestamps";
import {
  checkedTime,
  compareCompetition,
  monthPeriods,
  queryKey,
  summarizeRival,
  type CompetitionRow,
} from "./competition";
import { hostOf, readRankSnapshot } from "./competitionSnapshot";
import {
  IRAN_LOCATION_CODE,
  rankTargetLabel,
} from "@/shared/keyword-locations";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";

type Periods = ReturnType<typeof monthPeriods>;
function cutoff(date: Date) {
  const before = new Date(+date - 1);
  return getDatabaseProvider() === "postgres"
    ? before.toISOString()
    : toSqliteTimestamp(before);
}

async function samples(
  config: RankTrackingConfig,
  periods: Periods,
  keyword?: string,
) {
  const active = await repo.getKeywordsForConfig(config.id);
  const ids = new Set(
    active
      .filter((k) => !keyword || queryKey(k.keyword) === queryKey(keyword))
      .map((k) => k.id),
  );
  if (!ids.size) return [];
  const [now, previous] = await Promise.all([
    repo.getSnapshotsBeforeDate(config.id, cutoff(periods.end)),
    repo.getSnapshotsBeforeDate(config.id, cutoff(periods.current)),
  ]);
  return [...now, ...previous].filter(
    (s) =>
      ids.has(s.trackingKeywordId) &&
      (config.devices === "both" || config.devices === s.device),
  );
}

async function observations(
  config: RankTrackingConfig,
  domains: string[],
  periods: Periods,
  keyword?: string,
) {
  if (!domains.length) return [];
  return compareCompetition(
    config,
    domains,
    await samples(config, periods, keyword),
    periods,
  );
}

export async function projectRivals(
  projectId: string,
  options: {
    keyword?: string;
    iranOnly?: boolean;
    site?: string;
    now?: Date;
  } = {},
) {
  const rivals = await ProjectContextRepository.listCompetitors(projectId);
  if (!rivals.length) return [];
  const configs = await repo.getConfigsForProject(projectId);
  const periods = monthPeriods(options.now);
  const site = options.site && hostOf(options.site.replace(/^sc-domain:/, ""));
  const rows: CompetitionRow[] = [];
  for (const config of configs) {
    if (options.iranOnly && config.locationCode !== IRAN_LOCATION_CODE)
      continue;
    if (site && hostOf(config.domain) !== site) continue;
    const domains = rivals.map((r) => r.domain);
    const recent = await observations(
      config,
      domains,
      periods,
      options.keyword,
    );
    if (recent.length || options.now) rows.push(...recent);
    else {
      // The first weekly check of a new month may still be pending.
      const lastMonth = await observations(
        config,
        domains,
        monthPeriods(new Date(), 1),
        options.keyword,
      );
      rows.push(
        ...lastMonth.filter(
          (row) => Date.now() - Date.parse(row.checkedAt) < 14 * 86400000,
        ),
      );
    }
  }
  return sortCopy(
    rows,
    (a, b) =>
      Number(b.overtook) - Number(a.overtook) ||
      Number(b.ahead) - Number(a.ahead),
  );
}

export async function articleRivals(
  projectId: string,
  keyword: string,
  site?: string,
) {
  const rows = await projectRivals(projectId, { keyword, site });
  return rows
    .filter((row) => row.hit)
    .slice(0, 3)
    .map(summarizeRival);
}

const midnight = (date: string) => new Date(date + "T00:00:00+03:30");
export async function reportRankNotes(
  projectId: string,
  site: string,
  iranOnly: boolean,
  dates: {
    current: { startDate: string; endDate: string };
    previous: { startDate: string };
  },
  queryPages: GscSearchAnalyticsRow[],
) {
  const periods = {
    ...monthPeriods(),
    current: midnight(dates.current.startDate),
    previous: midnight(dates.previous.startDate),
    end: new Date(+midnight(dates.current.endDate) + 86400000),
  };
  const [configs, competitors] = await Promise.all([
    repo.getConfigsForProject(projectId),
    ProjectContextRepository.listCompetitors(projectId),
  ]);
  const notes: { priority: number; impressions: number; text: string }[] = [];
  const terms = new Map<string, GscSearchAnalyticsRow>();
  for (const item of queryPages) {
    const key = queryKey(item.keys?.[0] ?? "");
    if (key && (terms.get(key)?.impressions ?? -1) < item.impressions)
      terms.set(key, item);
  }
  for (const config of configs) {
    if (
      (iranOnly && config.locationCode !== IRAN_LOCATION_CODE) ||
      hostOf(config.domain) !== hostOf(site.replace(/^sc-domain:/, ""))
    )
      continue;
    const rows = await samples(config, periods);
    const rivals = compareCompetition(
      config,
      competitors.map((c) => c.domain),
      rows,
      periods,
    );
    const seen = new Set<string>();
    for (const sample of rows) {
      const term = terms.get(queryKey(sample.keyword));
      const id = sample.trackingKeywordId + "/" + sample.device;
      if (
        !term ||
        seen.has(id) ||
        !(checkedTime(sample.checkedAt) >= periods.current)
      )
        continue;
      seen.add(id);
      const rival = rivals.find(
        (r) =>
          r.keyword === sample.keyword && r.device === sample.device && r.hit,
      );
      const snapshot = readRankSnapshot(sample.serpFeatures, config);
      if (!snapshot) continue;
      const text = rival
        ? summarizeRival(rival)
        : [
            sample.keyword,
            rankTargetLabel(config),
            sample.device === "mobile" ? "موبایل" : "دسکتاپ",
            "رتبهٔ شما " + (sample.position?.toLocaleString("fa-IR") ?? "—"),
          ].join(" · ");
      notes.push({
        priority: rival?.overtook ? 2 : rival?.ahead ? 1 : 0,
        impressions: term.impressions,
        text:
          text +
          " · صفحه با بیشترین نمایش این عبارت در نمونهٔ سرچ کنسول، همهٔ دستگاه‌ها، " +
          term.clicks.toLocaleString("fa-IR") +
          " کلیک و " +
          term.impressions.toLocaleString("fa-IR") +
          " نمایش",
      });
    }
  }
  return sortCopy(
    notes,
    (a, b) => b.priority - a.priority || b.impressions - a.impressions,
  )
    .slice(0, 8)
    .map((n) => n.text);
}

function calendarDate(date: Date) {
  return new Date(+date + 210 * 60000).toISOString().slice(0, 10);
}

export async function competitionReport(
  projectId: string,
  config: RankTrackingConfig,
  offset: number,
) {
  const domains = (
    await ProjectContextRepository.listCompetitors(projectId)
  ).map((c) => c.domain);
  const periods = monthPeriods(new Date(), offset);
  const rows = await observations(config, domains, periods);
  const analytics = new Map<
    string,
    { clicks: number; impressions: number; position: number }
  >();
  let gsc =
    config.locationCode === IRAN_LOCATION_CODE ? "empty" : "not_applicable";
  if (rows.length && config.locationCode === IRAN_LOCATION_CODE) {
    try {
      const { GscService } =
        await import("@/server/features/gsc/services/GscService");
      const data = await GscService.getPerformance({
        projectId,
        dimensions: ["query", "device"],
        rowLimit: 1000,
        type: "web",
        dataState: "final",
        startDate: calendarDate(periods.current),
        endDate: calendarDate(new Date(+periods.end - 1)),
        filters: [
          { dimension: "country", operator: "equals", expression: "irn" },
        ],
      });
      if (
        hostOf(data.siteUrl.replace(/^sc-domain:/, "")) ===
        hostOf(config.domain)
      ) {
        data.rows.forEach((row) => {
          const [term, device] = row.keys ?? [];
          if (term && device)
            analytics.set(queryKey(term) + "/" + device.toLowerCase(), {
              clicks: row.clicks,
              impressions: row.impressions,
              position: row.position,
            });
        });
        gsc = analytics.size ? "connected" : "empty";
      } else gsc = "different_site";
    } catch {
      gsc = "unavailable";
    }
  }
  return {
    domains,
    month: periods.month,
    priorMonth: periods.priorMonth,
    gsc,
    rows: sortCopy(
      rows.map((row) => ({
        ...row,
        search: analytics.get(queryKey(row.keyword) + "/" + row.device) ?? null,
      })),
      (a, b) =>
        Number(b.overtook) - Number(a.overtook) ||
        Number(b.ahead) - Number(a.ahead) ||
        (b.search?.impressions ?? 0) - (a.search?.impressions ?? 0),
    ),
  };
}
