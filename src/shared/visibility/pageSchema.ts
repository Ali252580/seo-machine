import { z } from "zod";

// Compact, public structural hints only. Never retain the site's JSON-LD graph.
export const pageSchemaHints = z.object({
  generator: z.enum(["yoast", "rankmath", "saswp", "other"]).optional(),
  pageId: z.string().max(600).optional(),
  siteId: z.string().max(600).optional(),
  organizationId: z.string().max(600).optional(),
  pageType: z
    .enum([
      "WebPage",
      "CollectionPage",
      "AboutPage",
      "ContactPage",
      "ProfilePage",
      "ItemPage",
      "FAQPage",
    ])
    .optional(),
  issue: z.enum(["name", "origin", "visibility", "multiple"]).optional(),
  excluded: z.boolean().optional(),
  article: z.boolean().optional(),
});
export type PageHints = z.infer<typeof pageSchemaHints>;
