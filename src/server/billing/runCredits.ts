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
