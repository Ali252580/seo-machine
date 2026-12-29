import { z } from "zod";
import { reasonSchema } from "./adminActions";
const id = z.string().min(1).max(255);
const base = z.object({ target: id, reason: reasonSchema });
export const recoverySchema = z.discriminatedUnion("kind", [
  base.extend({
    kind: z.literal("logout"),
    ids: z
      .array(id)
      .min(1)
      .max(10)
      .refine((ids) => new Set(ids).size === ids.length),
  }),
  base.extend({
    kind: z.literal("reconnect"),
    project: id,
    org: id,
    domain: z.string().min(1).max(512),
  }),
]);
export type Recovery = z.infer<typeof recoverySchema>;
