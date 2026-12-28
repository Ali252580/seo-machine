import { createFileRoute } from "@tanstack/react-router";
import { LiveRank } from "@/client/features/live-rank/LiveRank";
export const Route = createFileRoute("/_project/p/$projectId/live-rank")({
  component: Page,
});
function Page() {
  const { projectId } = Route.useParams();
  return <LiveRank key={projectId} projectId={projectId} />;
}
