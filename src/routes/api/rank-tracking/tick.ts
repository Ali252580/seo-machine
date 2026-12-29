import { scheduledSearchMonitor } from "@/server/features/gsc/searchMonitor";
import { createFileRoute } from "@tanstack/react-router";
import { withPgClient } from "@/db";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { runScheduledRankChecks } from "@/server/features/rank-tracking/services/scheduledRankChecks";

export const Route = createFileRoute("/api/rank-tracking/tick")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const secret = await getOptionalEnvValue("CRON_SECRET");
        if (
          !secret ||
          request.headers.get("authorization") !== `Bearer ${secret}`
        ) {
          return new Response("Unauthorized", { status: 401 });
        }
        if (process.env.VERCEL !== "1")
          return new Response(null, { status: 404 });
        const { waitUntil } = await import("cloudflare:workers");
        waitUntil(scheduledSearchMonitor());
        const { scheduledWalletCheck } =
          await import("@/server/billing/daily-wallet");
        await withPgClient(scheduledWalletCheck);
        const result = await withPgClient(() =>
          runScheduledRankChecks("vercel"),
        );
        return Response.json(result, {
          headers: { "Cache-Control": "no-store" },
        });
      },
    },
  },
});
