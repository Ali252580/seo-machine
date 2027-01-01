import { expect, it, vi } from "vitest";
import { withProviderBudget, meteredWithinBudget } from "./providerBudget";
import { reservation } from "./runCredits";
const mocks = vi.hoisted(() => ({ hold: vi.fn(), release: vi.fn() }));
vi.mock("./subscription", () => ({
  ...mocks,
  assertUsageCreditsAvailable: async () => ({ monthlyRemaining: 200 }),
}));
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: async () => true,
}));
const customer = {
  organizationId: "o",
  userId: "u",
  userEmail: "",
  projectId: "p",
};
it("reserves only on cache misses, shares a bound across concurrent calls, and releases once", async () => {
  await withProviderBudget(100, async () => 42);
  expect(mocks.hold).not.toHaveBeenCalled();
  const call = () =>
    meteredWithinBudget(customer, async () => reservation(customer)?.id);
  const [a, b] = await withProviderBudget(100, () =>
    Promise.all([call(), call()]),
  );
  expect(a).toBeTruthy();
  expect(a).toBe(b);
  expect(mocks.hold).toHaveBeenCalledTimes(1);
  expect(mocks.hold).toHaveBeenCalledWith(customer, 100, a);
  expect(mocks.release).toHaveBeenCalledTimes(1);
  expect(reservation(customer)).toBeUndefined();
});
it("does not contact a provider if the hold fails", async () => {
  mocks.hold.mockRejectedValueOnce(new Error("declined"));
  const request = vi.fn(async () => 1);
  await expect(
    withProviderBudget(100, () => meteredWithinBudget(customer, request)),
  ).rejects.toThrow("declined");
  expect(request).not.toHaveBeenCalled();
});
