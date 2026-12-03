import { PublicHomePage } from "@/client/features/home/PublicHomePage";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getProjectLanding } from "@/serverFunctions/projects";
import {
  clearLastProjectId,
  getLastProjectId,
} from "@/client/lib/active-project";
import {
  projectLandingKey,
  selectLandingProjectId,
} from "@/client/lib/project-query";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { AuthConfigErrorCard } from "@/client/components/AuthConfigErrorCard";
import { UnauthenticatedErrorCard } from "@/client/components/UnauthenticatedErrorCard";
import { SUBSCRIBE_ROUTE } from "@/shared/billing";
import { useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export const Route = createFileRoute("/_app/")({
  head: () => ({
    meta: [
      { title: "OpenSEO | پلتفرم تحلیل و مدیریت سئو" },
      {
        name: "description",
        content:
          "OpenSEO پلتفرم تحقیق کلمات کلیدی، ردیابی رتبه، بررسی فنی سایت و تحلیل داده‌های Search Console و Google Analytics است.",
      },
    ],
  }),
  component: IndexRedirect,
});

function IndexRedirect() {
  const navigate = useNavigate();
  const hosted = isHostedClientAuthMode();
  const { data: session, isPending: isSessionPending } = useSession();

  const { data, error, isError, refetch } = useQuery({
    queryKey: projectLandingKey(session?.user?.id),
    queryFn: () => getProjectLanding(),
    enabled: !hosted || Boolean(session?.user?.id),
    retry: false,
  });

  useEffect(() => {
    if (!data) return;
    const lastProjectId = getLastProjectId();
    const projectId = selectLandingProjectId(
      data.projects,
      data.savedProjectId,
      lastProjectId,
    );
    if (!projectId) return;

    if (
      lastProjectId &&
      !data.projects.some(({ id }) => id === lastProjectId)
    ) {
      clearLastProjectId();
    }

    void navigate({
      to: "/p/$projectId",
      params: { projectId },
    });
  }, [data, navigate]);

  useEffect(() => {
    if (getErrorCode(error) !== "PAYMENT_REQUIRED") {
      return;
    }

    void navigate({ href: SUBSCRIBE_ROUTE });
  }, [error, navigate]);

  if (hosted && !session?.user?.id) {
    return isSessionPending ? null : <PublicHomePage />;
  }

  if (isError) {
    const errorCode = getErrorCode(error);

    if (errorCode === "AUTH_CONFIG_MISSING") {
      return (
        <div className="flex items-center justify-center h-full p-4">
          <AuthConfigErrorCard
            message={getStandardErrorMessage(
              error,
              "خطای غیرمنتظره رخ داد. گزارش‌های سرور را بررسی کنید.",
            )}
            onRetry={() => {
              void refetch();
            }}
          />
        </div>
      );
    }

    if (errorCode === "UNAUTHENTICATED") {
      return (
        <div className="flex items-center justify-center h-full p-4">
          <UnauthenticatedErrorCard
            message="برای دسترسی به سازمان خود در OpenSEO وارد شوید."
            onRetry={() => {
              void refetch();
            }}
          />
        </div>
      );
    }

    if (errorCode === "PAYMENT_REQUIRED") {
      return (
        <div className="flex items-center justify-center h-full p-4">
          <div className="flex flex-col items-center gap-3 max-w-xl text-center">
            <p className="text-base-content/80">
              در حال انتقال به صفحهٔ صورت‌حساب برای فعال‌سازی اشتراک
              میزبانی‌شده.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center h-full p-4">
        <div className="flex flex-col items-center gap-3 max-w-xl">
          <p className="text-error text-center">
            {getStandardErrorMessage(
              error,
              "خطای غیرمنتظره رخ داد. گزارش‌های سرور را بررسی کنید.",
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center h-full">
      <span className="loading loading-spinner loading-md" />
    </div>
  );
}

