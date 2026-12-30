import { Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import { useHostedAuthRouteGuard } from "@/client/features/auth/useHostedAuthRouteGuard";
import { AuthenticatedAppLayout } from "@/client/layout/AppShell";
import { useOnboardingRedirect } from "@/client/features/onboarding/useOnboardingRedirect";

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
            <strong dir="ltr" className="hidden min-[370px]:inline">
              SEO Machine
            </strong>
            <span className="badge badge-primary badge-soft">
              مدیریت سامانه
            </span>
          </div>
          <a className="btn btn-ghost btn-sm" href="/projects">
            <span className="hidden sm:inline">بازگشت به </span>پروژه‌ها ←
          </a>
        </header>
        <div className="admin-scroll min-h-0 flex-1 overflow-auto">
          <Outlet />
        </div>
      </div>
    );
  return (
    <AuthenticatedAppLayout>
      <Outlet />
    </AuthenticatedAppLayout>
  );
}
