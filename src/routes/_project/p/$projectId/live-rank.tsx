import { useLiveAccess } from "@/client/features/live-rank/useLiveAccess";
import { createFileRoute } from "@tanstack/react-router";
import { LiveRank } from "@/client/features/live-rank/LiveRank";
export const Route = createFileRoute("/_project/p/$projectId/live-rank")({
  component: Page,
});
function Page() {
  const { projectId } = Route.useParams();
  const access = useLiveAccess();
  if (access.isPending) return <div className="skeleton h-32" />;
  if (!access.isSuccess || !access.data)
    return (
      <p className="p-6" role="alert">
        {access.isError
          ? "بررسی دسترسی انجام نشد."
          : "ردیابی رتبه زنده برای حساب شما فعال نیست."}
      </p>
    );
  return <LiveRank key={projectId} projectId={projectId} />;
}
