import { reasonSchema, canCredit } from "@/shared/adminActions";
import { platformRole, event } from "@/server/billing/admin-actions";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { AppError } from "@/server/lib/errors";
import { getProviderBalances } from "@/server/billing/provider-balances";
import {
  canAccessAdminBilling,
  getAdminBillingOverview as loadOverview,
  reportRange,
} from "@/server/billing/admin-overview";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";

// Keep these server function names and this module path stable for tabs opened
// before the admin panel switched to its HTTP endpoint.
export const getPlatformAdminAccess = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return (await platformRole(context)) !== "user";
  });

export const getAdminBillingOverview = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(reportRange)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    return loadOverview(data);
  });

export const getAdminApiBalances = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    return getProviderBalances();
  });

export const listAdminWritingModels = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    const { listTextModels } = await import("@/server/lib/text-model");
    return listTextModels();
  });

export const inspectAdminWritingModel = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    const { inspectTextModel } = await import("@/server/lib/text-model");
    return inspectTextModel();
  });

export const getAdminSeoSkills = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    const { getActiveSamSkillSource } =
      await import("@/server/features/sam/samSkills");
    const skills = await (await getActiveSamSkillSource()).list();
    return skills.map(({ name, description }) => ({ name, description }));
  });

export const checkAdminSeoSkillUpdates = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    const response = await fetch(
      "https://api.github.com/repos/coreyhaines31/marketingskills/commits/main",
      {
        headers: { Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) throw new Error("دریافت نسخهٔ منبع از GitHub انجام نشد.");
    const { sha } = z
      .object({ sha: z.string().optional() })
      .parse(await response.json());
    if (!sha || !/^[a-f0-9]{40}$/.test(sha))
      throw new Error("نسخهٔ منبع معتبر نیست.");
    return { sha, reference: "e3c5fbbd53ff1d45fd9e868025a78f23064383e3" };
  });

const seoSkillInput = z.object({
  name: z.string().regex(/^[a-z][a-z0-9-]{2,59}$/),
  description: z.string().trim().min(10).max(500),
  body: z.string().trim().min(30).max(8000),
});

export const previewAdminSeoSkill = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.union([
      z.object({ text: z.string().max(12000) }),
      z.object({ url: z.string().url().max(500) }),
    ]),
  )
  .handler(async ({ context, data }) => {
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    let raw: string;
    if ("text" in data) {
      raw = data.text;
    } else {
      const url = new URL(data.url);
      const match =
        /^\/([\w.-]+)\/([\w.-]+)\/blob\/([\w.-]+)\/((?:[\w.-]+\/)*SKILL\.md)$/.exec(
          url.pathname,
        );
      if (url.origin !== "https://github.com" || !match)
        throw new AppError(
          "VALIDATION_ERROR",
          "نشانی مستقیم فایل SKILL.md در GitHub را وارد کنید.",
        );
      const [, owner, repo, ref, path] = match;
      const response = await fetch(
        `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`,
        {
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        },
      );
      if (
        !response.ok ||
        Number(response.headers.get("content-length")) > 12000
      )
        throw new AppError(
          "VALIDATION_ERROR",
          "فایل GitHub در دسترس نیست یا بیش از حد بزرگ است.",
        );
      raw = await response.text();
    }
    const parts = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]+)$/.exec(raw);
    if (!parts || raw.length > 12000)
      throw new AppError(
        "VALIDATION_ERROR",
        "فایل باید سربرگ و متن معتبر SKILL.md داشته باشد.",
      );
    const { parse } = await import("yaml");
    const header = z
      .object({ name: z.string(), description: z.string() })
      .parse(parse(parts[1]));
    return seoSkillInput.parse({ ...header, body: parts[2] });
  });

export const saveAdminSeoSkill = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(seoSkillInput.extend({ reason: reasonSchema }))
  .handler(async ({ context, data }) => {
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    if (process.env.VERCEL !== "1")
      throw new Error("Vercel deployment required");
    const { pgDb } = await import("@/db/pg/client");
    const { adminEvents } = await import("@/db/pg/schema");
    await pgDb.transaction(async (tx) => {
      await tx.execute(
        sql`LOCK TABLE seo_skill_updates IN SHARE ROW EXCLUSIVE MODE`,
      );
      await tx.insert(adminEvents).values(
        event({
          actor: context.userId,
          target: data.name,
          action: "skill",
          reason: data.reason,
          previous: sql`case when exists(select 1 from seo_skill_updates where name=${data.name}) then 'installed' else 'absent' end`,
          result: "installed",
        }),
      );
      await tx.execute(sql`
      INSERT INTO seo_skill_updates (name, description, body)
      VALUES (${data.name}, ${data.description}, ${data.body})
      ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description, body = EXCLUDED.body
    `);
    });
  });

export const updateAdminWalletRate = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      reason: reasonSchema,
      rials: z.number().int().positive().max(1_000_000_000).nullable(),
    }),
  )
  .handler(async ({ context, data }) => {
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    const { setWalletRate } =
      await import("@/server/billing/wallet-exchange-rate");
    await setWalletRate(data.rials, context.userId, data.reason);
  });

export const addAdminWalletCredit = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      reason: reasonSchema,
      expectedBalance: z.number().int().min(0).max(2147483647),
      id: z.uuid(),
      organizationId: z.string().min(1),
      amount: z.number().positive().max(10_000_000_000),
      currency: z.enum(["USD", "IRR"]),
      expectedRate: z.number().int().positive().max(1_000_000_000).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    if (!canCredit(await platformRole(context)))
      throw new AppError("FORBIDDEN");
    const { grantAdminWalletCredit } =
      await import("@/server/billing/payments");
    await grantAdminWalletCredit({ ...data, adminId: context.userId });
  });

export const exportAdminUsage = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(z.object({ range: reportRange, search: z.string().max(512) }))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    const { billingUsageCsv, matchesUsage } =
      await import("@/shared/adminUsage");
    const { usage } = await loadOverview(data.range, true);
    return billingUsageCsv(
      usage.filter((row) => matchesUsage(row, data.search)),
    );
  });
