import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SearchPerformancePage } from "@/client/features/search-performance/SearchPerformancePage";
import { PAGE_REGEX_MAX_LENGTH } from "@/types/schemas/search-performance";

export const Route = createFileRoute(
  "/_project/p/$projectId/search-performance",
)({
  validateSearch: z.object({
    focusPage: z
      .string()
      .url()
      .max(PAGE_REGEX_MAX_LENGTH)
      .refine((value) => /^https?:\/\//i.test(value))
      .optional()
      .catch(undefined),
  }),
  component: SearchPerformanceRoute,
});

function SearchPerformanceRoute() {
  const { projectId } = Route.useParams();
  const { focusPage } = Route.useSearch();
  return (
    <SearchPerformancePage
      key={`${projectId}:${focusPage ?? ""}`}
      projectId={projectId}
      initialPage={focusPage}
    />
  );
}
