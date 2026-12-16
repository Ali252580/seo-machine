import { GscService } from "@/server/features/gsc/services/GscService";

export async function loadLinkRanking(projectId: string) {
  try {
    if (!(await GscService.getConnection(projectId)))
      return { status: "not_connected" as const, rows: [] };
    const [result, terms] = await Promise.all([
      GscService.getPerformance({
        projectId,
        dateRange: "last_28_days",
        dimensions: ["page"],
        rowLimit: 5000,
        type: "web",
        dataState: "final",
      }),
      GscService.getPerformance({
        projectId,
        dateRange: "last_28_days",
        dimensions: ["page", "query"],
        rowLimit: 5000,
        type: "web",
        dataState: "final",
      }).catch(() => null),
    ]);
    return {
      status: "connected" as const,
      rows: result.rows,
      queries: terms?.rows ?? [],
    };
  } catch {
    return { status: "unavailable" as const, rows: [] };
  }
}
