import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { quotePayment } from "@/server/billing/checkout-quote";
import { AppError } from "@/server/lib/errors";
import { available } from "@/server/billing/spend-controls";
import { z } from "zod";
import { hasOrgPermission } from "@/lib/org-permissions";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  createNextPayTopup,
  createZarinpalTopup,
  getBillingSummary,
  verifyUsdtTopup,
} from "@/server/billing/payments";
import {
  getOrCreateOrganizationCustomer,
  hasUnlimitedAdminWallet,
} from "@/server/billing/subscription";
import { getPublicOrigin } from "@/server/mcp/public-origin";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";
import { CREDIT_PACKAGES_USD } from "@/shared/billing";

const packageSchema = z.object({
  amountUsd: z
    .number()
    .refine(
      (amount) => CREDIT_PACKAGES_USD.some((value) => value === amount),
      "Invalid credit package",
    ),
});
const billingUsagePropertySchema = z.json();

export const getBillingAccount = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .validator(z.object({ organizationId: z.string().optional() }))
  .handler(async ({ context, data }) => {
    if (data.organizationId && data.organizationId !== context.organizationId)
      throw new AppError("FORBIDDEN");
    setResponseHeader("Cache-Control", "private, no-store");
    await getOrCreateOrganizationCustomer(context);
    const summary = await getBillingSummary(context.organizationId);
    const unlimited = await hasUnlimitedAdminWallet(context);
    const canManage = hasOrgPermission(context.role, { billing: ["manage"] });
    return {
      ...summary,
      limits: await (
        await import("@/server/billing/wallet-limits")
      ).walletLimits(context.organizationId, context.userId, canManage),
      organizationId: context.organizationId,
      spendable: await available(context),
      unlimited,
      canManage,
      isPaying: summary.paidSubscriptionActive,
      hasCreditAccess: unlimited || summary.hasCreditAccess,
    };
  });

export const requestCheckoutQuote = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    packageSchema.extend({
      provider: z.enum(["zarinpal", "nextpay"]),
      organizationId: z.string(),
    }),
  )
  .handler(async ({ context, data }) => {
    requireOrgPermission(context, { billing: ["manage"] });
    if (data.organizationId !== context.organizationId)
      throw new AppError("FORBIDDEN");
    return quotePayment(context.organizationId, data.amountUsd, data.provider);
  });
export const createNextPayCheckout = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(packageSchema.extend({ quoteId: z.uuid() }))
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { billing: ["manage"] });
    const callbackUrl = new URL(
      "/api/billing/nextpay/callback",
      getPublicOrigin(getRequest()),
    ).toString();
    return {
      url: await createNextPayTopup({
        organizationId: context.organizationId,
        amountUsd: data.amountUsd,
        callbackUrl,
        quoteId: data.quoteId,
      }),
    };
  });

export const createZarinpalCheckout = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(packageSchema.extend({ quoteId: z.uuid() }))
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { billing: ["manage"] });
    const callbackUrl = new URL(
      "/api/billing/nextpay/callback?provider=zarinpal",
      getPublicOrigin(getRequest()),
    ).toString();
    return {
      url: await createZarinpalTopup({
        organizationId: context.organizationId,
        amountUsd: data.amountUsd,
        callbackUrl,
        quoteId: data.quoteId,
      }),
    };
  });

/** @public Keep returning FORBIDDEN to older clients using the disabled USDT flow. */
export const confirmUsdtTopup = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    packageSchema.extend({
      transactionId: z
        .string()
        .trim()
        .regex(/^[a-fA-F0-9]{64}$/),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { billing: ["manage"] });
    return verifyUsdtTopup({
      organizationId: context.organizationId,
      amountUsd: data.amountUsd,
      transactionId: data.transactionId,
    });
  });

export type BillingUsageEvent = {
  value: number;
  properties: Record<string, z.infer<typeof billingUsagePropertySchema>>;
};

export const myWalletHistory = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      organizationId: z.string(),
      days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
      page: z.number().int().min(0).max(1000000).optional(),
      cursor: z
        .object({
          id: z.string().min(1).max(512),
          source: z.number().int().min(0).max(2),
          at: z.string().min(1).max(48),
        })
        .optional(),
      search: z.string().trim().max(200).optional(),
      asOf: z.iso.datetime().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (context.organizationId !== data.organizationId)
      throw new AppError("FORBIDDEN");
    return (await import("@/server/billing/ledger-query")).walletHistory({
      org: context.organizationId,
      actor: context.userId,
      owner: hasOrgPermission(context.role, { billing: ["manage"] }),
      days: data.days,
      search: data.search,
      asOf: data.asOf,
      page: data.page ?? 0,
      cursor: data.cursor,
    });
  });
