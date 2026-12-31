import { useVisibility } from "@/client/features/visibility/useVisibility";
import { useRestrictions } from "@/client/features/auth/AccountGate";
import { allowedPath } from "@/shared/accountAccess";
import { useLiveAccess } from "@/client/features/live-rank/useLiveAccess";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { SidebarNavLink, navItemClass } from "./SidebarNavLink";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType } from "react";
import {
  ArrowLeftRight,
  Check,
  CreditCard,
  LayoutGrid,
  LogOut,
  MessageCircle,
  Shield,
  Settings,
  User,
  X,
} from "lucide-react";
import { organizationContextQueryOptions } from "@/client/features/team/organizationQueries";
import { switchOrganization } from "@/serverFunctions/organization";
import {
  connectNavGroup,
  getProjectNavGroups,
  menuTerms,
} from "@/client/navigation/items";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { ProjectSwitcher } from "@/client/features/projects/ProjectSwitcher";
import { SamSidebarPanel } from "@/client/features/sam/SamSidebarPanel";
import { ThemePreferenceMenuItems } from "@/client/components/ThemePreferenceMenuItems";
import { PortalMenu } from "@/client/components/PortalMenu";
import { signOutAndRedirect, useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { BILLING_ROUTE } from "@/shared/billing";
import { getPlatformAdminAccess } from "@/client/features/billing/admin-queries";
import { ListFilter } from "@/client/components/ListFilter";
import { matchesFilter } from "@/client/lib/text-filter";

interface SidebarProps {
  projectId: string | null;
  onNavigate?: () => void;
  onClose?: () => void;
}

export function Sidebar({ projectId, onNavigate, onClose }: SidebarProps) {
  const { data: session } = useSession();
  const accountId = session?.user?.id;
  const adminAccess = useQuery({
    queryKey: ["platform-admin-access", accountId],
    queryFn: ({ signal }) =>
      getPlatformAdminAccess(
        AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      ),
    enabled: isHostedClientAuthMode() && Boolean(accountId),
    networkMode: "always",
    retry: false,
  });
  const blocked = useRestrictions();
  const samAllowed = !blocked.includes("sam");
  const liveAccess = useLiveAccess(!!projectId);
  const av = useVisibility(projectId, accountId, blocked);
  const market = useProjectMarket(projectId)?.locationCode;
  const live = liveAccess.isSuccess && liveAccess.data;
  const navGroups = projectId
    ? getProjectNavGroups(projectId, live, av, market)
    : [connectNavGroup];
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  useEffect(() => setFilter(""), [location.pathname, projectId]);
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          allowedPath(item.to, blocked) &&
          matchesFilter(filter, item.label, group.label, menuTerms(item)),
      ),
    }))
    .filter((group) => group.items.length > 0);
  const onSamRoute = /^\/p\/[^/]+\/sam(?:\/|$)/.test(location.pathname);

  // PostHog-style sidebar tabs: Browse shows the regular nav, Chat shows the
  // SAM chat history. The tab is view state (switching to Browse leaves the
  // conversation open in the content panel), but the route wins: landing on
  // /sam selects Chat, navigating anywhere else flips back to Browse.
  const [view, setView] = useState<"browse" | "chat">(
    onSamRoute ? "chat" : "browse",
  );
  useEffect(() => {
    setView(onSamRoute ? "chat" : "browse");
  }, [onSamRoute]);

  const openChat = () => {
    setView("chat");
    if (!projectId) return;
    if (!onSamRoute) {
      void navigate({
        to: "/p/$projectId/sam",
        params: { projectId },
        search: {},
      });
      onNavigate?.();
    }
  };

  // Coming back from Chat, land on the dashboard rather than leaving the
  // conversation filling the content panel next to a Browse nav.
  const openBrowse = () => {
    setView("browse");
    if (!projectId || !onSamRoute) return;
    void navigate({ to: "/p/$projectId", params: { projectId } });
    onNavigate?.();
  };

  return (
    <div className="project-drawer-panel flex h-full w-60 flex-col bg-base-200">
      <div className="flex min-h-16 items-center justify-between px-4">
        <Link
          to="/"
          onClick={onNavigate}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-lg font-bold text-base-content"
        >
          <img
            src="/seo-machine-logo.svg"
            alt=""
            className="size-7 rounded-lg"
          />
          <span dir="ltr">SEO Machine</span>
        </Link>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-circle min-h-11 min-w-11"
            aria-label="بستن منو"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <div className="px-3 pb-1">
        <ProjectSwitcher
          activeProjectId={projectId}
          onCloseDrawer={onNavigate}
        />
      </div>

      {adminAccess.data === true && !adminAccess.isError && (
        <nav aria-label="مدیریت سامانه" className="shrink-0 px-2 pb-1">
          <SidebarNavLink
            icon={Shield}
            label="پنل مدیریت"
            onNavigate={onNavigate}
            linkProps={{ to: "/admin/users" }}
          />
        </nav>
      )}

      {projectId && samAllowed ? (
        <div className="px-3 pb-1">
          <div
            role="group"
            aria-label="نمای منوی پروژه"
            className="tabs tabs-border w-full"
          >
            <SidebarViewTab
              icon={LayoutGrid}
              label="مرور"
              active={view === "browse"}
              onClick={openBrowse}
            />
            <SidebarViewTab
              icon={MessageCircle}
              label="گفت‌وگو"
              active={view === "chat"}
              onClick={openChat}
            />
          </div>
        </div>
      ) : null}

      {samAllowed && view === "chat" && projectId ? (
        <SamSidebarPanel projectId={projectId} onNavigate={onNavigate} />
      ) : (
        <>
          {projectId && (
            <div className="px-3 pt-1">
              <ListFilter
                label="جست‌وجو در منو"
                value={filter}
                onChange={setFilter}
              />
            </div>
          )}
          <nav
            aria-label="بخش‌های پروژه"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2"
          >
            {filter.trim() && (
              <p
                role="status"
                className="px-3 py-2 text-xs leading-6 text-base-content/70"
              >
                {visibleGroups.length
                  ? `${visibleGroups.reduce((sum, group) => sum + group.items.length, 0).toLocaleString("fa-IR")} بخش پیدا شد`
                  : "بخشی پیدا نشد. نام ابزار یا گروه را جست‌وجو کنید."}
              </p>
            )}
            {visibleGroups.map((group) => (
              <div key={group.label} className="mb-1">
                <button
                  type="button"
                  className="flex w-full max-md:min-h-11 items-center justify-between px-3 py-2 text-xs font-semibold text-base-content/70"
                  disabled={!!filter.trim()}
                  aria-expanded={
                    !!filter.trim() || !collapsed.includes(group.label)
                  }
                  onClick={() =>
                    setCollapsed((prev) =>
                      prev.includes(group.label)
                        ? prev.filter((g) => g !== group.label)
                        : [...prev, group.label],
                    )
                  }
                >
                  {group.label}
                  <span aria-hidden="true">
                    {filter.trim()
                      ? ""
                      : collapsed.includes(group.label)
                        ? "+"
                        : "−"}
                  </span>
                </button>
                {(filter.trim() || !collapsed.includes(group.label)) &&
                  group.items.map((item) => {
                    const { icon, label, ...linkProps } = item;
                    return (
                      <SidebarNavLink
                        key={label}
                        icon={icon}
                        label={label}
                        onNavigate={onNavigate}
                        linkProps={linkProps}
                      />
                    );
                  })}
              </div>
            ))}
          </nav>
        </>
      )}

      <SidebarFooter onNavigate={onNavigate} />
    </div>
  );
}

