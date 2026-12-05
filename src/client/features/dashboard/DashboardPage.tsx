import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardOnboarding } from "./DashboardOnboarding";
import {
  AuditHealthCard,
  BacklinkPulseCard,
  GscCard,
} from "@/client/features/dashboard/DashboardCards";
import { Ga4Card } from "@/client/features/dashboard/Ga4Card";
import { Link } from "@tanstack/react-router";
import { Activity, Globe2, Plug } from "lucide-react";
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

  // Visit-triggered backlink snapshot: fire once per page view when the
  // overview reports a missing or stale snapshot for a project with a domain.
  // The server re-checks freshness, so a stray double-fire costs nothing.
  const refreshMutation = useMutation({
    mutationFn: () => refreshDashboardBacklinkSnapshot({ data: { projectId } }),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: ["dashboardOverview", projectId],
      }),
  });
  const refreshFiredRef = useRef(false);
  const needsSnapshot =
    activation?.domain != null &&
    overview !== undefined &&
    (overview.backlinks === null || overview.backlinks.stale);
  useEffect(() => {
    if (!needsSnapshot || refreshFiredRef.current) return;
    refreshFiredRef.current = true;
    refreshMutation.mutate();
  }, [needsSnapshot, refreshMutation]);

  if (activationQuery.isError) {
    return (
      <div className="px-4 py-4 md:px-6 md:py-6">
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
        className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-4 md:px-6 md:py-6"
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
            node: <GscCard projectId={projectId} connected />,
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
              />
            ),
          },
        ]
      : []),
  ];
  const dataCards = cards.filter((card) => card.hasData);
  const setupCards = cards.filter((card) => !card.hasData);

  return (
    <div className="px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        <header className="grid gap-5 rounded-box border border-base-300 bg-base-200/40 p-5 sm:px-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Activity className="size-4" aria-hidden="true" />
              نمای کلی پروژه
            </p>
            <h1 className="mt-1 text-2xl font-bold leading-relaxed">داشبورد</h1>
            <p className="mt-1 text-sm leading-7 text-base-content/70">
              وضعیت اتصال‌ها، سلامت سایت و فرصت‌های بهبود را اینجا دنبال کنید.
            </p>
          </div>
          <dl className="grid min-w-0 gap-3 rounded-lg border border-base-300 bg-base-100 p-3 text-sm sm:grid-cols-2 lg:max-w-md">
            <div className="min-w-0">
              <dt className="flex items-center gap-1.5 text-xs text-base-content/65">
                <Globe2 className="size-4" aria-hidden="true" />
                دامنهٔ پروژه
              </dt>
              <dd className="mt-1 font-medium wrap-anywhere">
                <bdi>{activation.domain ?? "ثبت نشده"}</bdi>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-base-content/65">
                <Plug className="size-4" aria-hidden="true" />
                اتصال‌های گوگل
              </dt>
              <dd className="mt-1 font-medium">
                {[gscConnected, ga4Connected]
                  .filter(Boolean)
                  .length.toLocaleString("fa-IR")}{" "}
                از ۲ فعال
              </dd>
            </div>
          </dl>
        </header>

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

        <section
          aria-label="مسیر کار روی سئوی پروژه"
          className="rounded-box border border-base-300 p-5"
          dir="rtl"
        >
          <h2 className="font-bold">از بررسی تا پیش‌نویس</h2>
          <p className="mt-1 text-sm leading-7 text-base-content/75">
            از داده‌های همین پروژه شروع کنید؛ سپس دربارهٔ تغییر محتوا تصمیم
            بگیرید.
          </p>
          <nav
            className="mt-4 grid gap-3 sm:grid-cols-3"
            aria-label="اقدام‌های اصلی پروژه"
          >
            <Link
              to="/p/$projectId/audit"
              params={{ projectId }}
              className="rounded-lg border border-base-300 p-3 transition-colors hover:bg-base-200 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="block font-medium">۱. بررسی سلامت سایت</span>
              <span className="mt-1 block text-sm text-base-content/60">
                خزش صفحات و شناسایی ایرادهای فنی
              </span>
            </Link>
            <Link
              to="/p/$projectId/recommendations"
              params={{ projectId }}
              className="rounded-lg border border-primary/25 bg-primary/10 p-3 text-primary transition-colors hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="block font-medium">۲. انتخاب فرصت بهبود</span>
              <span className="mt-1 block text-sm">
                مشاهدهٔ شواهد و اقدام پیشنهادی
              </span>
            </Link>
            <Link
              to="/p/$projectId/content"
              params={{ projectId }}
              search={{ mode: "article" }}
              className="rounded-lg border border-base-300 p-3 transition-colors hover:bg-base-200 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="block font-medium">۳. نگارش و بازبینی</span>
              <span className="mt-1 block text-sm text-base-content/60">
                آماده‌کردن پیش‌نویس وبلاگ برای وردپرس
              </span>
            </Link>
          </nav>
        </section>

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
