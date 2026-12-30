import { z } from "zod";
export const decisionInput = z.object({
  projectId: z.string().min(1),
  source: z.enum(["proposal", "gsc"]),
  id: z.string().max(512),
  snapshot: z.string().max(100),
  revision: z.number().int().min(0),
  action: z.enum(["approve", "reject", "assign", "done", "cancel", "recheck"]),
});
