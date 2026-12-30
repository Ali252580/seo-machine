import { it, expect } from "vitest";
import {
  calendar,
  defaultPolicy,
  quote,
  slotKey,
  dayMs,
} from "@/shared/automationPolicy";
it("AT09/11/12 stable UTC slots and changed policies, no drift", () => {
  const now = Date.parse("2026-12-30T04:01:00Z");
  expect(slotKey("x", false, now, 1)).toEqual(
    slotKey("x", false, now + 3600000, 1),
  );
  expect(slotKey("x", false, now, 2)).not.toEqual(slotKey("x", false, now, 1));
  const q = calendar([], defaultPolicy, now);
  expect(q.at(-1)!.eta - q[0].eta).toBe(8 * dayMs);
  expect(new Date(q[0].eta).getUTCHours()).toBe(4);
});
it("AT30 free checks stay available under zero policy", () => {
  const policy = { ...defaultPolicy, mode: "enforce" as const };
  expect(quote("seo-coach", policy).blocked).toBe(true);
  expect(quote("seo-audit", policy).blocked).toBe(false);
  expect(quote("weekly", defaultPolicy).high).toBeNull();
});
