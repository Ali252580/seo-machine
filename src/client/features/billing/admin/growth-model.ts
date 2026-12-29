import type { growthFacts } from "@/server/billing/growth";
type Person = {
  id: string;
  createdAt: string;
  blocked: string[];
  workspaces: { id: string }[];
  liveRankAdmin: boolean;
  staffRole: string;
};
type Facts = Awaited<ReturnType<typeof growthFacts>>;
const day = 86400000;
function instant(s: string) {
  return Date.parse(s.includes(" ") ? s.replace(" ", "T") + "Z" : s);
}
export function growthModel(
  users: Person[],
  facts: Facts,
  range: { from: string; to: string },
  now = Date.now(),
) {
  const start = instant(range.from),
    end = Math.min(now + 1, instant(range.to) + day);
  const activity = new Map<string, Set<number>>(),
    first = new Map<string, number>(),
    failures = new Set<string>();
  for (const e of facts.events) {
    const at = instant(e.at);
    if (!Number.isFinite(at) || at >= end || e.uid === "system") continue;
    if (e.kind === "job_failed") {
      if (at >= start) failures.add(e.uid);
      continue;
    }
    const dates = activity.get(e.uid) ?? new Set<number>();
    dates.add(Math.floor(at / day));
    activity.set(e.uid, dates);
    if (e.kind === "report_completed")
      first.set(e.uid, Math.min(first.get(e.uid) ?? Infinity, at));
  }
  const paid = new Map(
    facts.payments.flatMap((p) =>
      p.at && instant(p.at) < end ? [[p.org, instant(p.at)] as const] : [],
    ),
  );
  const cutoff = Math.ceil(end / day);
  return users
    .filter((u) => instant(u.createdAt) < end)
    .map((u) => {
      const joined = instant(u.createdAt),
        signup = Math.floor(joined / day);
      const dates = [...(activity.get(u.id) ?? [])].filter((d) => d >= signup);
      const last = dates.reduce((a, b) => Math.max(a, b), -Infinity);
      const value = first.get(u.id);
      const internal = u.liveRankAdmin || u.staffRole !== "user";
      const trial = !u.workspaces.some((w) => paid.has(w.id));
      const active = last >= cutoff - 30;
      return {
        id: u.id,
        month: u.createdAt.slice(0, 7),
        joined,
        internal,
        excluded: internal || facts.excluded.includes(u.id),
        paid: !trial,
        active,
        weekly: last >= cutoff - 7,
        period: dates.some((d) => d * day >= start),
        failed: failures.has(u.id),
        suspended: u.blocked.includes("account"),
        trial: trial && !value && joined >= (cutoff - 30) * day,
        inactive: !active && joined < (cutoff - 30) * day,
        activated: value != null && value >= joined,
        hours:
          value != null && value >= joined ? (value - joined) / 3600000 : null,
        firstInRange: value != null && value >= joined && value >= start,
        weeks: [1, 2, 4].map((week) => {
          const from = signup + week * 7;
          if ((from + 7) * day > end) return null;
          return dates.some((d) => d >= from && d < from + 7);
        }),
      };
    });
}
export type GrowthRow = ReturnType<typeof growthModel>[number];
export function retention(rows: GrowthRow[], index: number) {
  const eligible = rows.filter((r) => r.weeks[index] != null);
  return {
    base: eligible.length,
    back: eligible.filter((r) => r.weeks[index]).length,
  };
}
export function firstPayments(
  facts: Facts,
  orgs: Set<string>,
  range: { from: string; to: string },
) {
  return facts.payments.filter(
    (p) =>
      orgs.has(p.org) &&
      p.at &&
      instant(p.at) >= instant(range.from) &&
      instant(p.at) < instant(range.to) + day &&
      instant(p.at) <= Date.now(),
  ).length;
}
