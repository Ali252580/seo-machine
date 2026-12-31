import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { organizationContextQueryOptions } from "@/client/features/team/organizationQueries";
import { useSession } from "@/lib/auth-client";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getBillingAccount } from "@/serverFunctions/billing";

const billingAccountQueryOptions = (userId?: string, organizationId?: string) =>
  queryOptions({
    queryKey: ["billing-account", userId, organizationId],
    enabled: !isHostedClientAuthMode() || (!!userId && !!organizationId),
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: 1,
    queryFn: ({ signal }) =>
      getBillingAccount({
        data: { organizationId },
        signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
      }),
    staleTime: 15_000,
    refetchInterval: (query) => (query.state.data?.reserved ? 30000 : false),
  });

export function useBillingAccount() {
  const { data: session } = useSession();
  const org = useQuery({
    ...organizationContextQueryOptions(),
    enabled: isHostedClientAuthMode() && !!session?.user.id,
  });
  return useQuery(
    billingAccountQueryOptions(
      session?.user.id,
      org.data?.organizationId ?? undefined,
    ),
  );
}
