import { queryClient } from "@/client/tanstack-db/queryClient";
import {
  gscConnectionOptions,
  ga4ConnectionOptions,
} from "@/client/features/integrations/googleConnectionQueries";
import { createFileRoute } from "@tanstack/react-router";
import { SearchConsoleConnectionCard } from "@/client/features/gsc/SearchConsoleConnectionCard";
import { GoogleAnalyticsConnectionCard } from "@/client/features/ga4/GoogleAnalyticsConnectionCard";
import { WordPressConnectionCard } from "@/client/features/integrations/WordPressConnectionCard";

export const Route = createFileRoute(
  "/_project/p/$projectId/settings/integrations",
)({
  loader: ({ params }) => {
    // Start both database checks on link intent without holding up navigation.
    void queryClient.prefetchQuery(gscConnectionOptions(params.projectId));
    void queryClient.prefetchQuery(ga4ConnectionOptions(params.projectId));
  },
  component: ProjectIntegrationsRoute,
});

function ProjectIntegrationsRoute() {
  const { projectId } = Route.useParams();
  return (
    <div dir="rtl" className="space-y-4">
      <section id="search-console" className="scroll-mt-6">
        <SearchConsoleConnectionCard projectId={projectId} />
      </section>
      <section id="google-analytics" className="scroll-mt-6">
        <GoogleAnalyticsConnectionCard projectId={projectId} />
      </section>
      <section id="wordpress" className="scroll-mt-6">
        <WordPressConnectionCard key={projectId} projectId={projectId} />
      </section>
    </div>
  );
}
