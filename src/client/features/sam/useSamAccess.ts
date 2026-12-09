import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSamAccessSetupStatus } from "@/serverFunctions/samAccess";

type SamAccess = {
  isChecking: boolean;
  showSetupGate: boolean;
  reason: "missing_key" | "missing_database" | null;
  runtime: "vercel" | "cloudflare" | null;
  isRefetching: boolean;
  onRetry: () => void;
};

export function useSamAccess(projectId: string): SamAccess {
  const { data, isPending, isRefetching, refetch } = useQuery({
    queryKey: ["samAccessStatus", projectId],
    queryFn: () => getSamAccessSetupStatus({ data: { projectId } }),
    refetchOnWindowFocus: false,
    staleTime: 60 * 1000,
  });

  const onRetry = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    isChecking: isPending,
    showSetupGate: !isPending && !(data?.enabled ?? false),
    reason: data?.reason ?? null,
    runtime: data?.runtime ?? null,
    isRefetching,
    onRetry,
  };
}
