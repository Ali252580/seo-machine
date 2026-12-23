import type { GscSearchAnalyticsRow as Row } from "@/server/lib/gscClient";

export type SearchSignal = {
  kind: "position" | "clicks" | "impressions";
  query: string | null;
  before: number;
  after: number;
};
export type SearchSnapshot = {
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
  signals: SearchSignal[];
  limited: boolean;
  compared: number;
};

export function dayOffset(day: string, offset: number) {
  return new Date(Date.parse(day + "T00:00:00Z") + offset * 86400000)
    .toISOString()
    .slice(0, 10);
}

export function googleDay(now: Date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// Daily rows with no data are omitted by Google. Never fill gaps with zeroes.
export function completeWeeks(rows: Row[], today: string) {
  const days = new Map(
    rows.flatMap((r) => {
      const d = r.keys?.[0];
      return d &&
        /^\d{4}-\d{2}-\d{2}$/.test(d) &&
        d < today &&
        r.impressions > 0
        ? [[d, r] as const]
        : [];
    }),
  );
  const end = [...days.keys()].reduce(
    (latest, d) => (d > latest ? d : latest),
    "",
  );
  if (!end || end < dayOffset(today, -5)) return null;
  const totals = { clicks: 0, impressions: 0 };
  const previous = { ...totals };
  for (let i = 0; i < 14; i++) {
    const row = days.get(dayOffset(end, -i));
    if (!row) return null;
    const period = i < 7 ? totals : previous;
    period.clicks += row.clicks;
    period.impressions += row.impressions;
  }
  return {
    end,
    start: dayOffset(end, -6),
    previousStart: dayOffset(end, -13),
    previousEnd: dayOffset(end, -7),
    totals,
    previous,
  };
}

export function searchSignals(
  weeks: NonNullable<ReturnType<typeof completeWeeks>>,
  current: Row[],
  past: Row[],
  limit: number,
): SearchSnapshot {
  const { totals, previous, ...period } = weeks;
  const signals: SearchSignal[] = [];
  for (const kind of ["clicks", "impressions"] as const) {
    const before = previous[kind],
      after = totals[kind];
    if (
      before - after >= (kind === "clicks" ? 10 : 100) &&
      after * 10 <= before * 7
    )
      signals.push({ kind, before, after, query: null });
  }
  const byQuery = new Map(past.map((r) => [r.keys?.[0], r]));
  const drops: SearchSignal[] = [];
  let compared = 0;
  for (const row of current) {
    const query = row.keys?.[0],
      prev = byQuery.get(query);
    if (
      !query ||
      !prev ||
      Math.min(row.impressions, prev.impressions) < 50 ||
      !(
        prev.position >= 1 &&
        prev.position <= 20 &&
        row.position >= 1 &&
        Number.isFinite(row.position)
      )
    )
      continue;
    compared++;
    if (row.position - prev.position >= 3)
      drops.push({
        kind: "position",
        query,
        before: prev.position,
        after: row.position,
      });
  }
  drops.sort((a, b) => b.after - b.before - (a.after - a.before));
  return {
    ...period,
    compared,
    signals: [...signals, ...drops.slice(0, 10)],
    limited: current.length >= limit || past.length >= limit,
  };
}
