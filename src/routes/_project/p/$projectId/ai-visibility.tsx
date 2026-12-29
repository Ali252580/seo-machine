import { createFileRoute } from "@tanstack/react-router";
import { Visibility } from "@/client/features/visibility/Visibility";
export const Route = createFileRoute("/_project/p/$projectId/ai-visibility")({
  component: Page,
});
function Page() {
  const { projectId } = Route.useParams();
  return <Visibility key={projectId} projectId={projectId} />;
}
