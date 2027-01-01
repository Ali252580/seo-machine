import { useQuery } from "@tanstack/react-query";
import { getProjects } from "@/serverFunctions/projects";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Visibility } from "@/client/features/visibility/Visibility";
export const Route = createFileRoute("/_project/p/$projectId/ai-visibility")({
  component: Page,
});
function Page() {
  const { projectId } = Route.useParams();
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const project = projects.data?.find((entry) => entry.id === projectId);
  if (projects.isPending)
    return (
      <p role="status" className="p-4">
        دریافت اطلاعات پروژه…
      </p>
    );
  if (project && !project.domain)
    return (
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6" dir="rtl">
        <h1 className="text-xl font-bold">معرفی سایت به هوش مصنوعی</h1>
        <p className="text-sm leading-7">
          این پروژه هنوز دامنه ندارد. ابتدا نشانی سایت را ثبت کنید و سپس همان
          دامنه را به سرچ کنسول وصل کنید.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            className="btn btn-primary min-h-11"
            to="/p/$projectId/settings"
            params={{ projectId }}
          >
            ثبت دامنه
          </Link>
          <Link
            className="btn btn-outline min-h-11"
            to="/p/$projectId/settings/integrations"
            params={{ projectId }}
          >
            اتصال سرچ کنسول
          </Link>
        </div>
      </main>
    );
  return <Visibility key={projectId} projectId={projectId} />;
}
