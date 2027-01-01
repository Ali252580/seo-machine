import { pageSchemaHints } from "./pageSchema";
import { z } from "zod";
export const proof = z.object({
  version: z.string(),
  schema: pageSchemaHints.optional(),
  brand: z.boolean(),
  contact: z.boolean(),
  h1: z.boolean(),
  identity: z.enum(["missing", "invalid", "conflict", "valid"]),
  idConflict: z.boolean(),
  ids: z.array(z.string().max(300)).max(8).optional(),
  answer: z.boolean(),
  confirmedAnswer: z.boolean(),
  snippetBlocked: z.boolean(),
});
export type Proof = z.infer<typeof proof>;
