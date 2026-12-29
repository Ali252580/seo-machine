import { it, expect } from "vitest";
import { growthModel, retention, firstPayments } from "./growth-model";
const user = {
  id: "u",
  createdAt: "2026-01-01T12:00:00Z",
  blocked: [],
  workspaces: [{ id: "o" }],
  liveRankAdmin: false,
  staffRole: "user",
};
const range = { from: "2026-01-01", to: "2026-01-31" };
const facts = {
  excluded: [],
  payments: [{ org: "o", at: "2026-01-05 12:00:00" }],
  events: [{ uid: "system", at: "2026-01-31", kind: "usage" }],
};
it("does not turn a payment, signup, system call or failure into activity", () => {
  const [r] = growthModel(
    [user],
    {
      ...facts,
      events: [
        ...facts.events,
        { uid: "u", at: "2026-01-28", kind: "job_failed" },
      ],
    },
    range,
  );
  expect(r).toMatchObject({
    paid: true,
    failed: true,
    active: false,
    activated: false,
    inactive: true,
  });
  expect(firstPayments(facts, new Set(["o"]), range)).toBe(1);
});
it("counts each returning person once and excludes immature weeks", () => {
  const rows = growthModel(
    [user, { ...user, id: "new", createdAt: "2026-01-28" }],
    {
      ...facts,
      events: ["2026-01-08", "2026-01-10", "2026-02-01"].map((at) => ({
        uid: "u",
        at,
        kind: "report_completed",
      })),
    },
    range,
  );
  expect(retention(rows, 0)).toEqual({ back: 1, base: 1 });
  expect(retention(rows, 1)).toEqual({ back: 0, base: 1 });
  expect(retention(rows, 2)).toEqual({ back: 0, base: 0 });
  expect(rows[0]).toMatchObject({ hours: 156, weekly: false, active: true });
});
it("separates staff and test accounts and ignores future signups", () => {
  const rows = growthModel(
    [
      user,
      { ...user, id: "staff", staffRole: "support" },
      { ...user, id: "future", createdAt: "2026-02-01" },
    ],
    { ...facts, excluded: ["u"] },
    range,
  );
  expect(rows.map((r) => r.excluded)).toEqual([true, true]);
});
