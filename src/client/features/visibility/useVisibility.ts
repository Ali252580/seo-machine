import { visibilityEnabled } from "@/serverFunctions/visibility";
import { useQuery } from "@tanstack/react-query";
export function useVisibility(
  projectId: string | null,
  accountId: string | undefined,
  blocked: readonly string[],
) {
  const av = useQuery({
    queryKey: ["visibility", accountId, projectId],
    enabled: !!projectId && !blocked.includes("ai-visibility"),
    queryFn: () => visibilityEnabled({ data: { projectId: projectId! } }),
    retry: false,
    staleTime: 60000,
    gcTime: 0,
  });
  return av.isSuccess && av.data;
}
