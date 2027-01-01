import { projectLabel } from "@/client/features/projects/projectLabels";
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
    <div className="h-full overflow-auto">
      <div className="mx-auto w-full max-w-6xl space-y-4 px-3 py-4 pb-24 sm:px-6 md:pb-8">
        <WorkspaceTitle
          kind="context"
          title="شناخت کسب‌وکار و لحن برند"
          detail={project ? projectLabel(project) : undefined}
        />

        <ProjectContextPage key={projectId} projectId={projectId} />
      </div>
    </div>
  );
}
