import { z } from "zod";
import { useKeywordPlans } from "@/client/features/content/KeywordPlans";
import { Link } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import { ContentClusterMap } from "@/client/features/content/ContentClusterMap";
export const Route = createFileRoute("/_project/p/$projectId/clusters")({
  validateSearch: z.object({
    plan: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,100}$/)
      .optional()
      .catch(undefined),
  }),
  component: ClusterPage,
});
function ClusterPage() {
  const { projectId } = Route.useParams();
  const { plan } = Route.useSearch();
  if (plan)
    return (
      <FromPlan key={projectId + ":" + plan} projectId={projectId} id={plan} />
    );
  return <ContentClusterMap key={projectId} projectId={projectId} />;
}

function FromPlan({ projectId, id }: { projectId: string; id: string }) {
  const query = useKeywordPlans(projectId);
  if (query.isPending)
    return (
      <p role="status" className="p-5">
        در حال دریافت برنامهٔ انتخابی…
      </p>
    );
  const plan = query.data?.plans.find((item) => item.id === id);
  if (!plan)
    return (
      <div role="alert" className="m-4 flex flex-wrap gap-3 items-center">
        {query.isError
          ? "دریافت برنامه انجام نشد."
          : "این برنامه در پروژه پیدا نشد."}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void query.refetch()}
        >
          دریافت دوباره
        </button>
        <Link
          className="link"
          to="/p/$projectId/clusters"
          params={{ projectId }}
        >
          باز کردن نقشه
        </Link>
      </div>
    );
  return <ContentClusterMap projectId={projectId} initialPlan={plan} />;
}
