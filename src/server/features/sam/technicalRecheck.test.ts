import { it, expect } from "vitest";
import { analyzeHtml } from "@/server/lib/audit/page-analyzer";
import { testFinding } from "./technicalRecheck";
it("AT17 rechecks a single supported observation and never guesses unsupported rules", () => {
  const url = "https://project.test/a";
  const page = analyzeHtml(
    '<html><head><link rel="canonical" href="/a"></head><body><h1>یک</h1><h1>دو</h1></body></html>',
    url,
    200,
    0,
  );
  expect(testFinding("canonicalized-page", page, url)).toBe(false);
  expect(testFinding("multiple-h1", page, url)).toBe(true);
  expect(testFinding("canonical-conflict", page, url)).toBeNull();
});
