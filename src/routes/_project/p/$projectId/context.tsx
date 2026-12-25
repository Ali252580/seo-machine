import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ProjectContextPage } from "@/client/features/projects/project-context/ProjectContextPage";
import { getProjects } from "@/serverFunctions/projects";

export const Route = createFileRoute("/_project/p/$projectId/context")({
  component: ProjectContextRoute,
});

function ProjectContextRoute() {
  const { projectId } = Route.useParams();
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const project = projectsQuery.data?.find((entry) => entry.id === projectId);

  return (
    <div className="h-full overflow-auto bg-base-100">
      <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-4 pb-24 sm:px-6 md:pb-8">
        <div>
          <WorkspaceTitle kind="context">زمینه پروژه</WorkspaceTitle>
          <p className="text-sm text-base-content/60">{project?.name ?? " "}</p>
        </div>

        <ProjectContextPage projectId={projectId} />
      </div>
    </div>
  );
}
