import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedContext } from "./middleware";
import { recoverySchema } from "@/shared/recovery";
export const changeRecovery = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(recoverySchema)
  .handler(async ({ context, data }) => {
    const { recover } = await import("@/server/billing/recovery");
    await recover(context, data);
  });
export const connectionNotices = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const { myNotices } = await import("@/server/billing/recovery");
    return myNotices(context);
  });

export const fetchWalletAlerts = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const { walletAlerts } = await import("@/server/billing/daily-wallet");
    return walletAlerts(context);
  });
