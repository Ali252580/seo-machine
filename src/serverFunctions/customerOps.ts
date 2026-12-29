import { createServerFn } from "@tanstack/react-start";
import { requireAuthenticatedContext } from "./middleware";
import { capSchema, ticketSchema } from "@/shared/customerOps";
export const changeLimit = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(capSchema)
  .handler(async ({ context, data }) => {
    const { saveCap } = await import("@/server/billing/customer-ops");
    await saveCap(context, data);
  });
export const changeTicket = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(ticketSchema)
  .handler(async ({ context, data }) => {
    const { saveTicket } = await import("@/server/billing/customer-ops");
    await saveTicket(context, data);
  });
