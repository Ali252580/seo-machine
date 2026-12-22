import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { AppError } from "@/server/lib/errors";
import {
  checkUsageCreditsDepleted,
  trackUsageCreditSpend,
} from "@/server/billing/subscription";
import { uploadWordPressArticleImage } from "@/server/features/wordpress/WordPressService";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  decodeGeneratedImage,
  isArticleImageMime,
} from "@/server/features/wordpress/generatedImage";

import { requestArticleImage } from "@/server/features/content/requestArticleImage";

export const generateArticleImage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      prompt: z.string().trim().min(20).max(1200),
      altText: z.string().trim().max(250).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const customer = {
      userId: context.userId,
      userEmail: context.userEmail,
      organizationId: context.organizationId,
      projectId: context.projectId,
    };
    const balance = await checkUsageCreditsDepleted(customer);
    if (balance.depleted) throw new AppError("INSUFFICIENT_CREDITS");
    const [openrouter, openai] = await Promise.all([
      getOptionalEnvValue("OPENROUTER_API_KEY"),
      getOptionalEnvValue("OPENAI_API_KEY"),
    ]);
    const { encoded, mediaType, cost, provider, model, attempts } =
      await requestArticleImage(data.prompt, { openrouter, openai });
    // Billing runs once, outside the provider retry loop.
    if (typeof cost === "number" && Number.isFinite(cost) && cost > 0) {
      await trackUsageCreditSpend({
        customer,
        customerId: context.organizationId,
        creditFeature: "agent",
        costUsd: cost,
        monthlyRemaining: balance.monthlyRemaining,
        properties: { provider, model, action: "article_image" },
      });
    } else if (cost == null) {
      console.warn("[article-image] missing usage cost", { provider, model });
    }
    // Review happens before a separate upload action; no CMS write here.
    return {
      attempts,
      id: 0,
      url: "",
      preview: `data:${mediaType};base64,${encoded}`,
      mediaType,
    };
  });

export const uploadReviewedArticleImage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      image: z.string().max(2_700_000),
      altText: z.string().trim().min(5).max(250),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const match =
      /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
        data.image,
      );
    if (!match) throw new AppError("VALIDATION_ERROR", "Invalid image data.");
    const mediaType = match[1];
    if (!isArticleImageMime(mediaType))
      throw new AppError("VALIDATION_ERROR", "Unsupported image type.");
    return uploadWordPressArticleImage(
      context.projectId,
      decodeGeneratedImage(match[2], mediaType),
      mediaType,
      data.altText,
    );
  });
