import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { useEffect, useState } from "react";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Maximize2, Minimize2 } from "lucide-react";

export const Route = createFileRoute("/_project/p/$projectId/rank-tracking")({
  component: RankTrackingLayout,
});

function RankTrackingLayout() {
  const [fullScreen, setFullScreen] = useState(false);

  useEffect(() => {
    if (!fullScreen) return;

    const exitOnEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      setFullScreen(false);
    };
    window.addEventListener("keydown", exitOnEscape);
    return () => window.removeEventListener("keydown", exitOnEscape);
  }, [fullScreen]);

  const ViewIcon = fullScreen ? Minimize2 : Maximize2;

  return (
    <div
      data-full-screen={fullScreen || undefined}
      className="min-w-0 space-y-4 px-4 py-4 pb-24 md:px-6 md:pb-8"
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          fullScreen
            ? "sticky top-0 z-20 border-b border-base-300 bg-base-100 py-2"
            : ""
        }`}
      >
        <WorkspaceTitle kind="tracking">ردیابی رتبه</WorkspaceTitle>
        <button
          type="button"
          className="btn btn-ghost btn-sm min-h-11 shrink-0 gap-1.5"
          onClick={() => setFullScreen((active) => !active)}
        >
          <ViewIcon className="size-4" aria-hidden="true" />
          {fullScreen ? "خروج از تمام‌صفحه" : "تمام‌صفحه"}
        </button>
      </div>

      <Outlet />
    </div>
  );
}
