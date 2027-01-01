import { sortBy } from "remeda";
import { z } from "zod";
import { weights } from "@/shared/liveWriting";
import { createHash } from "node:crypto";
const pair = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1),
  reference: z.string().trim().min(1),
  sources: z.array(z.string()).min(1),
});
const mark = z
  .object({
    blindId: z.string(),
    judge: z.enum(["technical", "editorial", "third"]),
    scores: z.array(z.number().int().min(0).max(5)).length(6),
    hardFail: z.boolean(),
    fakeCitation: z.boolean(),
    leakage: z.boolean(),
    minutes: z.number().nonnegative(),
    evidence: z.array(z.string().trim().min(1)),
  })
  .refine(
    (m) =>
      m.evidence.length >= m.scores.filter((n) => n < 5).length &&
      (!(m.hardFail || m.fakeCitation || m.leakage) || m.evidence.length > 0),
  );
type Mark = z.infer<typeof mark>;
const score = (a: number[]) =>
  a.reduce((v, n, i) => v + (n * weights[i]) / 5, 0);
function median(data: number[]) {
  const a = sortBy(data, (x) => x);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
}
export function blind(data: unknown, seed: string) {
  const hash = (v: unknown) =>
    createHash("sha256")
      .update(JSON.stringify([seed, v]))
      .digest("hex");
  const items = z.array(pair).length(10).parse(data);
  if (!seed || new Set(items.map((p) => p.id)).size !== 10)
    throw Error("invalid panel");
  const order = sortBy(
    items.map((p) => p.id),
    hash,
  );
  const key = new Map<string, boolean>();
  const sheets = items.map((p) => {
    const sides = [true, false].map((isEngine) => {
      const blindId = hash([
        p.id,
        p.text,
        p.reference,
        p.sources,
        isEngine,
      ]).slice(0, 20);
      key.set(blindId, isEngine);
      return { blindId, body: isEngine ? p.text : p.reference };
    });
    if (order.indexOf(p.id) < 5) sides.reverse();
    return { pair: p.id, sources: p.sources, sides };
  });
  return { sheets, key };
}
function consensus(marks: Mark[]) {
  const a = marks.find((m) => m.judge === "technical"),
    b = marks.find((m) => m.judge === "editorial"),
    c = marks.find((m) => m.judge === "third");
  if (!a || !b) return null;
  const disputed =
    Math.abs(score(a.scores) - score(b.scores)) > 15 ||
    a.hardFail !== b.hardFail;
  if (disputed && !c) return null;
  const panel = disputed && c ? [a, b, c] : [a, b];
  const scores = weights.map((_, i) => median(panel.map((m) => m.scores[i])));
  return {
    scores,
    total: score(scores),
    veto: marks.some((m) => m.hardFail || m.fakeCitation || m.leakage),
    minutes: b.minutes,
  };
}
export function evaluate(
  { key, sheets }: ReturnType<typeof blind>,
  rows: unknown,
  gates: { cap: boolean; critical: boolean; complete: boolean },
) {
  const votes = z.array(mark).parse(rows);
  if (
    votes.some((v) => !key.has(v.blindId)) ||
    new Set(votes.map((m) => m.blindId + m.judge)).size !== votes.length
  )
    throw Error("invalid vote");
  const results = sheets.map((s) => {
    const [x, y] = s.sides.map((p) =>
      consensus(votes.filter((v) => v.blindId === p.blindId)),
    );
    if (!x || !y) return null;
    const [engine, reference] = key.get(s.sides[0].blindId) ? [x, y] : [y, x];
    const delta = engine.total - reference.total;
    return {
      pair: s.pair,
      engine,
      reference,
      delta,
      tie: Math.abs(delta) < 3,
      minutes: engine.minutes - reference.minutes,
    };
  });
  const done = results.filter((v) => v !== null);
  if (done.length !== 10 || !gates.complete)
    return { status: "pending", results };
  const passed =
    gates.cap &&
    gates.critical &&
    !done.some((v) => v.engine.veto || v.engine.total < 75) &&
    done.filter((v) => v.engine.total >= 85).length >= 8 &&
    median(done.map((v) => v.delta)) >= -3 &&
    median(done.map((v) => v.minutes)) < 0 &&
    median(done.map((v) => v.engine.minutes)) <
      median(done.map((v) => v.reference.minutes));
  return { status: passed ? "go" : "no-go", results };
}
