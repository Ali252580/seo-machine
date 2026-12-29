import { z } from "zod";
const entry = z.object({ loc: z.unknown() }).catch({ loc: undefined });
export const sitemapDocument = z.object({
  urlset: z.object({ url: z.array(entry).optional() }).optional(),
  sitemapindex: z.object({ sitemap: z.array(entry).optional() }).optional(),
});
