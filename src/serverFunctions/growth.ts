import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedContext } from "./middleware";
import { exclusionChange, viewChange } from "@/shared/growth";
export const getGrowth = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const { growthFacts } = await import("@/server/billing/growth");
    return growthFacts(context);
  });
export const getViews = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const { savedViews } = await import("@/server/billing/growth");
    return savedViews(context);
  });
export const changeView = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(viewChange)
  .handler(async ({ context, data }) => {
    const { modifyView } = await import("@/server/billing/growth");
    return modifyView(context, data);
  });
export const changeExclusion = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(exclusionChange)
  .handler(async ({ context, data }) => {
    const { excludeAccount } = await import("@/server/billing/growth");
    return excludeAccount(context, data);
  });
