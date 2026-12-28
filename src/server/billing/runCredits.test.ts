import { expect, it } from "vitest";
import { withRunCredits, runCredits, recordDebit } from "./runCredits";
it("isolates concurrent runs and ignores charges outside automation", async () => {
  recordDebit(100);
  const totals = await Promise.all(
    [1, 5, 0].map((n) =>
      withRunCredits(async () => {
        recordDebit(n);
        await Promise.resolve();
        recordDebit(n);
        return runCredits();
      }),
    ),
  );
  expect(totals).toEqual([2, 10, 0]);
  expect(runCredits()).toBeUndefined();
});
