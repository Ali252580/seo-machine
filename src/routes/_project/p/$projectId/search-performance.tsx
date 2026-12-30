import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SearchPerformancePage } from "@/client/features/search-performance/SearchPerformancePage";
import { PAGE_REGEX_MAX_LENGTH } from "@/types/schemas/search-performance";

export const Route = createFileRoute(
  "/_project/p/$projectId/search-performance",
)({
  validateSearch: z.object({
    market: z.enum(["irn", "ALL"]).optional().catch(undefined),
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
  const { focusPage, market } = Route.useSearch();
  return (
    <SearchPerformancePage
      key={`${projectId}:${focusPage ?? ""}:${market ?? ""}`}
      initialCountry={market}
      projectId={projectId}
      initialPage={focusPage}
    />
  );
}
