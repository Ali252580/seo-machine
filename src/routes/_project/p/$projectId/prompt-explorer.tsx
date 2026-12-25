import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PromptExplorerPage } from "@/client/features/ai-search/PromptExplorerPage";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { getIsoCountryCode } from "@/shared/keyword-locations";
import {
  DEFAULT_WEB_COUNTRY,
  PROMPT_EXPLORER_MODELS,
  promptExplorerSearchSchema,
  webSearchCountryCodeSchema,
} from "@/types/schemas/ai-search";

export const Route = createFileRoute("/_project/p/$projectId/prompt-explorer")({
  validateSearch: promptExplorerSearchSchema,
  component: PromptExplorerRoute,
});

function PromptExplorerRoute() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  const project = useProjectMarket(projectId);
  const country = project
    ? webSearchCountryCodeSchema.safeParse(
        getIsoCountryCode(project.locationCode).toUpperCase(),
      )
    : undefined;
  const submitted = Boolean(search.q?.trim());

  return (
    <PromptExplorerPage
      key={projectId}
      projectId={projectId}
      webLocationUnavailable={country?.success === false}
      urlState={{
        prompt: search.q ?? "",
        highlightBrand: search.hb ?? "",
        models:
          search.models && search.models.length > 0
            ? search.models
            : [...PROMPT_EXPLORER_MODELS],
        webSearch: search.web ?? (submitted || country?.success === true),
        webSearchCountryCode: search.cc ?? country?.data ?? DEFAULT_WEB_COUNTRY,
      }}
      onSubmit={(values) => {
        void navigate({
          search: {
            q: values.prompt,
            models: values.models,
            web: values.webSearch,
            cc: values.webSearchCountryCode,
            hb: values.highlightBrand || undefined,
          },
          replace: true,
        });
      }}
    />
  );
}
