import { sort } from "remeda";
import { z } from "zod";
import { proof, type Proof } from "./proof";

export const evidenceSchema = proof
  .pick({ identity: true, idConflict: true, ids: true })
  .extend({ url: z.string() });
type Evidence = z.infer<typeof evidenceSchema>;
export function evidence(url: string, p: Proof): Evidence {
  return { url, identity: p.identity, idConflict: p.idConflict, ids: p.ids };
}
export type Check = {
  url: string;
  at: string;
  source: "crawl" | "live" | "audit";
  proof: Evidence | null;
};
export function condition(p: Evidence | null) {
  if (!p) return "unknown";
  if (p.idConflict) return "mismatch";
  if (p.identity !== "valid") return p.identity;
  if (!p.ids) return "legacy";
  return p.ids.length ? "valid" : "noId";
}
function outcome(now: Check, earlier?: Check) {
  const status = condition(now.proof);
  if (status === "legacy" || status === "unknown") return "pending";
  const prior = earlier && condition(earlier.proof);
  if (status === "valid")
    return prior &&
      prior !== "valid" &&
      prior !== "legacy" &&
      prior !== "unknown"
      ? "fixed"
      : "ok";
  if (prior === "valid") return "returned";
  return "open";
}
export function track(checks: Check[]) {
  const groups = new Map<string, Check[]>();
  for (const c of checks) {
    const key = c.url.replace(/%[0-9a-f]{2}/gi, (x) => x.toUpperCase());
    const group = groups.get(key) ?? [];
    group.push(c);
    groups.set(key, group);
  }
  return Array.from(groups.values(), (items) => {
    const ordered = sort(items, (a, b) => Date.parse(b.at) - Date.parse(a.at));
    const timeline = ordered.filter((c, i) => !i || c.at !== ordered[i - 1].at);
    const latest = timeline[0];
    const previous = timeline
      .slice(1)
      .find((c) => c.proof && condition(c.proof) !== "legacy");
    return {
      latest,
      previous,
      timeline,
      state: outcome(latest, previous),
    } as const;
  });
}
