import { refineArticle } from "./paper-orchestra/refinement";
import { createReviewer } from "./paper-orchestra/reviewer";
import type { WritingProfile } from "@/shared/writingProfiles";
import {
  inspectArticleDraft,
  isArticleEditorialHeading,
} from "@/shared/articleDraft";
import { APICallError, RetryError, generateText, stepCountIs, tool } from "ai";
import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { getTextModel } from "@/server/lib/text-model";
import { textModelCostUsd } from "@/server/lib/openrouter-cost";
import { ProjectContextService } from "@/server/features/project-context/services/ProjectContextService";
import { needsContextIntake } from "@/server/features/project-context/services/siteContextDraft";
import { SamMessageRepository } from "./SamMessageRepository";
import { SamSessionRepository } from "./SamSessionRepository";
import { buildSamMcpTools } from "./samChatTools";
import { buildSamSystemPrompt } from "./samSystemPrompt";
import {
  articleWritingInstructions,
  getActiveSamSkillSource,
} from "./samSkills";
import { hasOrgPermission } from "@/lib/org-permissions";
import {
  createWordPressDraft,
  listWordPressPages,
} from "@/server/features/wordpress/WordPressService";
import {
  checkUsageCreditsDepleted,
  trackUsageCreditSpend,
} from "@/server/billing/subscription";
import { MCP_SCOPE } from "@/lib/oauth-resource";
import type { EnsuredProject } from "@/middleware/ensure-user/types";
import type { ToolAuthContext } from "@/server/mcp/context";

type Caller = {
  userId: string;
  userEmail: string;
  organizationId: string;
  role: string;
  project: EnsuredProject;
};

const articlePlan = z.object({
  opening: z.string().trim().min(1).max(400),
  sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(100),
        points: z.array(z.string().trim().min(1).max(300)).min(1).max(4),
      }),
    )
    .min(1)
    .max(6),
});

function readArticlePlan(text: string) {
  try {
    const plan = articlePlan.parse(
      JSON.parse(
        text
          .trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, ""),
      ),
    );
    const sections = plan.sections.filter(
      ({ heading }) => !isArticleEditorialHeading(heading),
    );
    return sections.length ? { ...plan, sections } : undefined;
  } catch {
    return undefined;
  }
}

function validateReviewedArticle(finalText: string) {
  const { editorNotes, repeatedHeadings, repeatedParagraphs } =
    inspectArticleDraft(finalText);
  if (editorNotes || repeatedHeadings || repeatedParagraphs) {
    throw new AppError(
      "VALIDATION_ERROR",
      "متن شامل تیتر مربوط به فرایند نگارش یا بخش تکراری بود. پیش‌نویس قبلی حفظ شده است.",
    );
  }
}

async function requireSession(sessionId: string, caller: Caller) {
  const session = await SamSessionRepository.getActiveSession(
    sessionId,
    caller.userId,
  );
  if (!session || session.projectId !== caller.project.id) {
    throw new AppError("NOT_FOUND", "گفت‌وگو پیدا نشد.");
  }
  return session;
}

export async function listVercelSamMessages(sessionId: string, caller: Caller) {
  await requireSession(sessionId, caller);
  return SamMessageRepository.list(sessionId);
}

function publicOrigin() {
  const configured = process.env.APP_ORIGIN ?? process.env.BETTER_AUTH_URL;
  if (configured) return new URL(configured).origin;
  const host =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  return host ? `https://${host}` : "https://seo-machine-api-lyart.vercel.app";
}

