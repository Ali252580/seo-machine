import { z } from "zod";
const cachedKeywordRowSchema = z.object({
  keyword: z.string(),
  fromGoogleSuggest: z.boolean().optional(),
  iranResearch: z.boolean().optional(),
  fromGoogleAds: z.boolean().optional(),
  searchVolume: z.number().nullable(),
  trend: z.array(
    z.object({
      year: z.number(),
      month: z.number(),
      searchVolume: z.number(),
    }),
  ),
  cpc: z.number().nullable(),
  competition: z.number().nullable(),
  keywordDifficulty: z.number().nullable(),
  intent: z.enum([
    "informational",
    "commercial",
    "transactional",
    "navigational",
    "unknown",
  ]),
});

const sourceAttemptSchema = z.object({
  source: z.enum([
    "related",
    "suggestions",
    "ideas",
    "google_ads",
    "google_suggest",
  ]),
  rowCount: z.number(),
  nonSeedCount: z.number(),
});

export const cachedResultSchema = z.object({
  rows: z.array(cachedKeywordRowSchema),
  source: z.enum([
    "related",
    "suggestions",
    "ideas",
    "google_ads",
    "google_suggest",
  ]),
  usedFallback: z.boolean(),
  diagnostics: z.object({
    requestedMode: z.enum(["auto", "related", "suggestions", "ideas"]),
    threshold: z.number(),
    sourceAttempts: z.array(sourceAttemptSchema),
  }),
});
