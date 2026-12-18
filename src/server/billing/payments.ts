import { creditAmount } from "@/shared/wallet";
import {
  configuredRials,
  getWalletQuote,
  readNobitex,
} from "./wallet-exchange-rate";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { billingCustomerStatus, billingPayments } from "@/db/schema";
import { runBatch } from "@/db/runBatch";
import { AppError } from "@/server/lib/errors";
import {
  getOptionalEnvValue,
  getRequiredEnvValue,
} from "@/server/lib/runtime-env";
import {
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
  CREDIT_PACKAGES_USD,
} from "@/shared/billing";

const USDT_TRC20_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const PACKAGES = CREDIT_PACKAGES_USD;

export function parseCreditPackage(amountUsd: number) {
  if (!PACKAGES.includes(amountUsd as (typeof PACKAGES)[number])) {
    throw new AppError("VALIDATION_ERROR", "Invalid credit package");
  }
  return {
    amountUsd,
    amountCredits: amountUsd * AUTUMN_SEO_DATA_CREDITS_PER_USD,
  };
}

export async function getBillingSummary(organizationId: string) {
  const [quote, configuredRate] = await Promise.all([
    getWalletQuote(),
    getOptionalEnvValue("BILLING_IRT_PER_USD"),
  ]);
  const nextPayRate = configuredRials(configuredRate);
  const [status] = await db
    .select({
      balance: billingCustomerStatus.creditBalance,
      isPaying: billingCustomerStatus.isPaying,
    })
    .from(billingCustomerStatus)
    .where(eq(billingCustomerStatus.organizationId, organizationId))
    .limit(1);
  return {
    credits: status?.balance ?? 0,
    walletRialsPerDollar: quote.rials,
    walletQuote: quote,
    nextPayRate,
    balanceUsd: (status?.balance ?? 0) / AUTUMN_SEO_DATA_CREDITS_PER_USD,
    isPaying: (status?.balance ?? 0) > 0,
    zarinpalEnabled: Boolean(await getOptionalEnvValue("ZARINPAL_MERCHANT_ID")),
    nextPayEnabled:
      Boolean(await getOptionalEnvValue("NEXTPAY_API_KEY")) &&
      Boolean(nextPayRate),
    usdtEnabled: Boolean(
      await getOptionalEnvValue("USDT_TRC20_WALLET_ADDRESS"),
    ),
    usdtWallet:
      (await getOptionalEnvValue("USDT_TRC20_WALLET_ADDRESS")) ?? null,
  };
}

async function creditVerifiedPayment(
  paymentId: string,
  organizationId: string,
) {
  const now = new Date().toISOString();
  const claim = `crediting:${crypto.randomUUID()}`;
  await runBatch((tx) => [
    tx
      .update(billingPayments)
      .set({ status: sql`${claim}`, updatedAt: now })
      .where(
        and(
          eq(billingPayments.id, paymentId),
          eq(billingPayments.organizationId, organizationId),
          eq(billingPayments.status, "verified"),
        ),
      ),
    tx
      .update(billingCustomerStatus)
      .set({
        creditBalance: sql`${billingCustomerStatus.creditBalance} + (SELECT amount_credits FROM billing_payments WHERE id = ${paymentId})`,
        isPaying: true,
        paidPlanId: "wallet",
        paidPlanStatus: "active",
        updatedAt: now,
      })
      .where(
        and(
          eq(billingCustomerStatus.organizationId, organizationId),
          sql`EXISTS (SELECT 1 FROM billing_payments WHERE id = ${paymentId} AND organization_id = ${organizationId} AND status = ${claim})`,
        ),
      ),
    tx
      .update(billingPayments)
      .set({ status: "credited", updatedAt: now })
      .where(
        and(
          eq(billingPayments.id, paymentId),
          eq(billingPayments.organizationId, organizationId),
          sql`${billingPayments.status} = ${claim}`,
        ),
      ),
  ]);
}

export async function grantAdminWalletCredit(args: {
  id: string;
  organizationId: string;
  adminId: string;
  amount: number;
  currency: "USD" | "IRR";
  expectedRate?: number;
}) {
  const rate = args.currency === "IRR" ? (await getWalletQuote()).rials : null;
  if (args.currency === "IRR" && (!rate || args.expectedRate !== rate))
    throw new AppError(
      "VALIDATION_ERROR",
      "نرخ تغییر کرده یا در دسترس نیست. گزارش را تازه کنید.",
    );
  const amountCredits = creditAmount(args.amount, args.currency, rate);
  if (!amountCredits)
    throw new AppError("VALIDATION_ERROR", "مبلغ شارژ خارج از محدوده است.");
  const providerRef = `${args.adminId}:${args.id}`;
  await runBatch((tx) => [
    tx
      .insert(billingCustomerStatus)
      .values({
        organizationId: args.organizationId,
        creditBalance: 0,
        customerJson: "{}",
        syncedAt: new Date().toISOString(),
      })
      .onConflictDoNothing(),
    tx
      .insert(billingPayments)
      .values({
        id: args.id,
        organizationId: args.organizationId,
        provider: "admin_credit",
        providerRef,
        status: "verified",
        amountCredits,
      })
      .onConflictDoNothing(),
  ]);
  const [payment] = await db
    .select()
    .from(billingPayments)
    .where(
      and(
        eq(billingPayments.id, args.id),
        eq(billingPayments.organizationId, args.organizationId),
        eq(billingPayments.provider, "admin_credit"),
        eq(billingPayments.providerRef, providerRef),
      ),
    )
    .limit(1);
  if (!payment || payment.amountCredits !== amountCredits)
    throw new AppError(
      "VALIDATION_ERROR",
      "شناسهٔ شارژ قبلاً استفاده شده است.",
    );
  await creditVerifiedPayment(payment.id, args.organizationId);
}

