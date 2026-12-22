import { expect, it } from "vitest";
import { buildArticlePrompt } from "./buildArticlePrompt";
import { fallbackOutline } from "./fallbackOutline";
it("keeps unrelated comparisons out of suggested sections for a definition", () => {
  const evidence = {
    wordpressChecked: false,
    pages: [],
    existingPage: null,
    searchConsole: { status: "not_connected" },
    analytics: { status: "not_connected" },
    rankTracking: { status: "not_tracked" },
    clusterPlan: null,
    internalLinks: [],
    synonyms: ["روف گاردن", "بام سبز"],
    googleIdeas: [
      { phrase: "فرق روف گاردن و تراس سبز", action: "section" },
      { phrase: "اجزای روف گاردن", action: "section" },
    ],
  } as unknown as Parameters<typeof buildArticlePrompt>[2];
  const prompt = buildArticlePrompt(
    "روف گاردن چیه",
    "روف گاردن چیست؟",
    evidence,
    "post",
    "guide",
  );
  expect(prompt).toContain("هم‌معنا");
  expect(prompt).toContain("اجزای روف گاردن");
  expect(prompt).not.toContain("تراس سبز");
  expect(prompt.length).toBeLessThanOrEqual(8000);
});

it("does not put off-topic suggestions in the fallback definition outline", () => {
  const outline = fallbackOutline(
    "باغچه چیست؟",
    "guide",
    [{ phrase: "فرق باغچه با باغ", action: "section" }],
    false,
    { action: "بررسی", interest: "مقایسه باغ و باغچه" },
  );
  expect(outline).toContain("نمونهٔ ملموس");
  expect(outline).not.toContain("مقایسه");
  expect(outline).not.toContain("فرق");
});
