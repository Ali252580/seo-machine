import { it, expect } from "vitest";
import { diagnose, validateDimensions } from "./searchDecision";
it("AT14/16 preserves low samples and forbids unsupported scope", () => {
  const a = { clicks: 4, impressions: 32, position: 30 };
  expect(diagnose(a, { ...a, clicks: 0 }).state).toBe("low_sample");
  expect(validateDimensions("generativeAi", ["query", "position"])).toBe(false);
});
it("protect high-ranking pages and split CTR from demand", () => {
  const d = diagnose(
    { clicks: 2140, impressions: 18697, position: 2.3 },
    { clicks: 1910, impressions: 17313, position: 2.3 },
  );
  expect(d.state).toBe("protect");
  expect(d.ctrEffect + d.impressionEffect).toBeCloseTo(-230);
  expect(
    diagnose(
      { clicks: 100, impressions: 400, position: 7 },
      { clicks: 60, impressions: 400, position: 7 },
    ).signal,
  ).toBe("snippet");
});
