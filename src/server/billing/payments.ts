import { creditVerifiedPayment, hasSettlement } from "./settlement";
import { z } from "zod";
import { claimQuote } from "./checkout-quote";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { billingPayments } from "@/db/schema";

import { AppError } from "@/server/lib/errors";
import { getRequiredEnvValue } from "@/server/lib/runtime-env";
import {
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
  CREDIT_PACKAGES_USD,
} from "@/shared/billing";

const USDT_TRC20_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const PACKAGES = CREDIT_PACKAGES_USD;

export function parseCreditPackage(amountUsd: number) {
  if (!PACKAGES.some((value) => value === amountUsd)) {
    throw new AppError("VALIDATION_ERROR", "Invalid credit package");
  }
  return {
    amountUsd,
    amountCredits: amountUsd * AUTUMN_SEO_DATA_CREDITS_PER_USD,
  };
}

import { getBillingSummary } from "./wallet-summary";
export { getBillingSummary };
export { grantAdminWalletCredit } from "./admin-credit";
export async function createNextPayTopup(args: {
  organizationId: string;
  amountUsd: number;
  callbackUrl: string;
  quoteId: string;
}) {
  parseCreditPackage(args.amountUsd);
  const apiKey = await getRequiredEnvValue("NEXTPAY_API_KEY");
  const { id, amountIrt } = await claimQuote(args, "nextpay");
  const response = await fetch("https://nextpay.org/nx/gateway/token", {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      order_id: id,
      amount: amountIrt,
      callback_uri: args.callbackUrl,
      currency: "IRT",
    }),
  });
  const result = z
    .object({ code: z.number().optional(), trans_id: z.string().optional() })
    .catch({})
    .parse(await response.json());
  if (!response.ok || result.code !== -1 || !result.trans_id) {
    await db
      .update(billingPayments)
      .set({ status: "failed", updatedAt: new Date().toISOString() })
      .where(eq(billingPayments.id, id));
    throw new AppError("UPSTREAM_UNAVAILABLE", "NextPay token failed");
  }
  await db
    .update(billingPayments)
    .set({ providerRef: result.trans_id, updatedAt: new Date().toISOString() })
    .where(eq(billingPayments.id, id));
  return `https://nextpay.org/nx/gateway/payment/${result.trans_id}`;
}

export async function verifyNextPayTopup(transId: string) {
  const [payment] = await db
    .select()
    .from(billingPayments)
    .where(
      and(
        eq(billingPayments.provider, "nextpay"),
        eq(billingPayments.providerRef, transId),
      ),
    )
    .limit(1);
  if (!payment || payment.amountIrt == null) return false;
  if (payment.status === "credited")
    return hasSettlement(payment.id, payment.organizationId);

  if (payment.status === "pending") {
    const response = await fetch("https://nextpay.org/nx/gateway/verify", {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: await getRequiredEnvValue("NEXTPAY_API_KEY"),
        trans_id: transId,
        amount: payment.amountIrt,
      }),
    });
    const result = z
      .object({ code: z.number().optional() })
      .catch({})
      .parse(await response.json());
    if (!response.ok || result.code !== 0) return false;
    await db
      .update(billingPayments)
      .set({
        status: "verified",
        verifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(billingPayments.id, payment.id),
          eq(billingPayments.status, "pending"),
        ),
      );
  } else if (payment.status !== "verified") return false;
  await creditVerifiedPayment(payment.id, payment.organizationId);
  return hasSettlement(payment.id, payment.organizationId);
}

const ZARINPAL_AUTHORITY = /^[a-zA-Z0-9]{36}$/;

async function zarinpalRequest(
  action: "request" | "verify",
  payload: Record<string, string | number>,
) {
  const response = await fetch(
    `https://api.zarinpal.com/pg/v4/payment/${action}.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        ...payload,
        merchant_id: await getRequiredEnvValue("ZARINPAL_MERCHANT_ID"),
      }),
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    },
  );
  if (!response.ok)
    throw new AppError("UPSTREAM_UNAVAILABLE", "Zarinpal request failed");
  const result = z
    .object({
      data: z
        .object({
          code: z.number().optional(),
          authority: z.string().optional(),
        })
        .optional(),
    })
    .catch({})
    .parse(await response.json());
  return result.data;
}

export async function createZarinpalTopup(args: {
  organizationId: string;
  amountUsd: number;
  callbackUrl: string;
  quoteId: string;
}) {
  parseCreditPackage(args.amountUsd);
  await getRequiredEnvValue("ZARINPAL_MERCHANT_ID");
  const { id, amountIrt } = await claimQuote(args, "zarinpal");
  try {
    const result = await zarinpalRequest("request", {
      amount: amountIrt * 10,
      currency: "IRR",
      callback_url: args.callbackUrl,
      description: "شارژ اعتبار SEO Machine",
    });
    if (
      result?.code !== 100 ||
      !result.authority ||
      !ZARINPAL_AUTHORITY.test(result.authority)
    ) {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Zarinpal authority unavailable",
      );
    }
    await db
      .update(billingPayments)
      .set({
        providerRef: result.authority,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(billingPayments.id, id));
    return `https://www.zarinpal.com/pg/StartPay/${result.authority}`;
  } catch (error) {
    await db
      .update(billingPayments)
      .set({ status: "failed", updatedAt: new Date().toISOString() })
      .where(eq(billingPayments.id, id));
    throw error;
  }
}

export async function verifyZarinpalTopup(authority: string) {
  if (!ZARINPAL_AUTHORITY.test(authority)) return false;
  const [payment] = await db
    .select()
    .from(billingPayments)
    .where(
      and(
        eq(billingPayments.provider, "zarinpal"),
        eq(billingPayments.providerRef, authority),
      ),
    )
    .limit(1);
  if (!payment || !payment.amountIrt) return false;
  if (payment.status === "credited")
    return hasSettlement(payment.id, payment.organizationId);
  if (payment.status === "pending") {
    const result = await zarinpalRequest("verify", {
      authority,
      amount: payment.amountIrt * 10,
    });
    if (result?.code !== 100 && result?.code !== 101) return false;
    await db
      .update(billingPayments)
      .set({
        status: "verified",
        verifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(billingPayments.id, payment.id),
          eq(billingPayments.status, "pending"),
        ),
      );
  } else if (payment.status !== "verified") {
    return false;
  }
  await creditVerifiedPayment(payment.id, payment.organizationId);
  return hasSettlement(payment.id, payment.organizationId);
}

const transferSchema = z.object({
  transaction_id: z.string().optional(),
  to: z.string().optional(),
  value: z.string().optional(),
  token_info: z
    .object({
      address: z.string().optional(),
      decimals: z.number().int().min(0).max(30).optional(),
    })
    .optional(),
});
type TronTransfer = z.infer<typeof transferSchema>;

export function isValidUsdtTransfer(
  transfer: TronTransfer | undefined,
  wallet: string,
  amountUsd: number,
) {
  return Boolean(
    transfer &&
    transfer.to === wallet &&
    transfer.token_info?.address === USDT_TRC20_CONTRACT &&
    transfer.token_info.decimals === 6 &&
    Number.isSafeInteger(amountUsd) &&
    amountUsd > 0 &&
    transfer.value === String(amountUsd * 1_000_000),
  );
}

// A public transaction hash is never proof of account ownership.
export async function verifyUsdtTopup(_args: {
  organizationId: string;
  amountUsd: number;
  transactionId: string;
}) {
  throw new AppError("FORBIDDEN", "پرداخت تتر با نشانی مشترک غیرفعال است.");
}
