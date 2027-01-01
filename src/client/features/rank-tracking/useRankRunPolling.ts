import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getLatestRankRun } from "@/serverFunctions/rank-tracking";

export function useRankRunPolling(projectId: string, configId: string) {
  const queryClient = useQueryClient();
  const lastRefresh = useRef<string | null>(null);
  const query = useQuery({
    queryKey: ["rankTrackingLatestRun", projectId, configId],
    queryFn: () => getLatestRankRun({ data: { projectId, configId } }),
    refetchInterval: (poll) => {
      const status = poll.state.data?.status;
      return status === "running" || status === "pending" ? 3000 : false;
    },
  });
  const run = query.data;
  // A short run can finish before the first poll. Its ID is sufficient to
  // refresh the views even if this observer never saw the active state.
  useEffect(() => {
    if (
      !run ||
      (run.status !== "partial" &&
        run.status !== "completed" &&
        run.status !== "failed")
    )
      return;
    const token = JSON.stringify([projectId, configId, run.id, run.status]);
    if (lastRefresh.current === token) return;
    lastRefresh.current = token;
    for (const prefix of [
      "rankTrackingResults",
      "rankPositionMatrix",
      "rankConfigTrend",
      "rankKeywordHistory",
    ]) {
      void queryClient.invalidateQueries({
        queryKey: [prefix, projectId, configId],
      });
    }
    void queryClient.invalidateQueries({
      queryKey: ["rankTrackingConfigSummaries", projectId],
    });
    void queryClient.invalidateQueries({
      queryKey: ["rankTrackingConfigs", projectId],
    });
  }, [run, projectId, configId, queryClient]);
  return query;
}
