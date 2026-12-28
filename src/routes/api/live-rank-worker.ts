import { createFileRoute } from "@tanstack/react-router";
import { handleWorker } from "@/server/features/liveRankQueue";
export const Route = createFileRoute("/api/live-rank-worker")({
  server: { handlers: { POST: ({ request }) => handleWorker(request) } },
});
