import { writingProfileNames } from "./writingProfiles";
import { z } from "zod";

export const MAX_ARTICLE_OUTLINE_LENGTH = 1500;
export const MAX_SAM_ARTICLE_PROMPT_LENGTH = 16_000;

export const samMessageInput = z
  .object({
    projectId: z.string().min(1),
    sessionId: z.string().uuid(),
    text: z.string().trim().min(1).max(MAX_SAM_ARTICLE_PROMPT_LENGTH),
    article: z.boolean().optional(),
    articleProfile: z.enum(writingProfileNames).optional(),
  })
  .refine((data) => data.article || data.text.length <= 4_000, {
    path: ["text"],
    message: "Chat messages must not exceed 4000 characters",
  });
