import { useQuery } from "@tanstack/react-query";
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
  const search = useQuery(gscConnectionOptions(projectId));
  const analytics = useQuery(ga4ConnectionOptions(projectId));

  return (
    <div className="space-y-4">
      <nav aria-label="وضعیت اتصال‌های گوگل" className="grid grid-cols-2 gap-2">
        {(
          [
            ["search-console", "سرچ کنسول", search],
            ["google-analytics", "آنالیتیکس", analytics],
          ] as const
        ).map(([id, label, state]) => (
          <a
            href={"#" + id}
            key={id}
            className="grid gap-1 rounded-xl border border-base-300 p-3 bg-base-100 hover:border-primary focus-visible:outline-primary"
          >
            <strong className="text-sm">{label}</strong>
            <span className="flex gap-2 items-center text-xs">
              {state.isError ? (
                "دریافت نشد"
              ) : state.isPending ? (
                "در حال بررسی…"
              ) : state.data?.connected ? (
                <>
                  <span
                    aria-hidden
                    className="size-2 rounded-full bg-emerald-600"
                  />
                  متصل
                </>
              ) : (
                "تنظیم اتصال"
              )}
            </span>
          </a>
        ))}
      </nav>
      {/* The ids are the targets old #search-console / #google-analytics deep
          links are redirected to from the settings index. */}
      <section
        id="search-console"
        className="scroll-mt-6 space-y-3 rounded-2xl bg-base-200/50 p-3"
      >
        <h2 className="text-base font-bold">سرچ کنسول</h2>
        <SearchConsoleConnectionCard projectId={projectId} />
      </section>

      <section
        id="google-analytics"
        className="scroll-mt-6 space-y-3 rounded-2xl bg-base-200/50 p-3"
      >
        <GoogleAnalyticsConnectionCard
          projectId={projectId}
          heading={<h2 className="text-base font-bold">گوگل آنالیتیکس</h2>}
        />
      </section>
      <WordPressConnectionCard key={projectId} projectId={projectId} />
    </div>
  );
}
