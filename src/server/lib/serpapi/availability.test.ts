import { expect, it } from "vitest";
import { noteBalance, backupSlot, available } from "./availability";
it("isolates depleted provider slots and expires stale observations", () => {
  const slot = backupSlot(2);
  noteBalance(slot, 0, 1);
  noteBalance(slot, undefined, 2);
  expect(available(slot, 3)).toBe(false);
  expect(available(backupSlot(0), 3)).toBe(true);
  expect(available(slot, 300001)).toBe(true);
  noteBalance(slot, 3, 4);
  expect(available(slot, 5)).toBe(true);
});
