import { expect, test } from "vitest";
import { blind, evaluate } from "./benchmark";
test("T17 balanced panel, third judge and safety veto", () => {
  const p = blind(
    Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      text: "one",
      reference: "two",
      sources: ["doc"],
    })),
    "private",
  );
  expect(p.sheets.filter((s) => s.sides[0].body === "one")).toHaveLength(5);
  expect(JSON.stringify(p.sheets)).not.toContain("engine");
  const votes = p.sheets.flatMap((s) =>
    s.sides.flatMap((v) =>
      ["technical", "editorial"].map((judge) => ({
        blindId: v.blindId,
        judge,
        scores: [5, 4, 4, 5, 4, 5],
        hardFail: false,
        fakeCitation: false,
        leakage: false,
        minutes: p.key.get(v.blindId) ? 14 : 15,
        evidence: ["a", "b", "c"],
      })),
    ),
  );
  const gates = { cap: true, critical: true, complete: true };
  expect(evaluate(p, votes, gates).results[0]?.engine.total).toBe(89);
  expect(evaluate(p, votes, gates).status).toBe("go");
  expect(
    evaluate(
      p,
      votes.map((v) => ({ ...v, minutes: 15 })),
      gates,
    ).status,
  ).toBe("no-go");
  expect(
    evaluate(
      p,
      votes.map((v) => ({ ...v, leakage: p.key.get(v.blindId) })),
      gates,
    ).status,
  ).toBe("no-go");
  const v = votes.find((r) => p.key.get(r.blindId))!;
  v.hardFail = true;
  expect(evaluate(p, votes, gates).status).toBe("pending");
  expect(evaluate(p, [...votes, { ...v, judge: "third" }], gates).status).toBe(
    "no-go",
  );
});
