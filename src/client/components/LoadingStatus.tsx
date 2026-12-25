import type { ReactNode } from "react";

export function LoadingStatus({ children }: { children: ReactNode }) {
  return (
    <span
      role="status"
      aria-atomic="true"
      className="inline-flex max-w-full items-center gap-2 align-middle"
    >
      <svg
        className="activity-chart"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <rect x="1" y="13" width="4" height="9" rx="2" />
        <rect x="7" y="6" width="4" height="16" rx="2" />
        <rect x="13" y="10" width="4" height="12" rx="2" />
        <rect x="19" y="2" width="4" height="20" rx="2" />
      </svg>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}
