import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsLayout,
});

// Account-level settings, tabbed like project settings. Personal = the
// signed-in user (theme, API keys, analytics); Organization = the active org
// (team). Billing keeps its own page — it's linked from paywalls all over.
function SettingsLayout() {
  const tabs = [
    { to: "/settings" as const, label: "شخصی", exact: true },
    // Self-host has no memberships — the organization tab would 404.
    ...(isHostedClientAuthMode()
      ? [{ to: "/settings/organization" as const, label: "سازمان" }]
      : []),
  ];

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-4 pb-24 sm:px-6 md:pb-8">
        <div className="space-y-4">
          <WorkspaceTitle kind="settings" title="تنظیمات" />
          <div
            role="tablist"
            className="flex flex-wrap gap-1 rounded-xl border border-base-300 bg-base-100 p-1"
          >
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                role="tab"
                to={tab.to}
                activeOptions={{ exact: tab.exact ?? false }}
                className="min-h-11 flex flex-1 items-center justify-center rounded-lg text-sm"
                activeProps={{
                  className: "bg-primary text-primary-content font-bold",
                  "aria-selected": true,
                }}
                inactiveProps={{ "aria-selected": false }}
              >
                {tab.label}
              </Link>
            ))}
          </div>
        </div>

        <Outlet />
      </div>
    </div>
  );
}
