import { createFileRoute } from "@tanstack/react-router";
import { sitemap, previewBuild } from "@/shared/publicSite";
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: () =>
        new Response(sitemap(), {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=600",
            ...(previewBuild ? { "X-Robots-Tag": "noindex" } : {}),
          },
        }),
    },
  },
});
