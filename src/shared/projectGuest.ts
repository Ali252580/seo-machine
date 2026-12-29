import { z } from "zod";
import { reasonSchema } from "./adminActions";
const id = z.string().min(1).max(255);
const base = z.object({ org: id, project: id, reason: reasonSchema });
export const grantChange = z.discriminatedUnion("op", [
  base.extend({
    op: z.literal("share"),
    email: z.string().trim().toLowerCase().email().max(254),
    days: z.union([z.literal(1), z.literal(7), z.literal(30), z.literal(90)]),
  }),
  base.extend({ op: z.literal("revoke"), id: z.uuid() }),
]);
export type GrantChange = z.infer<typeof grantChange>;
