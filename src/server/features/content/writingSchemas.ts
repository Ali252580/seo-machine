import { z } from "zod";
export const selectionSchema = z.object({
  indices: z.array(z.number().int().nonnegative()).max(3),
});
export const headlineSchema = z.object({
  proposal: z
    .object({
      title: z.string().trim().min(5).max(180),
      angle: z.string().trim().min(1).max(350),
    })
    .nullable(),
  existingIndex: z.number().int().nonnegative().nullable(),
});
