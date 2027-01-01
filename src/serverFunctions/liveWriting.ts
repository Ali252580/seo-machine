import { completeOutline } from "@/shared/articleStructure";
import { z } from "zod";
import {
  enabled,
  verifyPlan,
} from "@/server/features/content/writingV2/policy";
import { journal } from "@/db/writingJournal";
import { createServerFn } from "@tanstack/react-start";
import { article, liveInput, liveCap } from "@/shared/liveWriting";
import { requireProjectContext } from "./middleware";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { AppError } from "@/server/lib/errors";
import {
  assertUsageCreditsAvailable,
  hold,
  release,
  trackUsageCreditSpend,
} from "@/server/billing/subscription";
import { calculateUsageCharge } from "@/server/billing/usage-cost";
import {
  compose,
  type Receipt,
} from "@/server/features/content/writingV2/live";
import { db } from "@/db";
import { billingUsage } from "@/db/schema";
import { eq, and } from "drizzle-orm";
export const writeReviewedArticle = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(liveInput)
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { userId, userEmail, projectId, organizationId } = context;
    await requireWritingAccess(context.project, data);
    prepareOutline(data);
    if ((await getOptionalEnvValue("WRITING_V2_PAUSED")) === "1")
      return {
        error: "نگارش پولی متوقف است. نسخه‌های ثبت‌شده قابل بازیابی هستند.",
      } as const;
    if (
      data.mode === "deep" &&
      (await getOptionalEnvValue("WRITING_V2_DEEP")) !== "1"
    )
      return {
        error:
          "نقد عمیق برای این پروژه فعال نیست. حالت استاندارد را انتخاب کنید.",
      } as const;
    const key = (await getOptionalEnvValue("OPENAI_API_KEY"))?.trim();
    if (!key) return { error: "کلید رسمی OpenAI در دسترس نیست." } as const;

    const { activeEditorial } =
      await import("@/server/features/sam/writing-skills/editorial");
    const skills = await activeEditorial();
    const facts = await confirmedFacts(projectId);
    if (!readyForService(data.plan?.intent, facts))
      return {
        error: "برای صفحهٔ خدمت، محدودهٔ خدمات را در شناخت‌نامه تأیید کنید.",
      } as const;
    const customer = { userId, userEmail, projectId, organizationId };
    const cap = calculateUsageCharge(liveCap).credits;
    const { monthlyRemaining } = await assertUsageCreditsAvailable(
      organizationId,
      customer,
    );
    const admin = monthlyRemaining === Number.MAX_SAFE_INTEGER;
    const log = journal(context, data.requestId);
    const id = crypto.randomUUID();
    const start = await log.start(
      data,
      id,
      JSON.stringify([skills.revision, facts.map((r) => [r.key, r.revision])]),
    );
    if (!start.created)
      return {
        error: "درخواست تکراری است. وضعیت اجرای قبلی را ببینید.",
      } as const;
    // The scoped journal INSERT (unique scope + request) is the execution fence.
    try {
      if (!admin) await hold(customer, cap, id);
    } catch (e) {
      await log.settle(id, "released", 0);
      await log.step("paused");
      throw e;
    }
    if (data.mode === "patch" && data.parent) {
      try {
        await journal(context, data.parent).reservePatch(data);
      } catch {
        if (!admin) await release(id, customer);
        await log.settle(id, "released", 0);
        await log.step("paused");
        return {
          error: "نسخه تغییر کرده، بخش قفل شده یا نوبت اصلاح استفاده شده است.",
        } as const;
      }
    }
    let review = false;
    const receipts: Receipt[] = [];
    let result: Awaited<ReturnType<typeof compose>> | undefined;
    let error = "";
    try {
      result = await compose(data, key, receipts, log.step, {
        persist: async (receipt) => {
          await log.checkpoint(id, receipt);
        },
        skills: skills.rules,
        project: { market: context.project.locationCode, facts },
      });
      review = result.reviewCost;
      if (!review && !admin && !receipts.length) await release(id, customer);
      await log.pending(id, JSON.stringify({ result, receipts }));
    } catch (e) {
      const reason = e instanceof Error ? e.message : "unknown";
      const code = /^http(400|401|403|404|429)$/.test(reason)
        ? reason.slice(4)
        : "";
      review =
        !code && !["cancelled", "cap", "schema", "incomplete"].includes(reason);
      error = code
        ? "درخواست رسمی OpenAI پذیرفته نشد. کد " + code
        : reason === "cap"
          ? "حجم ورودی از سقف هزینه فراتر است."
          : reason === "schema" || reason === "incomplete"
            ? "خروجی کامل یا معتبر نبود."
            : "اجرا متوقف شد. پیش از تلاش دوباره وضعیت مصرف را بررسی کنید.";
      if (
        !receipts.length &&
        !admin &&
        (code || reason === "cap" || reason === "cancelled")
      )
        await release(id, customer);
    }
    const usd = receipts.reduce((v, r) => v + r.usd, 0);
    if (usd > liveCap) {
      await log.settle(id, "review", 0);
      await log.step("paused");
      return { error: "هزینه نیازمند تطبیق است." } as const;
    }
    let credits = 0;
    try {
      if (usd > 0) {
        const charged = await trackUsageCreditSpend({
          customer,
          customerId: organizationId,
          holdId: id,
          creditFeature: "agent",
          costUsd: usd,
          monthlyRemaining,
          properties: {
            provider: "openai",
            operation: "writing-v2",
            responses: receipts.map((r) => r.id),
          },
        });
        credits = charged.monthlyCredits + charged.topupCredits;
      }
    } catch {
      await log.settle(id, "review", 0);
      await log.step("paused");
      return {
        error: "تسویه قطعی نشد. وضعیت رسید را از تاریخچه بررسی کنید.",
      } as const;
    }
    await log.settle(
      id,
      review ? "review" : usd ? "settled" : "released",
      credits,
    );
    if (!result) {
      await log.step("paused");
      return { error } as const;
    }
    const completed = await log.step(
      "finished",
      result.draft,
      JSON.stringify({ result, receipts, credits }),
    );
    if (!completed)
      return { error: "اجرا لغو شد. مصرف مراحل انجام‌شده محاسبه شد." } as const;
    return { result, receipts, credits } as const;
  });

