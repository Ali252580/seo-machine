import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireAuthenticatedContext } from "./middleware";
import { canAccessAdminBilling } from "@/server/billing/admin-http";
import { AppError } from "@/server/lib/errors";
import { limitsInput, saveLimits } from "@/server/features/speed/limits";
import { config } from "@/server/features/speed/provider";
import { speedUsage } from "@/server/features/speed/storage";
async function settings() {
  const [state, usage] = await Promise.all([config(), speedUsage()]);
  return {
    psiMinute: state.caps.psiMinute,
    project: state.caps.project,
    psi: state.caps.psi,
    hasKey: !!state.psi,
    fromAdmin: state.fromAdmin,
    enabled: state.enabled,
    ...usage,
  };
}
export const getPageSpeedLimits = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    return settings();
  });
export const setPageSpeedLimits = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(limitsInput)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!(await canAccessAdminBilling(context)))
      throw new AppError("FORBIDDEN");
    await saveLimits(context.userId, data);
    return settings();
  });
