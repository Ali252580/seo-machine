import { reconcileInterrupted } from "@/server/features/sam/automationJournal";
import { scheduledSearchMonitor } from "@/server/features/gsc/searchMonitor";
import { createFileRoute } from "@tanstack/react-router";
import { withPgClient } from "@/db";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { runFixMonitor } from "@/server/features/sam/fixQueue";
import { runDuePeriodicRecommendations } from "@/server/features/sam/periodicRecommendations";
import { runDueAutomaticSkills } from "@/server/features/sam/automaticSkills";

export const Route = createFileRoute("/api/recommendations/tick")({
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
        const { tickSpeed } = await import("@/server/features/speed/runner");
        if (new URL(request.url).searchParams.get("speed") === "1")
          return Response.json(await withPgClient(tickSpeed));
        const { waitUntil: background } = await import("cloudflare:workers");
        background(withPgClient(tickSpeed));
        if (process.env.VERCEL === "1" || process.env.AUDIT_RUNNER === "node") {
          const { waitUntil } = await import("cloudflare:workers");
          waitUntil(scheduledSearchMonitor());
          waitUntil(
            withPgClient(async () => {
              const { runPendingNodeAudits } =
                await import("@/server/features/audit/services/nodeAuditRunner");
              return runPendingNodeAudits();
            }),
          );
        }
        const { scheduledWalletCheck } =
          await import("@/server/billing/daily-wallet");
        await withPgClient(scheduledWalletCheck);
        await withPgClient(reconcileInterrupted);
        const result = await withPgClient(async () => {
          const [recommendations, skills] = await Promise.all([
            runDuePeriodicRecommendations(),
            runDueAutomaticSkills(),
            runFixMonitor(),
          ]);
          return { recommendations, skills };
        });
        return Response.json(result);
      },
    },
  },
});
