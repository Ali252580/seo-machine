// From the repository root, install the isolated test driver, then run:
// npm install --prefix .cache/qa-users --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.3.14 drizzle-orm@0.45.2
// pnpm exec vitest run --config e2e/qa-users.config.mjs
import { defineConfig } from "vitest/config";
import { resolve } from "node:path";
export default defineConfig({
  resolve: { alias: { "@": resolve("src") } },
  test: { include: ["e2e/qa-users.scenario.ts"] },
});
