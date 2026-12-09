import { getTextModel } from "@/server/lib/text-model";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScopedSchema = z.object({ projectId: z.string().min(1) });

type SamAccessStatus = {
  enabled: boolean;
  reason: "missing_key" | "missing_database" | null;
  runtime: "vercel" | "cloudflare";
};

// The client picks the Vercel HTTP or Cloudflare DO transport from this status.
// Never disclose the API key or database URL, only whether each is present.
export const getSamAccessSetupStatus = createServerFn({ method: "GET" })
  .middleware(requireProjectContext)
  .validator(projectScopedSchema)
  .handler(async (): Promise<SamAccessStatus> => {
    const isVercel =
      (await getOptionalEnvValue("VERCEL")) === "1" ||
      import.meta.env.MODE === "vercel";
    const runtime = isVercel ? "vercel" : "cloudflare";
    if (isVercel && !(await getOptionalEnvValue("DATABASE_URL"))) {
      return {
        enabled: false,
        reason: "missing_database",
        runtime,
      };
    }
    if (!(await getTextModel())) {
      return {
        enabled: false,
        reason: "missing_key",
        runtime,
      };
    }
    return {
      enabled: true,
      reason: null,
      runtime,
    };
  });
