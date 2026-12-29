import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireAuthenticatedContext } from "./middleware";
import { grantChange } from "@/shared/projectGuest";
import { z } from "zod";
export const editProjectGuest = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(grantChange)
  .handler(async ({ context, data }) => {
    const { changeGuest } = await import("@/server/billing/project-guest");
    await changeGuest(context, data);
  });
export const getSharedReport = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(z.object({ requested: z.string().min(1).max(255).optional() }))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { readGuest } = await import("@/server/billing/project-guest");
    return readGuest(context, data.requested);
  });
