import { z } from "zod";
import {
  automaticSkills,
  type SkillRun,
  type AutomaticSkill,
} from "./automaticSkills";
import { sort } from "remeda";
const limit = z.number().int().min(0).max(100000000);
export const policySchema = z.object({
  revision: z.number().int().nonnegative().default(0),
  mode: z.enum(["shadow", "enforce"]).default("shadow"),
  perRun: limit.default(0),
  daily: limit.default(0),
  monthly: limit.default(0),
  organization: limit.default(0),
  cadence: z
    .partialRecord(
      z.enum(automaticSkills.map((s) => s.name)),
      z.number().int().min(1).max(365),
    )
    .default({}),
  notBefore: z.string().datetime().optional(),
  maxLateness: z.number().min(1).max(90).default(7),
  drop: z.number().int().min(1).max(1000000).default(5),
  relative: z.number().min(0).max(100).default(0),
  baseline: z.number().int().nonnegative().default(5),
});
export type Policy = z.infer<typeof policySchema>;
export const defaultPolicy = policySchema.parse({});
export const dayMs = 86400000;
export function calendar(runs: SkillRun[], policy: Policy, now = Date.now()) {
  const anchor = Math.floor((now - 4 * 3600000) / dayMs) * dayMs + 4 * 3600000;
  const queue = automaticSkills.map(({ name }) => {
    const r = runs.find((t) => t.name === name);
    const days = policy.cadence[name] ?? (r?.status === "reviewed" ? 30 : 7);
    const due = Math.max(
      r ? Date.parse(r.updatedAt) + days * dayMs : 0,
      policy.notBefore ? Date.parse(policy.notBefore) : 0,
    );
    return {
      name,
      days,
      due,
      late: !!r && due + policy.maxLateness * dayMs < now,
    };
  });
  let slot = anchor + dayMs;
  return sort(queue, (a, b) => a.due - b.due).map((q) => {
    const eta = Math.max(
      slot,
      Math.ceil((q.due - 4 * 3600000) / dayMs) * dayMs + 4 * 3600000,
    );
    slot = eta + dayMs;
    return { ...q, eta };
  });
}
export function quote(
  name: AutomaticSkill | "weekly",
  policy: Policy,
  last?: number,
) {
  const free = name === "seo-audit";
  const high = free
    ? 0
    : policy.mode === "enforce"
      ? Math.min(
          policy.perRun,
          policy.daily,
          policy.monthly,
          policy.organization,
        )
      : null;
  return {
    low: 0,
    high,
    last,
    blocked: !free && high === 0,
    revision: policy.revision,
  };
}
export function slotKey(
  name: string,
  manual: boolean,
  now: number,
  revision: number,
) {
  return [
    name,
    manual ? "manual" : "cron",
    Math.floor((now - (manual ? 0 : 4 * 3600000)) / (manual ? 120000 : dayMs)),
    revision,
  ].join(":");
}
