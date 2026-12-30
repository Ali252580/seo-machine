import { it, expect } from "vitest";
import { downloadText, groupFor } from "./reportDownload";
it("AT29/34 exports neutralize spreadsheet formulas and active HTML and keep versions", () => {
  const row = {
    name: "seo-audit" as const,
    tools: [],
    report: "=1+1<script>bad</script>",
    updatedAt: "2026-01-01",
    status: "reviewed" as const,
  };
  expect(downloadText(row, "csv")).toContain("'=1+1");
  expect(downloadText(row, "md")).not.toContain("<script>");
  expect(downloadText(row, "md")).toContain("2026-01-01");
});
it("AT01/34 stale, invalidated and rejected items stay out of the daily list", () => {
  const now = new Date().toISOString();
  expect(groupFor({ validity: "obsolete" }, now)).toBe("archive");
  expect(groupFor({ decision: "rejected" }, now)).toBe("rejected");
  expect(groupFor({}, "2020-01-01")).toBe("archive");
  expect(groupFor({}, now)).toBe("review");
});
