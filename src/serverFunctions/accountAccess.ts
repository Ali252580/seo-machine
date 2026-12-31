import { accessDays } from "@/shared/accessWindow";
import { reasonSchema } from "@/shared/adminActions";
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
      days: accessDays.optional(),
      reason: reasonSchema,
    }),
  )
  .handler(({ context, data }) => {
    const { accountId, scope } = data;
    if (scope !== "account" && !isFeature(scope))
      throw new Error("VALIDATION_ERROR");
    return changeAccess(context, accountId, scope, data);
  });

export const setStaffRole = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      accountId: z.string().min(1).max(255),
      expected: z.enum(["user", "support", "finance"]),
      role: z.enum(["user", "support", "finance"]),
      reason: reasonSchema,
    }),
  )
  .handler(async ({ context, data }) => {
    const { assignRole } = await import("@/server/billing/admin-actions");
    await assignRole(
      context,
      data.accountId,
      data.role,
      data.reason,
      data.expected,
    );
  });
