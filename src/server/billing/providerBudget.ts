import { AsyncLocalStorage } from "node:async_hooks";
import type { BillingCustomerContext } from "./subscription";
import { reservation, inReservation, withRunCredits } from "./runCredits";
type Hold = NonNullable<Awaited<ReturnType<typeof start>>>;
type Budget = {
  tasks: Set<Promise<unknown>>;
  cap: number;
  start?: Promise<Hold | null>;
  closed?: boolean;
};
const budgets = new AsyncLocalStorage<Budget>();
// Reserve on the first metered call. A report served entirely from cache never needs a hold.
export async function withProviderBudget<T>(
  cap: number,
  task: () => Promise<T>,
) {
  const b: Budget = { cap, tasks: new Set() };
  return budgets.run(b, () =>
    withRunCredits(async () => {
      try {
        return await task();
      } finally {
        b.closed = true;
        await Promise.allSettled(b.tasks);
        const active = await b.start?.catch(() => null);
        if (active) {
          const { release } = await import("./subscription");
          await release(active.id, active.customer);
        }
      }
    }),
  );
}
async function start(customer: BillingCustomerContext, cap: number) {
  const { isHostedServerAuthMode } = await import("@/server/lib/runtime-env");
  if (!(await isHostedServerAuthMode())) return null;
  const { assertUsageCreditsAvailable, hold } = await import("./subscription");
  if (
    (await assertUsageCreditsAvailable(customer.organizationId, customer))
      .monthlyRemaining === Number.MAX_SAFE_INTEGER
  )
    return null;
  const id = crypto.randomUUID();
  await hold(customer, cap, id);
  return { id, cap, customer, seq: 0 };
}
export async function meteredWithinBudget<T>(
  customer: BillingCustomerContext,
  run: () => Promise<T>,
) {
  const budget = budgets.getStore();
  if (!budget || reservation(customer)) return run();
  if (budget.closed) throw Error("closed budget");
  const task = (budget.start ??= start(customer, budget.cap)).then((active) =>
    active ? inReservation(active, run) : run(),
  );
  budget.tasks.add(task);
  try {
    return await task;
  } finally {
    budget.tasks.delete(task);
  }
}
