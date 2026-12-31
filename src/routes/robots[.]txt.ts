import { createFileRoute } from "@tanstack/react-router";
import { robots, previewBuild } from "@/shared/publicSite";
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(robots(), {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=600",
            ...(previewBuild ? { "X-Robots-Tag": "noindex" } : {}),
          },
        }),
    },
  },
});
