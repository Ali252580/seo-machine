import { ProjectPath } from "./ProjectPath";
import { DashboardToday } from "./DashboardToday";
import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { SearchAlerts } from "@/client/features/search-performance/SearchAlerts";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardOnboarding } from "./DashboardOnboarding";
import {
  AuditHealthCard,
  BacklinkPulseCard,
  GscCard,
} from "@/client/features/dashboard/DashboardCards";
import { Ga4Card } from "@/client/features/dashboard/Ga4Card";
import { Link } from "@tanstack/react-router";
import { CircleCheck, CircleMinus, ArrowLeft } from "lucide-react";
import { WorkspaceMergeBanner } from "@/client/features/dashboard/WorkspaceMergeBanner";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getDashboardActivation,
  getDashboardOverview,
  refreshDashboardBacklinkSnapshot,
} from "@/serverFunctions/dashboard";

export function DashboardPage({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();

  const activationQuery = useQuery({
    queryKey: ["dashboardActivation", projectId],
    queryFn: () => getDashboardActivation({ data: { projectId } }),
  });
  const overviewQuery = useQuery({
    queryKey: ["dashboardOverview", projectId],
    queryFn: () => getDashboardOverview({ data: { projectId } }),
  });

  const activation = activationQuery.data;
  const overview = overviewQuery.data;

  const refreshMutation = useMutation({
    mutationFn: () => refreshDashboardBacklinkSnapshot({ data: { projectId } }),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: ["dashboardOverview", projectId],
      }),
  });

  if (activationQuery.isError) {
    return (
      <div className="px-4 py-4 md:px-6">
        <div className="alert alert-error" role="alert">
          {getStandardErrorMessage(activationQuery.error)}
          <button
            type="button"
            className="btn btn-sm"
            disabled={activationQuery.isFetching}
            onClick={() => void activationQuery.refetch()}
          >
            تلاش دوباره
          </button>
        </div>
      </div>
    );
  }

  // Wait for the overview too: rendering cards from `overview === undefined`
  // flashes their empty states (and reshuffles the data-first sort) once the
  // real data lands. An overview error falls through so the page still loads.
  if (!activation || overviewQuery.isPending) {
    return (
      <div
        className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 md:px-6"
        aria-busy
      >
        <div className="skeleton h-24" />
        <div className="skeleton h-36" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="skeleton h-44" />
          <div className="skeleton h-44" />
        </div>
      </div>
    );
  }

  const showBacklinks = activation.domain !== null;
  const gscConnected = activation.gsc.connected;
  const ga4Connected = activation.ga4.connected;

  const cards = [
    ...(gscConnected
      ? [
          {
            key: "gsc",
            hasData: true,
            node: (
              <GscCard
                key={projectId}
                projectId={projectId}
                connected
                initial={activation.locationCode === 2364 ? "irn" : "ALL"}
              />
            ),
          },
        ]
      : []),
    ...(ga4Connected || !activation.ga4.cardDismissedAt
      ? [
          {
            key: "ga4",
            hasData: ga4Connected,
            node: <Ga4Card projectId={projectId} connected={ga4Connected} />,
          },
        ]
      : []),
    ...(overview
      ? [
          {
            key: "audit",
            hasData: overview?.audit != null,
            node: (
              <AuditHealthCard
                projectId={projectId}
                audit={overview?.audit ?? null}
              />
            ),
          },
        ]
      : []),
    ...(showBacklinks && overview
      ? [
          {
            key: "backlinks",
            hasData: overview?.backlinks != null || refreshMutation.isPending,
            node: (
              <BacklinkPulseCard
                projectId={projectId}
                backlinks={overview?.backlinks ?? null}
                refreshing={refreshMutation.isPending}
                onRefresh={() => refreshMutation.mutate()}
                refreshError={
                  refreshMutation.error
                    ? getStandardErrorMessage(refreshMutation.error)
                    : null
                }
              />
            ),
          },
        ]
      : []),
  ];

  const dataCards = cards.filter((card) => card.hasData);
  const setupCards = cards.filter((card) => !card.hasData);

  return (
    <div className="px-4 py-4 pb-24 md:px-6 md:pb-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4">
        <WorkspaceTitle
          kind="dashboard"
          title="داشبورد"
          detail={<bdi dir="auto">{activation.domain ?? "دامنه ثبت نشده"}</bdi>}
        >
          <Link
            to="/p/$projectId/settings/integrations"
            params={{ projectId }}
            className="flex flex-wrap gap-3 items-center min-h-11 rounded-xl bg-base-200/60 px-3 py-2 text-xs hover:bg-primary/10 focus-visible:outline-primary"
            title="مدیریت اتصال‌های گوگل"
          >
            {(
              [
                ["سرچ کنسول", gscConnected],
                ["آنالیتیکس", ga4Connected],
              ] as const
            ).map(([label, connected]) => {
              const Icon = connected ? CircleCheck : CircleMinus;
              return (
                <span key={label} className="flex items-center gap-1.5">
                  <Icon
                    size={16}
                    aria-hidden
                    className={
                      connected
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-base-content/60"
                    }
                  />
                  {label} · {connected ? "متصل" : "متصل نیست"}
                </span>
              );
            })}
            <ArrowLeft size={16} className="text-primary ms-auto" aria-hidden />
          </Link>
        </WorkspaceTitle>
        <ProjectPath
          projectId={projectId}
          domain={activation.domain}
          connected={gscConnected}
          audit={overview?.audit}
        />
        <DashboardToday projectId={projectId} />
        {gscConnected && <SearchAlerts projectId={projectId} compact />}
        <WorkspaceMergeBanner />

        {overviewQuery.isError && (
          <div role="alert" className="alert alert-warning">
            <span>دریافت وضعیت ممیزی و بک‌لینک‌های پروژه انجام نشد.</span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={overviewQuery.isFetching}
              onClick={() => void overviewQuery.refetch()}
            >
              دریافت دوباره
            </button>
          </div>
        )}

        {dataCards.length > 0 ? (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {dataCards.map((card) => (
              <div key={card.key}>{card.node}</div>
            ))}
          </div>
        ) : null}

        <DashboardOnboarding
          key={projectId}
          projectId={projectId}
          activation={activation}
        />

        {setupCards.length > 0 ? (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {setupCards.map((card) => (
              <div key={card.key}>{card.node}</div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
