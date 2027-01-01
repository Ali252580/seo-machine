import { projectLabel } from "@/client/features/projects/projectLabels";
import { AppActivity } from "./AppActivity";
import * as React from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Menu } from "lucide-react";
import {
  MissingSeoSetupModal,
  MobileSidebarDrawer,
  SeoApiStatusBanners,
} from "@/client/layout/AppShellParts";
import { GscReEngagementModal } from "@/client/features/gsc/GscReEngagementModal";
import { Sidebar } from "@/client/components/Sidebar";
import { BILLING_ROUTE } from "@/shared/billing";
import { getSeoApiKeyStatus } from "@/serverFunctions/config";
import { getProjects } from "@/serverFunctions/projects";
import { selectedSkillsProject } from "@/client/lib/skills-project";
import { getLastProjectId } from "@/client/lib/active-project";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

const DATAFORSEO_HELP_PATH = "/help/dataforseo-api-key";

const SETUP_DISMISSED = "seo:setup-dismissed";
function wasDismissed() {
  try {
    return sessionStorage.getItem(SETUP_DISMISSED) === "1";
  } catch {
    return false;
  }
}

export function AuthenticatedAppLayout({
  children,
  projectId,
  banner,
}: {
  children: React.ReactNode;
  projectId?: string;
  banner?: React.ReactNode;
}) {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const closeDrawer = React.useCallback(() => setDrawerOpen(false), []);
  const [setupDismissed, setSetupDismissed] = React.useState(wasDismissed);
  const dismissSetup = () => {
    setSetupDismissed(true);
    try {
      sessionStorage.setItem(SETUP_DISMISSED, "1");
    } catch {
      // Continue with in-memory state when storage is unavailable.
    }
  };
  // On non-project pages (e.g. /settings) there's no projectId in the URL, so
  // derive one for the nav/switcher: prefer the last-visited project, else the
  // most recent. The whole app tree is client-only (see root ClientOnly), so we
  // can read localStorage synchronously during the first render — this lets the
  // sidebar show the full project nav on the very first paint instead of briefly
  // flashing only the always-visible Connect group while projects load.
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const [rememberedProjectId] = React.useState<string | null>(() =>
    getLastProjectId(),
  );
  const fallbackProjects = projectsQuery.data ?? [];
  const fallbackProjectId =
    fallbackProjects.find((project) => project.id === rememberedProjectId)
      ?.id ??
    fallbackProjects[0]?.id ??
    null;
  // Once the projects list loads, fallbackProjectId is the validated choice
  // (remembered-if-valid, else most recent). Before it loads, fall back to the
  // remembered id so the project nav renders immediately; a stale id here only
  // builds links that self-correct via the route guard once data arrives.
  const sidebarProjectId =
    location.pathname.replace(/\/$/, "") === "/ai"
      ? selectedSkillsProject(
          location.searchStr,
          projectsQuery.isError ? undefined : projectsQuery.data,
        )
      : (projectId ?? fallbackProjectId ?? rememberedProjectId);
  const activeProject = fallbackProjects.find(
    (project) => project.id === sidebarProjectId,
  );
  const isHostedMode = isHostedClientAuthMode();
  const shouldCheckSeoApiKeyStatus =
    !isHostedMode && location.pathname !== BILLING_ROUTE;
  const seoApiKeyStatusQuery = useQuery({
    queryKey: ["seoApiKeyStatus"],
    queryFn: () => getSeoApiKeyStatus(),
    enabled: shouldCheckSeoApiKeyStatus,
  });
  const isSeoApiKeyConfigured = shouldCheckSeoApiKeyStatus
    ? (seoApiKeyStatusQuery.data?.configured ?? null)
    : null;
  const seoApiKeyStatusError =
    shouldCheckSeoApiKeyStatus && seoApiKeyStatusQuery.isError;

  const shouldShowMissingSeoApiKeyModal =
    !setupDismissed &&
    !seoApiKeyStatusError &&
    isSeoApiKeyConfigured === false &&
    location.pathname !== DATAFORSEO_HELP_PATH;

  const shouldShowSeoApiWarning =
    !seoApiKeyStatusError &&
    isSeoApiKeyConfigured === false &&
    !shouldShowMissingSeoApiKeyModal;

  return (
    <div className="app-shell group/app-shell flex h-[100dvh] bg-base-200">
      <AppActivity />
      <a
        href="#app-content"
        className="sr-only z-50 rounded-lg bg-base-100 px-4 py-3 text-base-content shadow-lg focus:not-sr-only focus:fixed focus:top-2 focus:right-2 focus:outline-2 focus:outline-primary"
      >
        رفتن به محتوای صفحه
      </a>
      <div className="hidden shrink-0 md:block group-has-[[data-full-screen]]/app-shell:hidden">
        <Sidebar projectId={sidebarProjectId} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col md:pe-3 md:py-3 group-has-[[data-full-screen]]/app-shell:p-0">
          <div className="bits-workspace flex min-h-0 flex-1 flex-col overflow-hidden bg-base-100 md:rounded-box md:border md:border-base-300 group-has-[[data-full-screen]]/app-shell:rounded-none group-has-[[data-full-screen]]/app-shell:border-0">
            <div className="mobile-app-bar flex shrink-0 items-center gap-1 border-b border-base-300/75 bg-base-100 px-2 md:contents">
              <MobileTopBar
                projectName={
                  activeProject ? projectLabel(activeProject) : undefined
                }
                projectDomain={activeProject?.domain ?? undefined}
                drawerOpen={drawerOpen}
                onOpenDrawer={() => setDrawerOpen(true)}
              />

              {banner}
            </div>
            <SeoApiStatusBanners
              shouldShowSeoApiWarning={shouldShowSeoApiWarning}
              seoApiKeyStatusError={seoApiKeyStatusError}
            />

            <div
              id="app-content"
              data-scroll-restoration-id="app-content"
              tabIndex={-1}
              className="min-h-0 flex-1 overflow-auto bg-base-200/60 focus:outline-none group-has-[[data-full-screen]]/app-shell:bg-base-100"
            >
              {children}
            </div>
          </div>
        </div>
      </div>

      <MobileSidebarDrawer
        open={drawerOpen}
        projectId={sidebarProjectId}
        onClose={closeDrawer}
      />

      <MissingSeoSetupModal
        isOpen={shouldShowMissingSeoApiKeyModal}
        onClose={dismissSetup}
      />

      <GscReEngagementModal
        projectId={sidebarProjectId}
        suppressed={shouldShowMissingSeoApiKeyModal}
      />
    </div>
  );
}

