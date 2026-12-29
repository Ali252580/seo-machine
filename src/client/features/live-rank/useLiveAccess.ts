import { useQuery } from "@tanstack/react-query";
import { getLiveAccess } from "@/serverFunctions/liveRank";
import { useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export function useLiveAccess(active = true) {
  const { data: session } = useSession();
  const id = session?.user?.id;
  return useQuery({
    queryKey: ["live-rank-access", id],
    queryFn: () => getLiveAccess(),
    enabled: active && (!isHostedClientAuthMode() || !!id),
    retry: false,
    refetchInterval: 30000,
    staleTime: 5000,
  });
}