function SidebarViewTab({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`tab flex-1 gap-1.5 ${active ? "tab-active" : ""}`}
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}

function SidebarFooter({ onNavigate }: { onNavigate?: () => void }) {
  const { data: session } = useSession();
  const isHostedMode = isHostedClientAuthMode();
  const email = session?.user?.email;
  const [isSwitching, setIsSwitching] = useState(false);

  const orgContextQuery = useQuery({
    ...organizationContextQueryOptions(),
    enabled: isHostedMode && Boolean(email),
  });
  const organizations = orgContextQuery.data?.organizations ?? [];
  const activeOrganizationId = orgContextQuery.data?.organizationId;

  async function handleSwitchOrganization(organizationId: string) {
    if (isSwitching || organizationId === activeOrganizationId) return;
    setIsSwitching(true);
    try {
      await switchOrganization({ data: { organizationId } });
      // Full reload: every cached query and the project-scoped URL belong to
      // the previous organization.
      window.location.assign("/");
    } catch {
      setIsSwitching(false);
    }
  }

  return (
    <div className="shrink-0 border-t border-base-300 px-2 py-2 pb-safe">
      {email ? (
        <PortalMenu
          ariaLabel="بازکردن منوی حساب"
          triggerClassName={`${navItemClass} w-full`}
          menuClassName="w-56"
          triggerContent={
            <>
              <User className="h-4 w-4 shrink-0" />
              <bdi dir="ltr" className="truncate" data-ph-mask>
                {email}
              </bdi>
            </>
          }
        >
          {(close) => (
            <>
              {organizations.length > 1 ? (
                <>
                  <li className="menu-title flex flex-row items-center gap-1.5 max-w-full">
                    <ArrowLeftRight className="h-3 w-3" />
                    سازمان
                  </li>
                  {organizations.map((organization) => (
                    <li key={organization.organizationId}>
                      <button
                        type="button"
                        disabled={isSwitching}
                        onClick={() =>
                          void handleSwitchOrganization(
                            organization.organizationId,
                          )
                        }
                      >
                        <span className="truncate">
                          {organization.organizationName}
                        </span>
                        {organization.organizationId ===
                        activeOrganizationId ? (
                          <Check className="h-4 w-4 shrink-0" />
                        ) : null}
                      </button>
                    </li>
                  ))}
                  <li
                    aria-hidden
                    className="pointer-events-none my-1 h-px bg-base-300 p-0"
                  />
                </>
              ) : null}
              <li>
                <Link
                  to="/settings"
                  onClick={() => {
                    close();
                    onNavigate?.();
                  }}
                >
                  <Settings className="h-4 w-4" />
                  تنظیمات
                </Link>
              </li>
              {isHostedMode ? (
                <li>
                  <Link
                    to={BILLING_ROUTE}
                    onClick={() => {
                      close();
                      onNavigate?.();
                    }}
                  >
                    <CreditCard className="h-4 w-4" />
                    صورت‌حساب
                  </Link>
                </li>
              ) : null}
              <ThemePreferenceMenuItems />
              {isHostedMode ? (
                <>
                  <li
                    aria-hidden
                    className="pointer-events-none my-1 h-px bg-base-300 p-0"
                  />
                  <li>
                    <button
                      type="button"
                      className="text-error"
                      onClick={() => signOutAndRedirect()}
                    >
                      <LogOut className="h-4 w-4" />
                      خروج
                    </button>
                  </li>
                </>
              ) : null}
            </>
          )}
        </PortalMenu>
      ) : (
        <SidebarNavLink
          icon={Settings}
          label="تنظیمات"
          onNavigate={onNavigate}
          linkProps={{ to: "/settings" }}
        />
      )}
    </div>
  );
}
