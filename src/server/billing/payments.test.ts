import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ env: {} }));
import {
  verifyUsdtTopup,
  isValidUsdtTransfer,
  parseCreditPackage,
} from "./payments";

describe("billing payments", () => {
  it("accepts only configured packages and an exact TRC20 USDT transfer", () => {
    expect(parseCreditPackage(10).amountCredits).toBe(10_000);
    expect(() => parseCreditPackage(11)).toThrow();
    const transfer = {
      to: "wallet",
      value: "10000000",
      token_info: {
        address: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
        decimals: 6,
      },
    };
    for (const value of ["10000001", "9999999", "1e7"])
      expect(isValidUsdtTransfer({ ...transfer, value }, "wallet", 10)).toBe(
        false,
      );
    expect(isValidUsdtTransfer(transfer, "wallet", 10)).toBe(true);
    expect(
      isValidUsdtTransfer({ ...transfer, to: "other" }, "wallet", 10),
    ).toBe(false);
  });
});
it("never credits public transaction hashes", async () => {
  await expect(
    verifyUsdtTopup({
      organizationId: "o",
      amountUsd: 10,
      transactionId: "a".repeat(64),
    }),
  ).rejects.toThrow();
});
