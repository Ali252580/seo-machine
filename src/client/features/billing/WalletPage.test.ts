import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Route } from "@/routes/_app/billing";

const { account } = vi.hoisted(() => ({ account: vi.fn() }));
vi.mock("@/client/features/billing/useBillingAccount", () => ({
  useBillingAccount: account,
}));
vi.mock("@/serverFunctions/billing", () => ({}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: "a",
}));

function render(overrides: Record<string, unknown> = {}) {
  account.mockReturnValue({
    data: {
      credits: 17,
      organizationId: "org",
      spendable: 12,
      reserved: 5,
      balanceUsd: 0.017,
      canManage: true,
      walletQuote: { rials: 2934090, source: "nobitex" },
      ...overrides,
    },
  });
  const Page = Route.options.component;
  if (!Page) throw new Error("Missing billing page");
  return renderToStaticMarkup(createElement(Page));
}
it("shows only the rial wallet and manual help when payments are offline", () => {
  const view = render();
  expect(view).toContain("۴۹٬۸۸۰ ریال");
  expect(view).toContain("مدیر سامانه");
  expect(view).not.toMatch(/انتخاب بسته|پرداخت ریالی|پرداخت با تتر|دلار/);
});
it("keeps unavailable payment methods out of checkout", () => {
  const rial = render({ zarinpalEnabled: true });
  expect(rial).toContain("بررسی مبلغ نهایی");
  expect(rial).toContain("۱۲ اعتبار");
  expect(rial).not.toContain("پرداخت با تتر");
  const usdt = render({ usdtEnabled: true, usdtWallet: "test-address" });
  expect(usdt).not.toContain("پرداخت با تتر");
  expect(usdt).not.toContain("test-address");
  expect(usdt).not.toContain("پرداخت ریالی");
  expect(render({ usdtEnabled: true })).not.toContain("انتخاب بسته");
});
it("does not offer packages to members or the unlimited administrator", () => {
  const member = render({ canManage: false, zarinpalEnabled: true });
  expect(member).toContain("مالک فضای کاری");
  expect(member).not.toContain("انتخاب بسته");
  const admin = render({ unlimited: true, zarinpalEnabled: true });
  expect(admin).toContain("نامحدود");
  expect(admin).not.toContain("انتخاب بسته");
});
