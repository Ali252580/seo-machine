import { Ga4ReportingService } from "@/server/features/ga4/services/Ga4ReportingService";
import { previousPeriod } from "@/server/features/ga4/services/Ga4ReportEnhancements";
import {
  ga4DateInTimeZone,
  shiftGa4Date,
} from "@/server/features/ga4/services/Ga4Dates";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq } from "drizzle-orm";

export type OrganicLandingPage = {
  page: string;
  sessions: number;
  previousSessions: number;
  engagementRate: number;
  previousEngagementRate: number;
  keyEventRate: number;
  previousKeyEventRate: number;
  previousKeyEvents: number;
  ranges: string;
};
const hostKey = (host: string) => host.toLowerCase().replace(/^www\./, "");
export async function getOrganicLandingPages(
  projectId: string,
  timeZone: string,
) {
  const [project] = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project?.domain) return { status: "empty", rows: [] };

  const domain = hostKey(
    new URL(
      project.domain.includes("://")
        ? project.domain
        : `https://${project.domain}`,
    ).hostname,
  );
  const input = {
    projectId,
    kind: "landing_pages",
    channel: "organic_search",
    limit: 250,
  } as const;
  const endDate = shiftGa4Date(ga4DateInTimeZone(new Date(), timeZone), -3);
  const currentRange = { startDate: shiftGa4Date(endDate, -27), endDate };
  const pastRange = previousPeriod(currentRange);
  const [current, previous] = await Promise.all([
    Ga4ReportingService.runReport({ ...input, ...currentRange }),
    Ga4ReportingService.runReport({ ...input, ...pastRange }),
  ]);
  if (
    current.reportMetadata.hasLimitedData ||
    previous.reportMetadata.hasLimitedData
  ) {
    return { status: "limited", rows: [] };
  }
  const pageOf = (row: (typeof current.rows)[number]) => {
    const host = row.hostName;
    const path = row.landingPage;
    return typeof host === "string" &&
      hostKey(host) === domain &&
      typeof path === "string" &&
      path.startsWith("/") &&
      !path.startsWith("//")
      ? `https://${host}${path}`
      : null;
  };
  const previousByPage = new Map(
    previous.rows.map((row) => [pageOf(row), row] as const),
  );
  const rows = current.rows.flatMap((row): OrganicLandingPage[] => {
    const page = pageOf(row);
    if (!page) return [];
    const prior = previousByPage.get(page);
    if (
      !prior ||
      typeof row.sessions !== "number" ||
      typeof prior.sessions !== "number" ||
      typeof row.engagementRate !== "number" ||
      typeof prior.engagementRate !== "number" ||
      typeof row.sessionKeyEventRate !== "number" ||
      typeof prior.sessionKeyEventRate !== "number" ||
      typeof prior.keyEvents !== "number"
    )
      return [];
    return [
      {
        page,
        sessions: row.sessions,
        previousSessions: prior.sessions,
        engagementRate: row.engagementRate,
        previousEngagementRate: prior.engagementRate,
        keyEventRate: row.sessionKeyEventRate,
        previousKeyEventRate: prior.sessionKeyEventRate,
        previousKeyEvents: prior.keyEvents,
        ranges: `${currentRange.startDate} تا ${currentRange.endDate} / ${pastRange.startDate} تا ${pastRange.endDate}`,
      },
    ];
  });
  return { status: rows.length ? "connected" : "empty", rows };
}
