import { Link, useLocation, type LinkOptions } from "@tanstack/react-router";
import type { ComponentType } from "react";

const navItemBaseClass =
  "bits-nav-item relative flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-base-content/75 md:pointer-fine:min-h-9 md:pointer-fine:py-1.5 focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2";

export const navItemClass = `${navItemBaseClass} transition-colors hover:bg-base-300/30 hover:text-base-content`;

const navItemActiveProps = {
  className:
    "bg-primary/10 font-semibold text-primary hover:bg-primary/10 hover:text-primary",
};

export function SidebarNavLink({
  icon: Icon,
  label,
  onNavigate,
  linkProps,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  onNavigate?: () => void;
  linkProps: LinkOptions;
}) {
  const location = useLocation();
  const onSpeed =
    location.hash === "speed" ||
    (!location.hash &&
      new URLSearchParams(location.searchStr).get("tab") === "speed");
  const isReport = linkProps.to === "/p/$projectId/recommendations";
  const isSpeedLink = linkProps.hash === "speed";
  const highlight = !isReport || isSpeedLink === onSpeed;
  return (
    <Link
      onClick={onNavigate}
      activeOptions={{ exact: false, includeSearch: false }}
      {...linkProps}
      className={navItemClass}
      activeProps={
        highlight ? navItemActiveProps : { "aria-current": undefined }
      }
    >
      {({ isActive }: { isActive: boolean }) => (
        <>
          {isActive && highlight ? (
            <div
              className="absolute inset-y-2.5 start-0 w-0.5 rounded-full bg-primary"
              aria-hidden="true"
            />
          ) : null}
          <Icon className="h-4 w-4 shrink-0" />
          <span className="min-w-0 leading-6">{label}</span>
        </>
      )}
    </Link>
  );
}
