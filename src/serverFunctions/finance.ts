import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { reasonSchema } from "@/shared/adminActions";
import { platformRole } from "@/server/billing/admin-actions";
import { reportRange } from "@/server/billing/admin-http";
import { financeBounds } from "@/shared/financeRange";
import { AppError } from "@/server/lib/errors";
import { requireAuthenticatedContext } from "./middleware";
async function office(
  context: Parameters<typeof platformRole>[0],
  owner = false,
) {
  setResponseHeader("Cache-Control", "private, no-store");
  const role = await platformRole(context);
  if (role !== "owner" && (owner || role !== "finance"))
    throw new AppError("FORBIDDEN");
  return import("@/server/billing/finance-control");
}
export const readFinance = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(z.object({ range: reportRange, search: z.string().max(200) }))
  .handler(async ({ context, data }) => {
    await office(context);
    const { from, to } = financeBounds(data.range);
    const { paymentEvents, readCash } =
      await import("@/server/billing/payment-report");
    const { walletRows, compareWallet } =
      await import("@/server/billing/recovery");
    const [orders, balances] = await Promise.all([
      paymentEvents(from, to),
      walletRows(),
    ]);
    const map = new Map(balances.map((row) => [row.id, row.balance]));
    const term = data.search.toLowerCase().trim();
    return {
      balances: balances.map((r) => ({
        id: r.id,
        difference: compareWallet(r).difference,
      })),
      orders: orders
        .filter((r) =>
          [r.id, r.organizationId, r.provider, r.status]
            .join(" ")
            .toLowerCase()
            .includes(term),
        )
        .map(({ ref, receipt, ...r }) => ({
          ...r,
          maskedRef: ref ? "••••" + ref.slice(-4) : null,
          cash:
            r.paymentKind === "manual_cash_received" ? readCash(receipt) : null,
          before: map.get(r.organizationId) ?? null,
          amountUsd: r.amountCredits / 1000,
          organizationName: r.organizationId,
        })),
    };
  });
export const getCreditPolicy = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const service = await office(context, true),
      value = await service.threshold();
    return {
      limit: Number.isFinite(value) ? value : null,
      queue: await service.reversalQueue(),
    };
  });
export const saveCreditPolicy = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      limit: z.number().int().positive().max(2147483647),
      reason: reasonSchema,
    }),
  )
  .handler(async ({ context, data }) => {
    await (
      await office(context, true)
    ).setThreshold(context.userId, data.limit, data.reason);
  });
export const applyReversal = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      id: z.uuid(),
      org: z.string().min(1),
      paymentId: z.string().min(1),
      reason: reasonSchema,
      reference: z.string().regex(/^[A-Za-z0-9._-]{4,96}$/),
      before: z.number().int().nonnegative(),
    }),
  )
  .handler(async ({ context, data }) => {
    await (await office(context)).requestReversal(context.userId, data);
  });
export const reviewReversal = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({ id: z.uuid(), approve: z.boolean(), reason: reasonSchema }),
  )
  .handler(async ({ context, data }) => {
    await (await office(context, true)).decideReversal(context.userId, data);
  });
