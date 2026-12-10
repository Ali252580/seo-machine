import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { AppError } from "@/server/lib/errors";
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
  .handler(({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return canAccessAdminBilling(context);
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

export const getAdminSeoSkills = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    const { buildSamSkillSource } =
      await import("@/server/features/sam/samSkills");
    const skills = await buildSamSkillSource().list();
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
    const { sha } = (await response.json()) as { sha?: string };
    if (!sha || !/^[a-f0-9]{40}$/.test(sha))
      throw new Error("نسخهٔ منبع معتبر نیست.");
    return { sha, reference: "e3c5fbbd53ff1d45fd9e868025a78f23064383e3" };
  });