export const manageWriting = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.strictObject({
      projectId: z.string().uuid(),
      requestId: z.string().uuid(),
      action: z.union([
        z.literal("read"),
        z.literal("cancel"),
        z.object({
          version: z.number().int().positive(),
          change: z.union([
            z.object({ restore: z.number().int().positive() }),
            z.object({
              block: z.string().max(30),
              before: z.string().max(10000),
              after: z.string().trim().min(1).max(10000),
              lock: z.boolean(),
            }),
          ]),
        }),
      ]),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    if (context.projectId !== data.projectId) throw new AppError("FORBIDDEN");
    const log = journal(context, data.requestId);
    try {
      let run =
        data.action === "read"
          ? await log.get()
          : data.action === "cancel"
            ? (await log.cancel()).run
            : await log.edit(data.action.version, data.action.change);
      if (
        data.action === "read" &&
        run.execution &&
        !run.cancelled &&
        !run.result &&
        run.pendingResult &&
        run.phase === "paused"
      ) {
        const [debit] = await db
          .select({ credits: billingUsage.chargedCredits })
          .from(billingUsage)
          .where(
            and(
              eq(billingUsage.id, run.execution),
              eq(billingUsage.projectId, context.projectId),
              eq(billingUsage.organizationId, context.organizationId),
              eq(billingUsage.userId, context.userId),
            ),
          )
          .limit(1);
        if (debit) {
          const pending = z
            .object({
              result: z.object({ draft: article }).passthrough(),
              receipts: z.array(z.unknown()),
            })
            .parse(JSON.parse(run.pendingResult));
          await log.settle(run.execution, "settled", debit.credits);
          await log.step(
            "finished",
            pending.result.draft,
            JSON.stringify({ ...pending, credits: debit.credits }),
          );
          run = await log.get();
        }
      }
      const { execution: _execution, pendingResult: _pending, ...safe } = run;
      return { ok: true, run: safe } as const;
    } catch (e) {
      return {
        ok: false,
        code: e instanceof Error && e.message === "stale" ? 412 : 404,
      } as const;
    }
  });

