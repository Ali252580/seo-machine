import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { useSession } from "@/lib/auth-client";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getBillingAccount } from "@/serverFunctions/billing";

export const billingAccountQueryOptions = (userId?: string) =>
  queryOptions({
    queryKey: ["billing-account", userId],
    enabled: !isHostedClientAuthMode() || !!userId,
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: 1,
    queryFn: ({ signal }) =>
      getBillingAccount({
        signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
      }),
    staleTime: 15_000,
  });

export function useBillingAccount() {
  const { data: session } = useSession();
  return useQuery(billingAccountQueryOptions(session?.user.id));
}
