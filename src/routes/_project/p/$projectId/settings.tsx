import { projectLabel } from "@/client/features/projects/projectLabels";
import {
  WorkspaceTitle,
  headerAction,
} from "@/client/components/WorkspaceTitle";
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
    <div className="h-full overflow-auto">
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-4 pb-24 sm:px-6 md:pb-8">
        <div className="space-y-4">
          <WorkspaceTitle
            kind="settings"
            title="تنظیمات پروژه"
            detail={
              <bdi className="truncate">
                {project && (project.domain || projectLabel(project))}
              </bdi>
            }
          >
            <Link to="/projects" className={headerAction}>
              <ChevronRight className="size-4" />
              پروژه‌ها
            </Link>
          </WorkspaceTitle>
          <div
            role="tablist"
            className="grid grid-cols-2 rounded-xl border border-base-300 bg-base-100 p-1 gap-1"
          >
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                role="tab"
                to={tab.to}
                params={{ projectId }}
                activeOptions={{ exact: tab.exact ?? false }}
                className="text-center rounded-lg py-3 text-sm"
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
