import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { normalizeAmount, creditAmount, walletLabel } from "@/shared/wallet";
const getEnv = vi.hoisted(() => vi.fn());
vi.mock("@/server/lib/runtime-env", () => ({ getOptionalEnvValue: getEnv }));
const send = vi.fn();
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VERCEL", "0");
  vi.stubGlobal("fetch", send);
  getEnv.mockReset();
  send.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("parses Persian and Arabic amounts without changing units or accepting partial input", () => {
  expect(normalizeAmount("۱٬۲۳۴٬۵۶۷")).toBe(1234567);
  expect(normalizeAmount("٠٫٠١٧")).toBe(0.017);
  for (const bad of ["", "۱۲٬۳", "1e4", "-100", "۵ دلار"])
    expect(normalizeAmount(bad)).toBeNaN();
  expect(creditAmount(250000, "IRR", 1000000)).toBe(250);
  expect(creditAmount(1, "IRR", null)).toBeNull();
  expect(creditAmount(0.017, "USD", null)).toBe(17);
  expect(walletLabel(0.017, null)).toBe("۱۷ اعتبار");
  expect(walletLabel(0.017, 1000000)).toBe("۱۷٬۰۰۰ ریال");
});
it("converts a configured toman rate exactly once, without fetching", async () => {
  const { getWalletQuote } = await import("./wallet-exchange-rate");
  getEnv.mockReturnValue("100000");
  expect(await getWalletQuote()).toMatchObject({
    source: "environment",
    rials: 1000000,
  });
  expect(send).not.toHaveBeenCalled();
});
it("shares open-market quotes between requests and does not cache a wallet", async () => {
  const { getWalletQuote } = await import("./wallet-exchange-rate");
  send.mockResolvedValueOnce(
    Response.json({
      status: "ok",
      stats: { "usdt-rls": { latest: "1234567", isClosed: false } },
    }),
  );
  const quotes = await Promise.all([getWalletQuote(), getWalletQuote()]);
  expect(quotes[0]).toMatchObject({ source: "nobitex", rials: 1234567 });
  expect(quotes[1]).toEqual(quotes[0]);
  expect(send).toHaveBeenCalledTimes(1);
});
it("falls back to the quoted equivalent of a toman market if the rial market is closed", async () => {
  const { getWalletQuote } = await import("./wallet-exchange-rate");
  send
    .mockResolvedValueOnce(
      Response.json({
        status: "ok",
        stats: { "usdt-rls": { latest: "1234567", isClosed: true } },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        success: true,
        result: { symbols: { USDTTMN: { stats: { lastPrice: "123456.00" } } } },
      }),
    );
  expect(await getWalletQuote()).toMatchObject({
    source: "wallex",
    rials: 1234560,
  });
});
it("never substitutes a fabricated rate on network failure", async () => {
  const { getWalletQuote } = await import("./wallet-exchange-rate");
  send.mockRejectedValue(new Error("offline"));
  expect(await getWalletQuote()).toMatchObject({
    source: "unavailable",
    rials: null,
  });
});
