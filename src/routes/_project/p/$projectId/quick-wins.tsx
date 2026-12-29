import { createFileRoute } from "@tanstack/react-router";
import { QuickWins } from "@/client/features/search-performance/QuickWins";
export const Route = createFileRoute("/_project/p/$projectId/quick-wins")({
  component: Page,
});
function Page() {
  const { projectId } = Route.useParams();
  return <QuickWins key={projectId} projectId={projectId} />;
}
