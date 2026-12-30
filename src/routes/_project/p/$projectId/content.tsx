import { useQuery } from "@tanstack/react-query";
import { decisionBrief } from "@/serverFunctions/decisions";
import { createFileRoute } from "@tanstack/react-router";
import { ContentWorkspace } from "@/client/features/content/ContentWorkspace";
import { contentWorkspaceSearch } from "@/client/features/content/contentWorkspaceData";

export const Route = createFileRoute("/_project/p/$projectId/content")({
  validateSearch: contentWorkspaceSearch,
  component: ContentEditor,
});

function ContentEditor() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const ref = search.automationRef;
  const brief = useQuery({
    queryKey: ["decisionBrief", projectId, ref],
    queryFn: () => decisionBrief({ data: { projectId, ref: ref! } }),
    enabled: !!ref,
    gcTime: 0,
    retry: false,
  });
  if (ref && brief.isPending)
    return <p role="status">در حال دریافت پیشنهاد…</p>;
  if (ref && !brief.data)
    return <p role="alert">این پیشنهاد تأیید نشده یا تغییر کرده است.</p>;
  // A project switch must remount the draft state before local storage can write.
  return (
    <ContentWorkspace
      key={projectId + (ref ?? "")}
      projectId={projectId}
      search={ref ? { ...brief.data } : search}
    />
  );
}
