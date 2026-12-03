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
