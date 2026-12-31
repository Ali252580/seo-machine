import { z } from "zod";
import { journal } from "@/db/writingJournal";
import { createServerFn } from "@tanstack/react-start";
import { liveInput, liveCap, pilotProject } from "@/shared/liveWriting";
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
import { adminLocks } from "@/db/schema";
export const writeReviewedArticle = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(liveInput)
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    const { userId, userEmail, projectId, organizationId } = context;
    if (
      projectId !== pilotProject ||
      data.projectId !== projectId ||
      context.project.domain
        ?.toLowerCase()
        .replace(/^https?:\/\//, "")
        .split("/")[0]
        .replace(/^www\./, "") !== "aramax24.ir"
    )
      throw new AppError("FORBIDDEN");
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
    const customer = { userId, userEmail, projectId, organizationId };
    const cap = calculateUsageCharge(liveCap).credits;
    const { monthlyRemaining } = await assertUsageCreditsAvailable(
      organizationId,
      customer,
    );
    const admin = monthlyRemaining === Number.MAX_SAFE_INTEGER;
    const log = journal(context, data.requestId);
    const start = await log.start(data);
    if (!start.created)
      return {
        error: "درخواست تکراری است. وضعیت اجرای قبلی را ببینید.",
      } as const;
    const id = crypto.randomUUID();
    const claimed = await db
      .insert(adminLocks)
      .values({
        target: "writing-v2:" + projectId + ":" + data.requestId,
        stamp: id,
      })
      .onConflictDoNothing()
      .returning({ stamp: adminLocks.stamp });
    if (!claimed.length)
      return { error: "این درخواست قبلاً ثبت شده است." } as const;
    if (data.mode === "patch" && data.parent) {
      try {
        await journal(context, data.parent).reservePatch(data);
      } catch {
        await log.step("paused");
        return {
          error: "نسخه تغییر کرده، بخش قفل شده یا نوبت اصلاح استفاده شده است.",
        } as const;
      }
    }
    if (!admin) await hold(customer, cap, id);
    const receipts: Receipt[] = [];
    let result: Awaited<ReturnType<typeof compose>> | undefined;
    let error = "";
    try {
      result = await compose(data, key, receipts, log.step);
    } catch (e) {
      const reason = e instanceof Error ? e.message : "unknown";
      const code = /^http(400|401|403|404|429)$/.test(reason)
        ? reason.slice(4)
        : "";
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
    if (usd > liveCap) return { error: "هزینه نیازمند تطبیق است." } as const;
    let credits = 0;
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
      projectId: z.literal(pilotProject),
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
      const run =
        data.action === "read"
          ? await log.get()
          : data.action === "cancel"
            ? (await log.cancel()).run
            : await log.edit(data.action.version, data.action.change);
      return { ok: true, run } as const;
    } catch (e) {
      return {
        ok: false,
        code: e instanceof Error && e.message === "stale" ? 412 : 404,
      } as const;
    }
  });

export const writingOptions = createServerFn({ method: "GET" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.literal(pilotProject) }))
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return {
      deep:
        context.projectId === pilotProject &&
        (await getOptionalEnvValue("WRITING_V2_DEEP")) === "1",
      paused: (await getOptionalEnvValue("WRITING_V2_PAUSED")) === "1",
    };
  });
export const writingEvents = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.strictObject({
      projectId: z.literal(pilotProject),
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
