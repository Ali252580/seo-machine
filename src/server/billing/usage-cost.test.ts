import { expect, it } from "vitest";
import { calculateUsageCharge } from "./usage-cost";
import { applyBillingMarkupUsd } from "@/shared/billing";
it.each([
  0, 0.000001, 0.000003, 0.000004, 0.00001, 0.0001, 0.01, 0.1, 0.00078, 0.00079,
  0.001, 0.025, 1, 2000,
])("estimates and settles %s under the same tariff", (cost) => {
  const r = calculateUsageCharge(cost);
  expect(r.credits).toBe(Math.ceil(applyBillingMarkupUsd(cost) * 1000));
  expect(r.rawCostMicros).toBe(Math.round(cost * 1000000));
});
