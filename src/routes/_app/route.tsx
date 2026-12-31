import { ArrowLeft } from "lucide-react";
import { Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import { useHostedAuthRouteGuard } from "@/client/features/auth/useHostedAuthRouteGuard";
import { lazy, Suspense } from "react";
import { useOnboardingRedirect } from "@/client/features/onboarding/useOnboardingRedirect";

const AuthenticatedAppLayout = lazy(async () => ({
  default: (await import("@/client/layout/AppShell")).AuthenticatedAppLayout,
}));

export const Route = createFileRoute("/_app")({
  component: AppRouteLayout,
});

function AppRouteLayout() {
  const location = useLocation();
  const isPublicHomepage = location.pathname === "/";
  const authGate = useHostedAuthRouteGuard({
    allowUnauthenticated: isPublicHomepage,
  });
  const admin = location.pathname.startsWith("/admin/");
  useOnboardingRedirect(!admin);

  if (!authGate.canRenderAuthenticatedContent) {
    if (isPublicHomepage) return <Outlet />;
    return (
      <main
        className="flex min-h-screen items-center justify-center p-6"
        dir="rtl"
      >
        <p>در حال بررسی ورود شما…</p>
      </main>
    );
  }

  if (admin)
    return (
      <div
        dir="rtl"
        className="app-shell admin-shell flex flex-col h-dvh bg-base-200/40"
      >
        <header className="admin-topbar">
          <div className="flex flex-wrap items-center gap-2 whitespace-nowrap text-sm sm:text-base">
            <span
              className="grid size-8 shrink-0 place-items-center rounded-xl bg-linear-to-br from-blue-600 to-indigo-950 text-xs text-white font-bold tracking-tight"
              dir="ltr"
              aria-hidden
            >
              SM
            </span>
            <strong dir="ltr" className="hidden min-[420px]:inline">
              SEO Machine
            </strong>
            <span className="font-semibold text-sm ps-2 min-[420px]:border-s min-[420px]:border-base-300">
              مدیریت سامانه
            </span>
          </div>
          <a className="btn btn-ghost btn-sm text-primary" href="/projects">
            <span>
              <span className="hidden sm:inline">بازگشت به </span>پروژه‌ها
            </span>
            <ArrowLeft size={16} aria-hidden />
          </a>
        </header>
        <div className="admin-scroll min-h-0 flex-1 overflow-auto">
          <Outlet />
        </div>
      </div>
    );
  return (
    <Suspense
      fallback={
        <main className="grid min-h-dvh place-items-center" role="status">
          در حال بارگذاری پنل…
        </main>
      }
    >
      <AuthenticatedAppLayout>
        <Outlet />
      </AuthenticatedAppLayout>
    </Suspense>
  );
}
