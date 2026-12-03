import { describe, expect, it } from "vitest";
import { formatPersianDate } from "./format";

describe("formatPersianDate", () => {
  it("uses the Persian calendar and the date at midnight in Tehran", () => {
    expect(formatPersianDate("2025-03-20T20:30:00Z")).toBe("۱۴۰۴/۱/۱");
  });

  it("displays a placeholder when the saved date is invalid", () => {
    expect(formatPersianDate("invalid")).toBe("—");
  });
});
