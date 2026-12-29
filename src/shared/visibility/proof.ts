import { z } from "zod";
export const proof = z.object({
  version: z.string(),
  brand: z.boolean(),
  contact: z.boolean(),
  h1: z.boolean(),
  identity: z.enum(["missing", "invalid", "conflict", "valid"]),
  idConflict: z.boolean(),
  answer: z.boolean(),
  confirmedAnswer: z.boolean(),
  snippetBlocked: z.boolean(),
});
export type Proof = z.infer<typeof proof>;
