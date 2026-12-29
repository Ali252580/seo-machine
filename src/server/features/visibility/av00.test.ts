import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
it("AV-00 pins the production evidence and checks existing integration points", () => {
  const report = readFileSync("docs/ai-visibility-phase-one.md", "utf8");
  expect(report).toContain("cb4a6f64d95d5b0f84ae7acd85e0de12ec9534f4");
  for (const [file, token] of [
    ["vercel.json", "build:vercel"],
    [".github/workflows/ci.yml", "test:ci"],
    ["src/serverFunctions/middleware.ts", "requireProjectContext"],
    ["src/db/audit.schema.ts", "auditPages"],
    ["src/client/lib/csv.ts", "buildCsv"],
  ])
    expect(readFileSync(file, "utf8")).toContain(token);
});
