import { z } from "zod";
import { reasonSchema } from "./adminActions";
export const directoryInput = z.object({
  view: z.enum(["users", "organizations"]),
  id: z.string().min(1).max(255).optional(),
  q: z.string().max(256).default(""),
  group: z.enum(["all", "used", "unused", "empty", "setup"]).catch("all"),
  status: z.enum(["all", "enabled", "disabled", "pending"]).catch("all"),
  role: z.enum(["all", "user", "admin", "support", "finance"]).catch("all"),
  order: z.enum(["new", "cost", "name", "activity"]).catch("new"),
  page: z.coerce.number().int().min(1).max(10000000).catch(1),
});

export const viewFilters = directoryInput.omit({ id: true, page: true });
export const viewChange = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("add"),
    name: z.string().trim().min(1).max(64),
    filters: viewFilters,
  }),
  z.object({ op: z.literal("remove"), id: z.string().uuid() }),
]);
export const exclusionChange = z.object({
  uid: z.string().min(1).max(255),
  exclude: z.boolean(),
  reason: reasonSchema,
});
