import { createFileRoute, useLocation } from "@tanstack/react-router";
import { SpeedPanel } from "@/client/features/speed/SpeedPanel";

export const Route = createFileRoute("/_project/p/$projectId/speed")({
  component: SpeedPage,
});

function SpeedPage() {
  const { projectId } = Route.useParams();
  const search = useLocation({ select: (l) => l.searchStr });
  return (
    <main
      dir="rtl"
      className="h-full min-w-0 max-w-full overflow-auto px-3 py-3 pb-safe [overflow-wrap:anywhere] md:px-6 md:pb-8"
    >
      <div className="@container mx-auto max-w-7xl">
        <SpeedPanel key={projectId} projectId={projectId} search={search} />
      </div>
    </main>
  );
}