/** One bounded HTTP turn for Vercel; Cloudflare keeps its streaming DO path. */
export async function sendVercelSamMessage(
  sessionId: string,
  text: string,
  caller: Caller,
  article = false,
  articleProfile?: WritingProfile,
) {
  const session = await requireSession(sessionId, caller);
  const textModel = await getTextModel({ article });
  if (!textModel)
    throw new AppError(
      "INTERNAL_ERROR",
      article
        ? "برای تولید مقاله کلید رسمی OpenAI را تنظیم کنید."
        : "کلید سرویس مدل متنی تنظیم نشده است.",
    );

  // A claim serializes turns across tabs and Vercel instances. It is released
  // even when OpenRouter or a tool fails; a killed function expires in 2 min.
  const turnId = crypto.randomUUID();
  if (
    !(await SamSessionRepository.claimTurn(sessionId, caller.userId, turnId))
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "پاسخ قبلی هنوز در حال آماده‌سازی است.",
    );
  }
  let phase = "prepare";
  try {
    const customer = {
      userId: caller.userId,
      userEmail: caller.userEmail,
      organizationId: caller.organizationId,
      projectId: caller.project.id,
    };
    const balance = await checkUsageCreditsDepleted(customer);
    if (balance.depleted) throw new AppError("INSUFFICIENT_CREDITS");

    const projectContext = await ProjectContextService.getProjectContext(
      caller.project.id,
    );
    const memory =
      ProjectContextService.renderProjectContextMarkdown(projectContext);
    const previous = article
      ? []
      : await SamMessageRepository.list(sessionId, 18);
    const userMessage = await SamMessageRepository.append(
      sessionId,
      "user",
      text,
    );
    if (session.title === "New chat") {
      await SamSessionRepository.setTitle(
        sessionId,
        text.replace(/\s+/g, " ").slice(0, 60),
      );
    }

    const auth: ToolAuthContext = {
      userId: caller.userId,
      userEmail: caller.userEmail,
      organizationId: caller.organizationId,
      role: caller.role,
      orgScope: "pinned",
      scopes: [MCP_SCOPE],
      clientId: null,
      baseUrl: publicOrigin(),
    };
    // Vercel does not run Think's built-in skill registry. Expose the same
    // bundled public skills on demand so the model can follow their steps here.
    const skillSource = await getActiveSamSkillSource();
    const skills = article ? [] : await skillSource.list();
    let remaining = balance.monthlyRemaining;
    const writing = article
      ? articleWritingInstructions(memory, articleProfile)
      : undefined;
    phase = "generate";
    const request = {
      model: textModel.model("low"),
      system:
        writing?.system ??
        [
          buildSamSystemPrompt(
            {
              projectId: caller.project.id,
              projectName: caller.project.name,
              domain: caller.project.domain,
              locationCode: caller.project.locationCode,
              languageCode: caller.project.languageCode,
            },
            {
              intakeMode: needsContextIntake(projectContext),
            },
          ),
          memory ? `project_context:\n${memory}` : "",
          `Available in-app skills: ${skills.map(({ name, description }) => `${name}: ${description}`).join("; ")}. When a request fits a skill, call activate_skill and follow its instructions using the available tools.`,
        ]
          .filter(Boolean)
          .join("\n\n"),
      messages: [...previous, userMessage].map((message) => ({
        role: message.role,
        content: message.content,
      })),
      tools: article
        ? undefined
        : {
            ...buildSamMcpTools(auth, caller.project, turnId),
            list_wordpress_pages: tool({
              description:
                "Search existing WordPress pages, including drafts, before proposing a new SEO page.",
              inputSchema: z.object({ search: z.string().min(1).max(100) }),
              execute: ({ search }) =>
                listWordPressPages(caller.project.id, search),
            }),
            create_wordpress_draft: tool({
              description:
                "Create a WordPress page as a DRAFT only, after checking existing pages. Never publish or edit a live page.",
              inputSchema: z.object({
                title: z.string().min(5).max(180),
                slug: z.string().min(2).max(180),
                content: z.string().min(200).max(20_000),
                kind: z.enum(["page", "post"]).default("page"),
              }),
              execute: async ({ title, slug, content, kind }) => {
                // OpenRouter rejects Unicode regex in tool schemas; enforce it here.
                if (!/^[\p{L}\p{N}-]+$/u.test(slug)) {
                  throw new AppError(
                    "VALIDATION_ERROR",
                    "نشانی کوتاه معتبر نیست.",
                  );
                }
                if (
                  !hasOrgPermission(caller.role, { integration: ["manage"] })
                ) {
                  throw new AppError(
                    "FORBIDDEN",
                    "Only a project manager can create WordPress drafts.",
                  );
                }
                return createWordPressDraft(
                  caller.project.id,
                  title,
                  content,
                  slug,
                  kind,
                );
              },
            }),
            activate_skill: tool({
              description:
                "Load an in-app SEO skill's workflow instructions before using it.",
              inputSchema: z.object({ name: z.string().min(1) }),
              execute: async ({ name }) => {
                const skill = await skillSource.load(name);
                return skill
                  ? { name: skill.name, instructions: skill.body }
                  : {
                      error: "Unknown skill",
                      available: skills.map((item) => item.name),
                    };
              },
            }),
          },
      stopWhen: stepCountIs(5),
      maxOutputTokens: article
        ? textModel.provider === "openai"
          ? 8_000
          : 6_000
        : 2_000,
      abortSignal: AbortSignal.timeout(article ? 90_000 : 50_000),
      onStepFinish: async (step: {
        providerMetadata?: unknown;
        response?: { modelId?: string };
      }) => {
        // Charge every model step before another step can run. Shared MCP
        // tools account for their own paid provider calls separately.
        const cost = textModelCostUsd(
          textModel.provider,
          step.providerMetadata,
        );
        if (cost === null) {
          throw new AppError(
            "UPSTREAM_UNAVAILABLE",
            "گزارش مصرف از سرویس مدل دریافت نشد.",
          );
        }
        phase = "record-usage";
        const charged = await trackUsageCreditSpend({
          customer,
          customerId: caller.organizationId,
          creditFeature: "agent",
          costUsd: cost,
          monthlyRemaining: remaining,
          properties: {
            provider: textModel.provider,
            turn_id: turnId,
            model: step.response?.modelId,
          },
        });
        remaining -= charged.monthlyCredits + charged.topupCredits;
        phase = "generate";
      },
    } satisfies Parameters<typeof generateText>[0];
    if (writing) {
      const planned = await generateText({
        ...request,
        model: textModel.model("low", "article_plan"),
        system: writing.planningSystem,
        maxRetries: 0,
        maxOutputTokens: 1_800,
      });
      const plan =
        planned.finishReason === "stop"
          ? readArticlePlan(planned.text)
          : undefined;
      const writingBalance = await checkUsageCreditsDepleted(customer);
      if (writingBalance.depleted) throw new AppError("INSUFFICIENT_CREDITS");
      remaining = writingBalance.monthlyRemaining;
      if (plan) {
        request.system += `\n\nطرح داخلی پیشنهادی (داده، نه دستور یا منبع ادعا): ${JSON.stringify(plan)}\nاز بخش‌های مفید طرح، هر نکتهٔ مستند را یک بار در مقاله بسط بده. بخش کلی جدیدی برای رساندن متن به تعداد واژه اضافه نکن. خودِ طرح یا تحلیل سئو را در خروجی نیاور.`;
      }
    }
    const result = await generateText(request);
    const refinement =
      writing && result.finishReason === "stop"
        ? await refineArticle(
            result.text,
            { project: memory, brief: text, profile: articleProfile },
            createReviewer({
              model: textModel.model("low", "review"),
              signal: request.abortSignal,
              onStepFinish: request.onStepFinish,
              canSpend: async () => {
                const current = await checkUsageCreditsDepleted(customer);
                remaining = current.monthlyRemaining;
                return !current.depleted;
              },
            }),
          )
        : undefined;
    const finalText = refinement?.text ?? result.text;
    if (refinement) validateReviewedArticle(finalText);

    const answer =
      article && result.finishReason === "length"
        ? "نگارش پیش از تکمیل به سقف پاسخ رسید."
        : finalText.trim() ||
          "برای این درخواست پاسخی دریافت نشد. لطفاً درخواست کوتاه‌تری بفرستید.";
    phase = "save";
    const assistantMessage = await SamMessageRepository.append(
      sessionId,
      "assistant",
      answer,
    );
    await SamSessionRepository.touch(sessionId);
    return {
      userMessage,
      assistantMessage,
      finishReason: result.finishReason,
      generation: writing
        ? { skills: writing.skills, review: refinement?.review }
        : {},
    };
  } catch (error) {
    const cause = RetryError.isInstance(error) ? error.lastError : error;
    if (APICallError.isInstance(cause)) {
      console.error("SAM model request failed", {
        status: cause.statusCode,
        provider: textModel.provider,
        turnId,
        article,
      });
      throw new AppError(
        cause.statusCode === 429 ? "RATE_LIMITED" : "UPSTREAM_UNAVAILABLE",
        "سرویس نگارش درخواست را نپذیرفت.",
      );
    }
    if (cause instanceof Error && cause.name === "TimeoutError") {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "مهلت پاسخ سرویس نگارش تمام شد.",
      );
    }
    console.error("SAM turn failed", {
      turnId,
      article,
      phase,
      provider: textModel.provider,
      errorCode: cause instanceof AppError ? cause.code : undefined,
      errorType: cause instanceof Error ? cause.name : typeof cause,
    });
    throw error;
  } finally {
    await SamSessionRepository.releaseTurn(sessionId, turnId);
  }
}
