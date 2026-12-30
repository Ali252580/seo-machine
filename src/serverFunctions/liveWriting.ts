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
    const key = (await getOptionalEnvValue("OPENAI_API_KEY"))?.trim();
    if (!key) return { error: "کلید رسمی OpenAI در دسترس نیست." } as const;
    const customer = { userId, userEmail, projectId, organizationId };
    const cap = calculateUsageCharge(liveCap).credits;
    const { monthlyRemaining } = await assertUsageCreditsAvailable(
      organizationId,
      customer,
    );
    const admin = monthlyRemaining === Number.MAX_SAFE_INTEGER;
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
    if (!admin) await hold(customer, cap, id);
    const receipts: Receipt[] = [];
    let result: Awaited<ReturnType<typeof compose>> | undefined;
    let error = "";
    try {
      result = await compose(data, key, receipts);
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
      if (!receipts.length && !admin && (code || reason === "cap"))
        await release(id);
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
    if (!result) return { error } as const;
    return { result, receipts, credits } as const;
  });
