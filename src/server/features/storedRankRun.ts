import { z } from "zod";
import { targetSchema, type Run } from "@/shared/liveRank";
const snapshotSchema = z.object({
  state: z.enum(["FOUND", "NOT_IN_OBSERVED_RANGE", "PARTIAL"]),
  rank: z.number().nullable(),
  url: z.string().nullable(),
  hits: z.array(z.object({ position: z.number(), url: z.string() })),
  complete: z.boolean(),
  count: z.number(),
  observedAt: z.string(),
  city: z.string(),
  device: z.enum(["mobile", "desktop"]),
  country: z.string(),
  evidence: z.enum(["list", "found", "missing"]),
  source: z.enum(["IRAN_VPS", "USER_CONFIRMED"]),
  version: z.number(),
  locationVerification: z.enum(["BROWSER_TARGET", "SELF_REPORTED"]),
});
const storedRun = z.object({
  id: z.string(),
  target: targetSchema,
  created: z.string(),
  finished: z.string().optional(),
  started: z.string().optional(),
  lease: z.string().optional(),
  retryAt: z.number().optional(),
  retried: z.boolean().optional(),
  error: z
    .enum([
      "GOOGLE_RATE_LIMIT",
      "GOOGLE_CHALLENGE",
      "TIMEOUT",
      "UNREADABLE",
      "BROWSER_ERROR",
    ])
    .optional(),
  snapshot: snapshotSchema.optional(),
});
export function parseStoredRun(content: string): Run {
  return storedRun.parse(JSON.parse(content));
}
