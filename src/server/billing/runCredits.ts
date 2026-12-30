import { AsyncLocalStorage } from "node:async_hooks";

const usage = new AsyncLocalStorage<{ credits: number }>();
export function withRunCredits<T>(run: () => Promise<T>) {
  return usage.run({ credits: 0 }, run);
}
export function recordDebit(credits: number) {
  const total = usage.getStore();
  if (total) total.credits += credits;
}
export function runCredits() {
  return usage.getStore()?.credits;
}

type Customer = { organizationId: string; userId: string; projectId?: string };
type Reservation = { id: string; customer: Customer; cap: number; seq: number };
const holds = new AsyncLocalStorage<Reservation>();
export function inReservation<T>(r: Reservation, task: () => Promise<T>) {
  return holds.run(r, task);
}
export function reservation(customer: Customer) {
  const r = holds.getStore();
  if (!r) return;
  if (
    customer.organizationId !== r.customer.organizationId ||
    customer.projectId !== r.customer.projectId ||
    customer.userId !== r.customer.userId
  )
    throw new Error("Run scope mismatch");
  return r;
}
