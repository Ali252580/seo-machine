import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CustomerUsage } from "./CustomerUsage";
import { planLabel, creditLabel } from "./format";
import { expect, it } from "vitest";
import { eventValue } from "./HistoryChange";
it("labels quota scopes and never displays serialized settings", () => {
  expect(eventValue("speed-quota", "default")).toBe("تنظیمات پیش‌فرض");
  const next = eventValue(
    "speed-quota",
    '{"psiMinute":25,"project":20,"psi":200}',
  );
  expect(next).toContain("کل سامانه در دقیقه ۲۵ درخواست");
  expect(next).toContain("هر پروژه در روز ۲۰ درخواست");
  expect(next).toContain("کل سامانه در روز ۲۰۰ درخواست");
  expect(eventValue("speed-quota", "{oops")).not.toContain("oops");
  expect(
    eventValue("speed:quota", '{"psiMinute":1,"project":0,"psi":0}'),
  ).toContain("روز ۰ درخواست");
  expect(eventValue("rate", "auto")).toBe("نرخ خودکار");
  expect(eventValue("rate", "3000000")).toBe("۳٬۰۰۰٬۰۰۰ ریال");
});

it("distinguishes zero and missing wallets and shows credit units consistently", () => {
  expect(creditLabel(4.369)).toBe("۴٬۳۶۹ اعتبار");
  expect(creditLabel(0)).toBe("۰ اعتبار");
  expect(creditLabel(0, false)).toBe("کیف پول ثبت نشده");
  expect(planLabel("wallet")).toBe("پرداخت از کیف پول");
});

it("summarizes all 230 usage entries while rendering a page of 25", () => {
  const rows = Array.from({ length: 230 }, (_, i) => ({
    id: "item-" + i,
    feature: "speed",
    provider: "pagespeed",
    userEmail: "tester@example.test",
    projectId: null,
    projectName: null,
    userId: "u",
    organizationId: "o",
    organizationName: "demo",
    createdAt: "2026-12-20",
    rawCostMicros: 0,
    chargedCredits: 1,
    balanceAfter: 0,
    device: null,
    tariff: null,
    estimatedCredits: null,
    actorType: "user" as const,
  }));
  const html = renderToStaticMarkup(
    createElement(CustomerUsage, { org: true, rows }),
  );
  expect(html.match(/<details/g)).toHaveLength(25);
  expect(html).toContain("۲۳۰ اعتبار");
  expect(html).toContain("صفحهٔ ۱ از ۱۰");
  expect(html).not.toContain("item-25");
});