export async function createNextPayTopup(args: {
  organizationId: string;
  amountUsd: number;
  callbackUrl: string;
}) {
  const pack = parseCreditPackage(args.amountUsd);
  const apiKey = await getRequiredEnvValue("NEXTPAY_API_KEY");
  const rate = Number(await getRequiredEnvValue("BILLING_IRT_PER_USD"));
  if (!Number.isInteger(rate) || rate <= 0) {
    throw new AppError("INTERNAL_ERROR", "Invalid BILLING_IRT_PER_USD");
  }
  const id = crypto.randomUUID();
  const amountIrt = pack.amountUsd * rate;
  if (!Number.isSafeInteger(amountIrt) || amountIrt > 2147483647)
    throw new AppError("VALIDATION_ERROR");
  await db.insert(billingPayments).values({
    id,
    organizationId: args.organizationId,
    provider: "nextpay",
    amountCredits: pack.amountCredits,
    amountIrt,
  });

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
  const result = (await response.json()) as {
    code?: number;
    trans_id?: string;
  };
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
  if (payment.status === "credited") return true;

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
    const result = (await response.json()) as { code?: number };
    if (!response.ok || result.code !== 0) return false;
    await db
      .update(billingPayments)
      .set({ status: "verified", updatedAt: new Date().toISOString() })
      .where(
        and(
          eq(billingPayments.id, payment.id),
          eq(billingPayments.status, "pending"),
        ),
      );
  } else if (payment.status !== "verified") return false;
  await creditVerifiedPayment(payment.id, payment.organizationId);
  const [updated] = await db
    .select({ status: billingPayments.status })
    .from(billingPayments)
    .where(eq(billingPayments.id, payment.id))
    .limit(1);
  return updated?.status === "credited";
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
  const result = (await response.json()) as {
    data?: { code?: number; authority?: string };
  };
  return result.data;
}

export async function createZarinpalTopup(args: {
  organizationId: string;
  amountUsd: number;
  callbackUrl: string;
}) {
  const pack = parseCreditPackage(args.amountUsd);
  await getRequiredEnvValue("ZARINPAL_MERCHANT_ID");
  const rate = await readNobitex();
  const amountIrt = Math.round((pack.amountUsd * rate) / 10);
  if (
    !Number.isSafeInteger(amountIrt) ||
    amountIrt < 1 ||
    amountIrt > 2147483647
  ) {
    throw new AppError("VALIDATION_ERROR", "Invalid Zarinpal amount");
  }
  const id = crypto.randomUUID();
  await db.insert(billingPayments).values({
    id,
    organizationId: args.organizationId,
    provider: "zarinpal",
    amountCredits: pack.amountCredits,
    amountIrt,
  });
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
  if (payment.status === "credited") return true;
  if (payment.status === "pending") {
    const result = await zarinpalRequest("verify", {
      authority,
      amount: payment.amountIrt * 10,
    });
    if (result?.code !== 100 && result?.code !== 101) return false;
    await db
      .update(billingPayments)
      .set({ status: "verified", updatedAt: new Date().toISOString() })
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
  const [updated] = await db
    .select({ status: billingPayments.status })
    .from(billingPayments)
    .where(eq(billingPayments.id, payment.id))
    .limit(1);
  return updated?.status === "credited";
}

type TronTransfer = {
  transaction_id?: string;
  to?: string;
  value?: string;
  token_info?: { address?: string; decimals?: number };
};

export function isValidUsdtTransfer(
  transfer: TronTransfer | undefined,
  wallet: string,
  amountUsd: number,
) {
  const decimals = transfer?.token_info?.decimals ?? 6;
  const receivedMicros = Number(transfer?.value ?? 0) / 10 ** (decimals - 6);
  return Boolean(
    transfer &&
    transfer.to === wallet &&
    transfer.token_info?.address === USDT_TRC20_CONTRACT &&
    receivedMicros >= amountUsd * 1_000_000,
  );
}

export async function verifyUsdtTopup(args: {
  organizationId: string;
  amountUsd: number;
  transactionId: string;
}) {
  const pack = parseCreditPackage(args.amountUsd);
  const wallet = await getRequiredEnvValue("USDT_TRC20_WALLET_ADDRESS");
  const url = new URL(
    `https://api.trongrid.io/v1/accounts/${encodeURIComponent(wallet)}/transactions/trc20`,
  );
  url.searchParams.set("only_confirmed", "true");
  url.searchParams.set("contract_address", USDT_TRC20_CONTRACT);
  url.searchParams.set("limit", "200");
  const headers = new Headers({ Accept: "application/json" });
  const tronGridKey = await getOptionalEnvValue("TRONGRID_API_KEY");
  if (tronGridKey) headers.set("TRON-PRO-API-KEY", tronGridKey);
  const response = await fetch(url, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  const result = (await response.json()) as { data?: TronTransfer[] };
  const transfer = result.data?.find(
    (item) => item.transaction_id === args.transactionId,
  );
  if (!response.ok || !isValidUsdtTransfer(transfer, wallet, pack.amountUsd)) {
    throw new AppError("VALIDATION_ERROR", "USDT transfer not found");
  }

  const id = crypto.randomUUID();
  try {
    await db.insert(billingPayments).values({
      id,
      organizationId: args.organizationId,
      provider: "usdt_trc20",
      status: "verified",
      amountCredits: pack.amountCredits,
      amountUsdtMicros: pack.amountUsd * 1_000_000,
      providerRef: args.transactionId,
    });
  } catch {
    throw new AppError("VALIDATION_ERROR", "Transaction already used");
  }
  await creditVerifiedPayment(id, args.organizationId);
  return getBillingSummary(args.organizationId);
}
