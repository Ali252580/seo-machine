import { describe, expect, it } from "vitest";
import { cpcInput, cpcTable, cpcToUsd, formatCpc } from "./cpc";

describe("click costs", () => {
  const rate = 1000000;
  it("uses the wallet rate for display, including free and unknown clicks", () => {
    expect(formatCpc(1.25, rate)).toBe("۱٬۲۵۰٬۰۰۰ ریال");
    expect(formatCpc(0, rate)).toBe("۰ ریال");
    expect(formatCpc(null, rate)).toBe("—");
    expect(formatCpc(1.25, null)).toBe("۱٫۲۵ دلار");
  });
  it("keeps the query in USD while accepting local digits and blank limits", () => {
    expect(cpcInput("1.25", rate)).toBe("1250000");
    expect(cpcToUsd("۱٬۲۵۰٬۰۰۰", rate)).toBe("1.25");
    expect(cpcToUsd("١٢٣", rate)).toBe("0.000123");
    expect(cpcToUsd("", rate)).toBe("");
    expect(cpcInput("", rate)).toBe("");
    expect(cpcToUsd("۰٫۵", null)).toBe("0.5");
  });
  it("converts only the price column for export", () => {
    const rows = [
      [22, 1],
      [37, ""],
    ];
    expect(cpcTable(["Clicks", "CPC"], rows, rate, 1)).toEqual({
      headers: ["Clicks", "CPC (IRR)"],
      rows: [
        [22, rate],
        [37, ""],
      ],
    });
    expect(cpcTable(["Clicks", "CPC"], rows, null, 1)).toEqual({
      headers: ["Clicks", "CPC (USD)"],
      rows,
    });
  });
});
