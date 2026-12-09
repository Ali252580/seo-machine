import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SamChat } from "@/client/features/sam/SamChat";

const samSearchSchema = z.object({
  // Active session id. Omitted until a session is selected/created.
  s: z.string().optional(),
  task: z
    .enum(["search-console", "priorities", "clusters"])
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute("/_project/p/$projectId/sam")({
  validateSearch: samSearchSchema,
  component: SamRoute,
});

function SamRoute() {
  const { projectId } = Route.useParams();
  const { s, task } = Route.useSearch();
  return (
    <SamChat
      key={projectId}
      projectId={projectId}
      activeSessionId={s}
      initialTask={task}
    />
  );
}