export const writingOptions = createServerFn({ method: "GET" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().uuid() }))
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return {
      enabled: await enabled(context.project),
      research: (await getOptionalEnvValue("WRITING_RESEARCH_ENABLED")) === "1",
      deep: (await getOptionalEnvValue("WRITING_V2_DEEP")) === "1",
      paused: (await getOptionalEnvValue("WRITING_V2_PAUSED")) === "1",
    };
  });
export const writingEvents = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.strictObject({
      projectId: z.string().uuid(),
      requestId: z.string().uuid(),
      cursor: z.number().int().min(0).max(500),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    if (context.projectId !== data.projectId) throw new AppError("FORBIDDEN");
    const log = journal(context, data.requestId);
    const { eventsAfter } = await import("@/shared/writingEvents");
    let cursor = data.cursor;
    const encoder = new TextEncoder();
    let stopped = false;
    const start = Date.now();
    let heartbeat = start;
    // Short connections reauthorize on every reconnect. Send no article text.
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (stopped) return;
        const snapshot = await log.get();
        if (stopped) return;
        const time = Date.now();
        if (cursor !== snapshot.events.length || time - heartbeat >= 15000) {
          controller.enqueue(
            encoder.encode(eventsAfter(snapshot.events, cursor)),
          );
          cursor = snapshot.events.length;
          heartbeat = time;
        }
        if (
          snapshot.result ||
          snapshot.cancelled ||
          snapshot.phase === "paused" ||
          time - start > 29000
        ) {
          controller.close();
          return;
        }
        if (!stopped) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          if (!stopped) controller.enqueue(encoder.encode(": tick\n\n"));
        }
      },
      cancel() {
        stopped = true;
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  });

async function confirmedFacts(projectId: string) {
  const { getProjectContext } =
    await import("@/server/features/project-context/services/ProjectContextService");
  const { reliableSections } = await import("@/shared/siteProfile");
  const profile = await getProjectContext(projectId);
  const facts = reliableSections(profile.sections, profile.profile)
    .filter((r) => r.updatedBy === "user")
    .map((r) => ({
      key: r.key,
      content: r.content.trim().slice(0, 420),
      revision: String(r.updatedAt),
    }));
  return facts;
}
function readyForService(
  intent: string | undefined,
  facts: Awaited<ReturnType<typeof confirmedFacts>>,
) {
  return (
    intent !== "service" ||
    facts.some((r) => r.key === "business_overview" && r.content)
  );
}
async function requireWritingAccess(
  project: Parameters<typeof enabled>[0],
  data: z.infer<typeof liveInput>,
) {
  if (!(await enabled(project)) || !(await verifyPlan(project, data)))
    throw new AppError("FORBIDDEN");
  if (data.mode === "patch" && !data.target)
    throw new AppError("VALIDATION_ERROR");
}

function prepareOutline(data: z.infer<typeof liveInput>) {
  if (data.plan && data.mode !== "patch" && data.mode !== "quick") {
    data.plan = {
      ...data.plan,
      kind:
        data.plan.kind ?? (data.plan.intent === "service" ? "page" : "post"),
      outline: completeOutline(
        data.plan.outline,
        data.plan.settings?.language === "auto" || !data.plan.settings
          ? data.plan.locale
          : data.plan.settings.language,
        data.plan.settings,
      ),
    };
  }
}
