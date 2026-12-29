import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuthenticatedContext } from "./middleware";
import { isFeature } from "@/shared/accountAccess";
import { changeAccess } from "@/server/features/accountAccess";

export const myRestrictions = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(({ context }) => context.blocked ?? []);
export const setAccountAccess = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      accountId: z.string().min(1).max(255),
      scope: z.string(),
      enabled: z.boolean(),
    }),
  )
  .handler(({ context, data }) => {
    const { accountId, scope, enabled } = data;
    if (scope !== "account" && !isFeature(scope))
      throw new Error("VALIDATION_ERROR");
    return changeAccess(context, accountId, scope, enabled);
  });
