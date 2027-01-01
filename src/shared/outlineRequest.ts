import { z } from "zod";

// Older editors send the full project notes (1000 characters plus attribution).
// Limit the outline context only, preserving the underlying project profile.
export const outlineBrand = z
  .array(
    z
      .string()
      .max(1100)
      .transform((note) => note.slice(0, 400)),
  )
  .max(4);
export const outlineRequest = z.object({
  projectId: z.string().min(1),
  keyword: z.string().trim().min(2).max(100),
  title: z.string().max(180),
  format: z.string().max(100),
  brief: z.string().max(400),
  brand: outlineBrand,
  evidence: z.string().max(1200),
  currentPageText: z.string().max(1800).optional(),
  sources: z
    .array(
      z.object({
        host: z.string().max(255),
        title: z.string().max(140),
        excerpt: z.string().max(1000),
        commercial: z.boolean(),
      }),
    )
    .min(2)
    .max(5),
});
