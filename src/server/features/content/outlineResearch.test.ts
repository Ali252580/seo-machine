import { it, expect, vi } from "vitest";
import { outlineResearch } from "./outlineResearch";
const mock = vi.hoisted(() => ({
  generate: vi.fn<(input: { system: string }) => Promise<unknown>>(),
  check: vi.fn(),
  spend: vi.fn(),
}));
vi.mock("ai", () => ({ generateText: mock.generate }));
vi.mock("@/server/lib/text-model", () => ({
  getTextModel: () => ({ provider: "openai", model: () => "test" }),
}));
vi.mock("@/server/lib/openrouter-cost", () => ({
  textModelCostUsd: () => 0.002,
}));
vi.mock("@/server/billing/subscription", () => ({
  checkUsageCreditsDepleted: mock.check,
  trackUsageCreditSpend: mock.spend,
}));
const customer = {
  userId: "u",
  organizationId: "org",
  userEmail: "a@example.com",
};
it("uses the current project's research once, charges it and rejects a cut-off plan", async () => {
  const text =
    "مخاطب طراح بام است.\nروش انتخاب گیاهان مقاوم\nنمونهٔ اجرای آبیاری\nبررسی امکان اجرا";
  mock.check.mockResolvedValue({ depleted: false, monthlyRemaining: 1 });
  mock.generate
    .mockResolvedValueOnce({ finishReason: "stop", text })
    .mockResolvedValueOnce({ finishReason: "length", text });
  const evidence = { brand: ["garden"], sources: ["A", "B"] };
  expect(await outlineResearch(customer, evidence)).toEqual(text);
  expect(mock.generate).toHaveBeenCalledWith(
    expect.objectContaining({
      prompt: JSON.stringify(evidence),
      maxRetries: 0,
    }),
  );
  expect(mock.spend).toHaveBeenCalledWith(
    expect.objectContaining({ customerId: "org", costUsd: 0.002 }),
  );
  expect(await outlineResearch(customer, evidence)).toBeNull();
});
it("discards a generated comparison when the question only asks for a definition", async () => {
  mock.check.mockResolvedValue({ depleted: false, monthlyRemaining: 1 });
  mock.generate.mockResolvedValueOnce({
    finishReason: "stop",
    text: "روف گاردن چیست و چه تفاوتی با تراس سبز دارد؟ اجزای اصلی و مثال عملی را توضیح بده.",
  });
  expect(
    await outlineResearch(
      customer,
      {},
      {
        keyword: "روف گاردن چیه",
        comparison: false,
        synonyms: ["روف گاردن", "بام سبز"],
      },
    ),
  ).toBeNull();
  expect(mock.generate.mock.lastCall?.[0].system).toContain("هم‌معنا");
});
it("keeps complete cited outlines over the former 900-character limit", async () => {
  mock.check.mockResolvedValue({ depleted: false, monthlyRemaining: 1 });
  const text = "مشخصات و نحوهٔ کار [صفحهٔ فعلی] ".repeat(32).trim();
  expect(text.length).toBeGreaterThan(900);
  mock.generate
    .mockResolvedValueOnce({ finishReason: "stop", text })
    .mockResolvedValueOnce({ finishReason: "stop", text: text.repeat(2) });
  expect(await outlineResearch(customer, {})).toBe(text);
  expect(await outlineResearch(customer, {})).toBeNull();
});
it("respects the app wallet before using the model", async () => {
  mock.check.mockResolvedValue({ depleted: true });
  mock.generate.mockClear();
  await expect(outlineResearch(customer, {})).rejects.toMatchObject({
    code: "INSUFFICIENT_CREDITS",
  });
  expect(mock.generate).not.toHaveBeenCalled();
});
