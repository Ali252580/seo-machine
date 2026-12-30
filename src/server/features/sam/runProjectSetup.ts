import { digest } from "./auditValidity";
import { markProviderRequest } from "@/server/billing/runCredits";
import { scrub, safeResponse } from "./automationTrust";
import { AppError, asAppError } from "@/server/lib/errors";
import { generateText } from "ai";
import { db } from "@/db";
import { projectKeyPages } from "@/db/schema";
import { ProjectContextService } from "@/server/features/project-context/services/ProjectContextService";
import { normalizeKeyPageUrl } from "@/server/features/project-context/services/contextUpdateOps";
import { projectSearch } from "@/server/features/content/pillarSearchConsole";
import {
  trackUsageCreditSpend,
  checkUsageCreditsDepleted,
  type BillingCustomerContext,
} from "@/server/billing/subscription";
import { getTextModel } from "@/server/lib/text-model";
import { textModelCostUsd } from "@/server/lib/openrouter-cost";
import {
  collectSetupPages,
  pageKey,
  setupInput,
  setupPrompt,
  selectedPages,
} from "./setupPages";
import type { SkillRun } from "@/shared/automaticSkills";

type Params = {
  projectId: string;
  domain: string | null;
  customer: BillingCustomerContext;
  used: string[];
  beforeCall: () => Promise<void>;
  canSave: () => Promise<boolean>;
};
const count = (n: number) => n.toLocaleString("fa-IR");
export async function searchSetupPages(projectId: string, domain: string) {
  const source = await projectSearch(projectId, domain);
  const rows = await source.fetchRows({
    dateRange: "last_28_days",
    dimensions: ["page"],
    rowLimit: 100,
  });
  const urls = (rows ?? []).flatMap((r) =>
    r.keys?.[0] && pageKey(r.keys[0], domain) ? [r.keys[0]] : [],
  );
  const note =
    source.status === "disconnected"
      ? "برای پروژه سایتی در سرچ کنسول انتخاب نشده است."
      : source.status === "mismatch"
        ? "دامنهٔ سرچ کنسول با پروژه یکی نیست."
        : !rows
          ? "دریافت گزارش سرچ کنسول موفق نبود."
          : urls.length
            ? "در گزارش ۲۸ روزهٔ سرچ کنسول " +
              count(urls.length) +
              " نشانی مرتبط پیدا شد."
            : "گزارش ۲۸ روزه دریافت شد و صفحهٔ منطبق نداشت.";
  return { urls, note, available: !!rows };
}
async function classify(
  set: Awaited<ReturnType<typeof collectSetupPages>>,
  args: Params,
) {
  await args.beforeCall();
  const config = await getTextModel();
  if (!config || config.provider !== "openai") throw new Error("Missing model");
  const balance = await checkUsageCreditsDepleted(args.customer);
  if (balance.depleted) throw new AppError("INSUFFICIENT_CREDITS");
  const model = config.model("low", "review");
  markProviderRequest();
  const result = await generateText({
    model,
    system: setupPrompt,
    prompt: scrub(setupInput(set.pages)),
    maxOutputTokens: 850,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(30000),
  });
  const costUsd = textModelCostUsd(config.provider, result.providerMetadata);
  if (costUsd === null) throw new Error("Missing usage");
  await trackUsageCreditSpend({
    customer: args.customer,
    customerId: args.customer.organizationId,
    creditFeature: "agent",
    costUsd,
    monthlyRemaining: balance.monthlyRemaining,
    properties: {
      provider: config.provider,
      model: model.modelId,
      operation: "automatic_skill",
      skill: "seo-project-setup",
    },
  });
  if (result.finishReason !== "stop") return [];
  try {
    return selectedPages(safeResponse(result.text), set.pages);
  } catch {
    return [];
  }
}
export async function insertNewPages(
  projectId: string,
  rows: ReturnType<typeof selectedPages>,
  actor: "sam" | "user",
) {
  if (!rows.length) return 0;
  const inserted = await db
    .insert(projectKeyPages)
    .values(
      rows.map((row) => ({
        ...row,
        id: crypto.randomUUID(),
        projectId,
        url: normalizeKeyPageUrl(row.url),
        updatedAt: new Date().toISOString(),
        updatedBy: actor,
      })),
    )
    .returning({ id: projectKeyPages.id });
  return inserted.length;
}
export function pagesRevision(
  rows: { url: string; topic?: string | null; role: string }[],
) {
  return digest(rows.map(({ url, topic, role }) => [url, topic, role]));
}
export async function runProjectSetup(
  args: Params,
): Promise<Pick<SkillRun, "status" | "report" | "diagnostics" | "additions">> {
  const { projectId, domain, used } = args;
  if (!domain)
    return {
      status: "needs_input",
      report: "ابتدا دامنهٔ پروژه را وارد کنید.",
    };
  used.push("get_search_console_performance", "map_links");
  const [context, gsc] = await Promise.all([
    ProjectContextService.getProjectContext(projectId),
    searchSetupPages(projectId, domain),
  ]);
  const known = new Set(context.keyPages.map((p) => pageKey(p.url, domain)));
  const set = await collectSetupPages(
    domain,
    gsc.urls,
    context.keyPages.map((p) => p.url),
  );
  if (set.planned) used.push("read_pages");
  const summary =
    "از " +
    count(set.discovered) +
    " نشانی، " +
    count(set.planned) +
    " صفحه برای بررسی انتخاب شد و " +
    count(set.pages.length) +
    " صفحه قابل خواندن بود.";
  if (!set.pages.length)
    return {
      diagnostics: set.diagnostics,
      status: "partial",
      report: [
        summary,
        gsc.note,
        "هیچ صفحه‌ای اضافه نشد و مدل اجرا نشد. جزئیات دریافت را بررسی کنید. برای خطای شبکه یا پایان مهلت دوباره تلاش کنید. در صورت نبود متن، عنوان و محتوای HTML صفحه را بررسی کنید.",
      ].join("\n\n"),
    };
  let insufficient = false;
  const chosen = await classify(set, args).catch((error: unknown) => {
    insufficient = asAppError(error)?.code === "INSUFFICIENT_CREDITS";
    console.error("[setup] page classification failed", { projectId, error });
    return null;
  });
  if (!chosen)
    return {
      diagnostics: set.diagnostics,
      status: "partial",
      report: [
        summary,
        gsc.note,
        insufficient
          ? "اعتبار سازمان برای انتخاب صفحات کافی نبود. صفحه‌ای ثبت نشد. پیش از اجرای دوباره، موجودی کیف پول را بررسی کنید."
          : "انتخاب صفحات با هوش مصنوعی تکمیل نشد. صفحه‌ای ثبت نشده است.",
      ].join("\n\n"),
    };
  const fresh = chosen.filter((p) => !known.has(pageKey(p.url, domain)));
  const save = await args.canSave();
  const additions = fresh.slice(0, Math.max(0, 100 - context.keyPages.length));
  if (save && additions.length) used.push("add_key_pages");
  const saved = save ? await insertNewPages(projectId, additions, "sam") : 0;
  const partial =
    !gsc.available ||
    !chosen.length ||
    set.pages.length < set.planned ||
    saved < fresh.length;
  const competitors = context.competitors.map((c) => c.domain).slice(0, 10);
  return {
    diagnostics: set.diagnostics,
    status: partial ? "partial" : "reviewed",
    additions: additions.length
      ? {
          pages: additions,
          baseline: pagesRevision(context.keyPages),
          applied: !!saved,
        }
      : undefined,
    report: [
      summary,
      !chosen.length
        ? "مدل فهرست معتبری از صفحات کلیدی برنگرداند."
        : !save
          ? "هیچ تغییری ثبت نشد. صفحات پیشنهادی را پیش از افزودن بررسی کنید."
          : count(saved) +
            " صفحهٔ کلیدی جدید به شناخت‌نامه اضافه شد. صفحات قبلی حفظ شدند.",
      ...(additions.length < fresh.length
        ? ["ظرفیت فهرست صفحات کلیدی تکمیل شده است."]
        : []),
      gsc.note,
      competitors.length
        ? "رقبای ثبت‌شده شامل " + competitors.join("، ")
        : "رقیبی در شناخت‌نامه ثبت نشده است.",
      "هدف کسب‌وکار، لحن و ادعاهای برند بدون تأیید شما تغییر نمی‌کنند.",
      chosen.length
        ? "**صفحات منتخب**\n" + chosen.map((p) => "- " + p.url).join("\n")
        : "",
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 12000),
  };
}
