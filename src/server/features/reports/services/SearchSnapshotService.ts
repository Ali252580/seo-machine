import {
  GscService,
  GscNotConnectedError,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import { ReportRepository } from "@/server/features/reports/repositories/ReportRepository";
import { ReportService } from "@/server/features/reports/services/ReportService";
import {
  buildSearchSnapshot,
  snapshotPeriods,
} from "@/server/features/reports/searchSnapshot";
import { AppError } from "@/server/lib/errors";

export async function saveSearchSnapshot(
  ctx: {
    projectId: string;
    userId: string;
    organizationId: string;
    blocked?: readonly string[];
  },
  days: 7 | 28,
  country: "all" | "irn" = "all",
) {
  const { projectId } = ctx;
  const periods = snapshotPeriods(days);
  const search = (
    range: typeof periods.current,
    dimensions: ("date" | "query" | "page")[],
    rowLimit: number,
  ) =>
    GscService.getPerformance({
      projectId,
      ...range,
      dimensions,
      rowLimit,
      type: "web",
      dataState: "final",
      ...(country === "irn"
        ? {
            filters: [
              {
                dimension: "country" as const,
                operator: "equals" as const,
                expression: country,
              },
            ],
          }
        : {}),
    });
  try {
    const [current, previous, queryPages] = await Promise.all([
      search(periods.current, ["date"], days),
      search(periods.previous, ["date"], days),
      search(periods.current, ["query", "page"], 1000),
    ]);
    if (
      current.siteUrl !== previous.siteUrl ||
      current.siteUrl !== queryPages.siteUrl
    )
      throw new AppError(
        "VALIDATION_ERROR",
        "سایت متصل حین ساخت گزارش تغییر کرد. دوباره تلاش کنید.",
      );
    const doc = buildSearchSnapshot({
      speed: ctx.blocked?.some((x) =>
        ["account", "audit", "recommendations"].includes(x),
      )
        ? null
        : await import("../../speed/summary")
            .then(({ projectSummary }) => projectSummary(projectId))
            .catch(() => null),
      rankNotes:
        await import("@/server/features/rank-tracking/services/competitionReport")
          .then(({ reportRankNotes }) =>
            reportRankNotes(
              projectId,
              current.siteUrl,
              country === "irn",
              periods,
              queryPages.rows,
            ),
          )
          .catch(() => []),
      site: current.siteUrl,
      country,
      periods,
      current: current.rows,
      previous: previous.rows,
      queryPages: queryPages.rows,
    });
    if (!doc) return { state: "empty" } as const;
    const source = `سایت: ${current.siteUrl}\n`;
    const existing = await ReportRepository.findReportByTitle(
      projectId,
      doc.title,
    );
    if (existing) {
      const saved = await ReportService.getReport(projectId, existing.id);
      if (
        saved.createdBy === "OpenSEO" &&
        saved.skill === "search-performance" &&
        saved.summary.startsWith(source)
      )
        return { state: "existing", reportId: saved.id } as const;
      throw new AppError(
        "VALIDATION_ERROR",
        "گزارشی با این عنوان در پروژه وجود دارد. گزارش قبلی را در فهرست بررسی کنید.",
      );
    }
    const saved = await ReportService.saveReport({
      ...doc,
      summary: source + doc.summary,
      projectId,
      organizationId: ctx.organizationId,
      createdByUserId: ctx.userId,
      createdBy: "OpenSEO",
      skill: "search-performance",
    });
    return { state: "created", reportId: saved.reportId } as const;
  } catch (error) {
    if (error instanceof GscNotConnectedError || isExpectedGrantFailure(error))
      return { state: "connect" } as const;
    throw error;
  }
}
