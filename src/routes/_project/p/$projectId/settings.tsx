import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { getProjects } from "@/serverFunctions/projects";

export const Route = createFileRoute("/_project/p/$projectId/settings")({
  component: ProjectSettingsLayout,
});

const tabs = [
  { to: "/p/$projectId/settings" as const, label: "عمومی", exact: true },
  { to: "/p/$projectId/settings/integrations" as const, label: "اتصال‌ها" },
];

function ProjectSettingsLayout() {
  const { projectId } = Route.useParams();
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const project = projectsQuery.data?.find((entry) => entry.id === projectId);

  return (
    <div className="h-full overflow-auto bg-base-100">
      <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-4 pb-24 sm:px-6 md:pb-8">
        <div className="space-y-4">
          <Link
            to="/projects"
            className="inline-flex items-center gap-1 text-sm text-base-content/60 transition-colors hover:text-base-content"
          >
            <ChevronRight className="size-4" />
            پروژه‌ها
          </Link>
          <div>
            <WorkspaceTitle kind="settings">تنظیمات پروژه</WorkspaceTitle>
            <p className="text-sm text-base-content/60">
              {project?.name ?? " "}
            </p>
          </div>
          <div
            role="tablist"
            className="grid grid-cols-2 rounded-xl bg-base-200 p-1 gap-1"
          >
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                role="tab"
                to={tab.to}
                params={{ projectId }}
                activeOptions={{ exact: tab.exact ?? false }}
                className="text-center rounded-lg py-3 text-sm hover:bg-base-100/70"
                activeProps={{
                  className: "bg-base-100 text-primary shadow-sm font-bold",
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
