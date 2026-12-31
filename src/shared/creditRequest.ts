import { z } from "zod";
import { reasonSchema } from "./adminActions";
export const creditInput = z
  .object({
    reason: reasonSchema,
    expectedBalance: z.number().int().min(0).max(2147483647),
    id: z.uuid(),
    organizationId: z.string().min(1),
    amount: z.number().positive().max(10_000_000_000),
    currency: z.enum(["USD", "IRR"]),
    expectedRate: z.number().int().positive().max(1_000_000_000).optional(),
    kind: z
      .enum(["manual_grant", "manual_cash_received", "adjustment"])
      .default("manual_grant"),
    reference: z
      .string()
      .trim()
      .max(96)
      .regex(/^[a-zA-Z0-9._-]*$/)
      .default(""),
  })
  .refine((x) => x.kind !== "manual_cash_received" || x.reference.length >= 4);
export type CreditInput = z.infer<typeof creditInput>;
export const creditKinds = {
  manual_grant: "اعتبار هدیه",
  manual_cash_received: "وجه دریافت‌شده",
  adjustment: "اصلاح افزایشی",
};
