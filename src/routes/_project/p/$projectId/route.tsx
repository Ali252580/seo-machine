import { LoadingStatus } from "@/client/components/LoadingStatus";
import { ClickCostRate } from "@/client/components/ClickCost";
import { useBillingAccount } from "@/client/features/billing/useBillingAccount";
import { ProjectPageNames } from "@/client/components/table/ProjectPageNames";
import {
  Link,
  Outlet,
  createFileRoute,
  useMatch,
  useNavigate,
} from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { setLastProjectId } from "@/client/lib/active-project";
import { projectLandingKey } from "@/client/lib/project-query";
import { useHostedAuthRouteGuard } from "@/client/features/auth/useHostedAuthRouteGuard";
import { FreePlanBanner } from "@/client/features/billing/FreePlanBanner";
import { useOnboardingRedirect } from "@/client/features/onboarding/useOnboardingRedirect";
import { getErrorCode } from "@/client/lib/error-messages";
import { AuthenticatedAppLayout } from "@/client/layout/AppShell";
import { signOutAndRedirect, useSession } from "@/lib/auth-client";
import {
  getCurrentAuthRedirectFromHref,
  getSignInSearch,
} from "@/lib/auth-redirect";
import {
  getProjectAccess,
  type getProjectLanding,
  rememberProject,
} from "@/serverFunctions/projects";
import { SUBSCRIBE_ROUTE } from "@/shared/billing";

export const Route = createFileRoute("/_project/p/$projectId")({
  // Everything under this subtree fetches its data client-side with
  // react-query, so SSR would only render empty chrome.
  ssr: false,
  component: ProjectLayout,
});

function ProjectLayout() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate();
  const authGate = useHostedAuthRouteGuard();
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const access = useQuery({
    queryKey: ["projectAccess", projectId, userId],
    queryFn: () => getProjectAccess({ data: { projectId } }),
    enabled: authGate.canRenderAuthenticatedContent,
    retry: false,
    staleTime: Infinity,
  });
  const errorCode = getErrorCode(access.error);
  useOnboardingRedirect(access.isSuccess);

  useEffect(() => {
    if (errorCode === "UNAUTHENTICATED") {
      void navigate({
        to: "/sign-in",
        search: getSignInSearch(
          getCurrentAuthRedirectFromHref(window.location.href),
        ),
        replace: true,
      });
    } else if (errorCode === "PAYMENT_REQUIRED") {
      void navigate({ href: SUBSCRIBE_ROUTE, replace: true });
    }
  }, [errorCode, navigate]);

  // Remember this as the last-visited project for the landing redirect.
  // Settings and its sub-pages are excluded: editing another project's
  // settings is administration, not a context switch, so it shouldn't change
  // which project the app opens next time. (An explicit choice still counts:
  // the switcher and project creation set it themselves, settings page or not.)
  const isSettingsPage =
    useMatch({
      from: "/_project/p/$projectId/settings",
      shouldThrow: false,
      select: () => true,
    }) ?? false;
  const { mutate: saveProject } = useMutation({
    scope: { id: "remember-account-project" },
    mutationFn: ({ id }: { id: string; userId: string }) =>
      rememberProject({ data: { projectId: id } }),
    onSuccess: (_, selection) => {
      queryClient.setQueryData<Awaited<ReturnType<typeof getProjectLanding>>>(
        projectLandingKey(selection.userId),
        (current) =>
          current ? { ...current, savedProjectId: selection.id } : undefined,
      );
    },
  });
  useEffect(() => {
    if (!access.isSuccess || isSettingsPage) return;
    setLastProjectId(projectId);
    if (authGate.isHostedMode && userId) {
      saveProject({ id: projectId, userId });
    }
  }, [
    access.isSuccess,
    authGate.isHostedMode,
    isSettingsPage,
    projectId,
    saveProject,
    userId,
  ]);

  if (
    !authGate.canRenderAuthenticatedContent ||
    errorCode === "UNAUTHENTICATED" ||
    errorCode === "PAYMENT_REQUIRED"
  ) {
    return null;
  }

  if (access.isError) {
    const unavailable = errorCode === "NOT_FOUND" || errorCode === "FORBIDDEN";

    return (
      <main className="mx-auto max-w-xl space-y-4 p-6 pt-16">
        <h1 className="text-xl font-semibold">
          {unavailable
            ? "این پروژه در حساب یا فضای کاری فعلی باز نمی‌شود"
            : "بررسی دسترسی به پروژه ناموفق بود"}
        </h1>
        {session?.user?.email && (
          <p className="text-sm text-base-content/70">
            حساب فعلی <bdi data-ph-mask>{session.user.email}</bdi>
          </p>
        )}
        {unavailable && (
          <p className="text-sm text-base-content/70">
            اگر پروژه را با حساب دیگری ساخته‌اید، با همان ایمیل وارد شوید. برای
            انتخاب فضای کاری دیگر، از منوی حساب در صفحهٔ پروژه‌ها استفاده کنید.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Link to="/projects" className="btn btn-primary">
            پروژه‌های من
          </Link>
          {unavailable && authGate.isHostedMode && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={signOutAndRedirect}
            >
              ورود با حساب دیگر
            </button>
          )}
          {!unavailable && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void access.refetch()}
            >
              تلاش دوباره
            </button>
          )}
        </div>
      </main>
    );
  }

  if (access.isPending) {
    return (
      <div className="flex justify-center p-8 text-sm">
        <LoadingStatus>در حال بررسی دسترسی به پروژه</LoadingStatus>
      </div>
    );
  }

  return (
    <AuthenticatedAppLayout
      // Reset forms, selections and pending result state when switching sites.
      key={projectId}
      projectId={projectId}
      banner={authGate.isHostedMode ? <FreePlanBanner /> : undefined}
    >
      <ProjectPageNames projectId={projectId}>
        <ProjectOutlet />
      </ProjectPageNames>
    </AuthenticatedAppLayout>
  );
}

function ProjectOutlet() {
  const account = useBillingAccount();
  const rate = account.data?.walletRialsPerDollar;
  return (
    <ClickCostRate.Provider
      value={rate && rate > 0 && Number.isFinite(rate) ? rate : null}
    >
      <Outlet />
    </ClickCostRate.Provider>
  );
}
