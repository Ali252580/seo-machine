import { readFileSync } from "node:fs";
import { z } from "zod";
import {
  blind,
  evaluate,
} from "../src/server/features/content/writingV2/benchmark";
function read(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}
const [file, marks] = process.argv.slice(2);
const seed = process.env.WRITING_PANEL_SEED;
if (!file || !seed)
  throw Error("Provide a local panel file and WRITING_PANEL_SEED.");
const panelSchema = z
  .array(
    z.object({
      id: z.string(),
      brief: z.string().trim().min(10),
      text: z.string().trim().min(1),
      reference: z.string().trim().min(1),
      human: z.string().trim().min(1),
      sources: z.array(z.string().trim().min(1)).min(1),
      origin: z.string().trim().min(1),
      costUsd: z.number().nonnegative(),
      capUsd: z.number().nonnegative(),
    }),
  )
  .length(10);
const data = panelSchema.parse(read(file));
if (new Set(data.flatMap((p) => [p.text, p.reference, p.human])).size !== 30)
  throw Error("Duplicate submissions.");
const build = (against: "reference" | "human") =>
  blind(
    data.map((p) => ({
      ...p,
      reference: p[against],
      sources: [p.brief, ...p.sources],
    })),
    seed + against,
  );
const panels = { baseline: build("reference"), comparison: build("human") };
if (!marks) {
  console.log(
    JSON.stringify(
      {
        baseline: panels.baseline.sheets,
        comparison: panels.comparison.sheets,
      },
      null,
      2,
    ),
  );
} else {
  const ballot = z.array(
    z
      .object({
        blindId: z.string(),
        reviewer: z.string().trim().min(1),
        judge: z.enum(["technical", "editorial", "third"]),
      })
      .passthrough(),
  );
  const votes = z
    .object({ baseline: ballot, comparison: ballot })
    .parse(read(marks));
  const audit = (group: keyof typeof panels) => {
    const reviewers = new Map<string, Set<string>>();
    for (const entry of votes[group]) {
      const set = reviewers.get(entry.blindId) ?? new Set<string>();
      if (set.has(entry.reviewer))
        throw Error("Reviewers must be independent.");
      set.add(entry.reviewer);
      reviewers.set(entry.blindId, set);
    }
    return evaluate(panels[group], votes[group], {
      complete: true,
      critical: true,
      cap: data.every((p) => p.costUsd <= p.capUsd && p.capUsd <= 0.16),
    });
  };
  const baseline = audit("baseline"),
    comparison = audit("comparison");
  const status =
    baseline.status === "go" && comparison.status === "go"
      ? "go"
      : baseline.status === "no-go" || comparison.status === "no-go"
        ? "no-go"
        : "pending";
  console.log(
    JSON.stringify(
      {
        status,
        baseline,
        comparison,
        usd: data.reduce((sum, x) => sum + x.costUsd, 0),
      },
      null,
      2,
    ),
  );
  if (status !== "go") process.exitCode = 1;
}