function MobileTopBar({
  projectName,
  projectDomain,
  drawerOpen,
  onOpenDrawer,
}: {
  projectName?: string;
  projectDomain?: string;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 py-1 md:hidden group-has-[[data-full-screen]]/app-shell:hidden">
      <button
        type="button"
        className="btn btn-square btn-ghost rounded-xl min-h-11 min-w-11 text-base-content"
        aria-label="بازکردن منوی پروژه"
        aria-expanded={drawerOpen}
        aria-controls="project-navigation"
        onClick={onOpenDrawer}
      >
        <Menu className="h-5 w-5" />
      </button>
      <Link
        to="/"
        className="flex shrink-0 items-center gap-2 font-bold text-base-content"
        dir="ltr"
        aria-label="SEO Machine"
      >
        <span className="grid size-8 place-items-center rounded-xl bg-linear-to-br from-blue-600 to-indigo-950 text-xs font-bold tracking-tight text-white shadow-sm">
          SM
        </span>
        <span className="hidden min-[540px]:inline">SEO Machine</span>
      </Link>
      {projectName ? (
        <div className="min-w-0 border-s border-base-300 ps-2 min-[540px]:ms-1">
          <p
            dir="auto"
            className="truncate text-start text-sm font-bold"
            title={projectName}
          >
            {projectName}
          </p>
          {projectDomain ? (
            <p
              dir="ltr"
              className="truncate text-xs text-base-content/60"
              title={projectDomain}
            >
              {projectDomain}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
