import { sort } from "remeda";
import {
  type Page,
  type Schedule,
  type Member,
  type Lab,
  type Metric,
  type Alert,
  type Shot,
  type Field,
  metrics,
  verdict,
} from "./model";
export const day = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export function local(t: number, zone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(t);
  const get = (name: string) => parts.find((p) => p.type === name)?.value;
  return (
    get("year") +
    "-" +
    get("month") +
    "-" +
    get("day") +
    "T" +
    get("hour") +
    ":" +
    get("minute")
  );
}
export function weekAt(t: number, zone: string) {
  const d = Date.parse(local(t, zone).slice(0, 10));
  return iso(d - ((new Date(d).getUTCDay() + 1) % 7) * day);
}
export const shiftWeek = (w: string, n: number) =>
  iso(Date.parse(w) + n * 7 * day);
export function nextSlot(s: Schedule, now: number) {
  if (!s.enabled) return null;
  // Resolve the wall clock with the zone's offset at the target date. Move a DST gap to the next valid minute.
  const w = weekAt(now, s.zone);
  for (let week = 0; week < 3; week++) {
    const date = iso(Date.parse(w) + (((s.day + 1) % 7) + week * 7) * day);
    const target = date + "T" + s.hour,
      wall = Date.parse(target + "Z");
    let utc = wall;
    for (let i = 0; i < 4; i++) {
      const delta = wall - Date.parse(local(utc, s.zone) + "Z");
      if (!delta) break;
      utc += delta;
    }
    for (let i = 0; i < 180 && local(utc, s.zone) < target; i++) utc += 60000;
    if (utc > now) return new Date(utc).toISOString();
  }
  return null;
}
export function selectPages(pages: Page[], s: Schedule) {
  const result: Member[] = [];
  const add = (p: Page | undefined, why: Member["why"]) => {
    if (p && result.length < s.count && !result.some((q) => q.url === p.url))
      result.push({ ...p, why });
  };
  for (const id of s.pins)
    add(
      pages.find((p) => p.id === id),
      "pin",
    );
  const traffic = sort(
    pages.filter((p) => p.clicks !== undefined),
    (a, b) =>
      (b.clicks ?? 0) - (a.clicks ?? 0) ||
      (b.impressions ?? 0) - (a.impressions ?? 0) ||
      a.url.localeCompare(b.url),
  );
  for (const p of traffic) add(p, "gsc");
  for (const p of pages.filter((item) => item.source === "key")) add(p, "key");
  const samples = pages.filter((p) => !!p.audit || p.source === "home");
  const seen = new Set(result.map((p) => p.template));
  for (const p of samples)
    if (!seen.has(p.template)) {
      add(p, p.audit ? "audit" : "home");
      seen.add(p.template);
    }
  for (const p of samples) add(p, p.audit ? "audit" : "home");
  return result;
}
const major = (v: string | null) => v?.match(/^v?(\d+)(?:\.|$)/)?.[1];
export function comparable(a: Lab, b: Lab) {
  return (
    a.device === b.device &&
    a.url === b.url &&
    a.engine === b.engine &&
    !!major(a.version) &&
    major(a.version) === major(b.version)
  );
}
export function baseline(m: Metric, lab: Lab, week: string, history: Shot[]) {
  const values: number[] = [];
  for (let i = 1; i <= 4 && values.length < 3; i++) {
    const prior = history.find(
      (h) =>
        h.kind === "weekly" &&
        h.week === shiftWeek(week, -i) &&
        h.lab &&
        comparable(h.lab, lab),
    )?.lab?.[m];
    if (typeof prior === "number" && Number.isFinite(prior)) values.push(prior);
  }
  values.sort((a, b) => a - b);
  return values.length === 3
    ? values[1]
    : values.length === 2
      ? (values[0] + values[1]) / 2
      : null;
}
export function dropped(m: Metric, base: number, v: number) {
  if (m === "score") return base - v >= 10;
  if (m === "lcp") return base > 0 && v - base >= 500 && v >= base * 1.2;
  return v - base >= 0.1 - Number.EPSILON;
}
export function fieldDrop(old: Field, f: Field) {
  const full = (x: Field) =>
    Date.parse(x.end) - Date.parse(x.start) === 27 * day;
  return (
    old.device === f.device &&
    old.scope === f.scope &&
    old.url === f.url &&
    old.end < f.start &&
    full(old) &&
    full(f) &&
    (old.inp === null) === (f.inp === null) &&
    verdict(old) === "قبول" &&
    verdict(f) === "رد"
  );
}
export function observe(
  alerts: Alert[],
  shot: Shot,
  history: Shot[],
  week: string,
) {
  const { lab, field, page, device, at, id } = shot;
  const common = { page: page.id, device, at, reading: id, week, seen: false };
  if (
    field &&
    !shot.fieldCached &&
    verdict(field) === "قبول" &&
    Date.parse(field.end) - Date.parse(field.start) === 27 * day
  ) {
    const open = alerts.find(
      (a) =>
        a.metric === "crux" &&
        a.state === "open" &&
        a.device === device &&
        a.hasInp === (field.inp !== null) &&
        (field.scope === "origin"
          ? a.origin === field.url
          : !a.origin && a.page === page.id) &&
        a.period &&
        a.period.split(" / ")[1] < field.start,
    );
    if (open) {
      open.state = "improved";
      open.recovered = week;
    }
  }
  if (field && !shot.fieldCached && verdict(field) === "رد") {
    const origin = field.scope === "origin" ? field.url : undefined;
    const old = history
      .map((h) => h.field)
      .find(
        (f) =>
          f &&
          f.end < field.start &&
          f.url === field.url &&
          f.device === device &&
          f.scope === field.scope &&
          verdict(f) !== "نامشخص",
      );
    if (
      old &&
      fieldDrop(old, field) &&
      !alerts.some(
        (a) =>
          a.metric === "crux" &&
          a.device === device &&
          a.state === "open" &&
          (origin ? a.origin === origin : !a.origin && a.page === page.id),
      )
    )
      alerts.push({
        ...common,
        id: id + "-crux",
        metric: "crux",
        state: "open",
        base: 1,
        value: 0,
        origin,
        hasInp: field.inp !== null,
        previous: old.start + " / " + old.end,
        period: field.start + " / " + field.end,
      });
  }
  if (!lab || shot.kind === "manual") return false;
  let confirm = false;
  for (const m of metrics) {
    const value = lab[m];
    const same = alerts.filter(
      (a) => a.page === page.id && a.device === device && a.metric === m,
    );
    if (shot.kind === "confirm") {
      const a = same.find((x) => x.week === week && x.state === "waiting");
      if (
        a &&
        value !== null &&
        a.baselineLab &&
        comparable(a.baselineLab, lab) &&
        Date.parse(lab.at) - Date.parse(a.baselineLab.at) >= 300000
      ) {
        a.confirm = value;
        a.confirmation = shot.id;
        a.state = dropped(m, a.base, value) ? "open" : "unconfirmed";
      }
      continue;
    }
    const open = same.find((a) => a.state === "open");
    if (open) {
      if (
        value === null ||
        !open.baselineLab ||
        !comparable(open.baselineLab, lab)
      )
        continue;
      if (dropped(m, open.base, value)) delete open.recovery;
      else if (open.recovery === shiftWeek(week, -1)) {
        open.state = "improved";
        open.recovered = week;
      } else open.recovery = week;
      continue;
    }
    const past = history.filter((h) => h.page.id === page.id);
    const base = baseline(m, lab, week, past);
    if (
      base === null ||
      value === null ||
      !dropped(m, base, value) ||
      same.some((a) => a.week === week)
    )
      continue;
    const previousAt = past.find(
      (h) => h.kind === "weekly" && h.lab && comparable(h.lab, lab),
    )?.lab?.at;
    alerts.push({
      ...common,
      id: id + "-" + m,
      metric: m,
      base,
      value,
      previousAt,
      state: "waiting",
      baselineLab: { ...lab, findings: [], passed: [] },
    });
    confirm = true;
  }
  return confirm;
}
export function sharedIssues(shots: Shot[]) {
  const labs = shots.filter((x) => x.kind === "weekly" && x.lab);
  const by = new Map<
    string,
    { shot: Shot; finding: NonNullable<Shot["lab"]>["findings"][number] }[]
  >();
  for (const shot of labs)
    for (const finding of shot.lab?.findings ?? []) {
      const key = JSON.stringify([
        shot.device,
        shot.page.template ?? "",
        finding.rule,
        finding.resource,
      ]);
      const bucket = by.get(key) ?? [];
      if (!bucket.some((i) => i.shot.page.id === shot.page.id))
        bucket.push({ shot, finding });
      by.set(key, bucket);
    }
  return Array.from(by.values())
    .filter((b) => b.length >= 2)
    .map((items) => {
      const { device, page } = items[0].shot;
      return {
        items,
        total: new Set(
          labs
            .filter(
              (x) => x.device === device && x.page.template === page.template,
            )
            .map((x) => x.page.id),
        ).size,
      };
    });
}
