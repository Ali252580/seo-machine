import { sort } from "remeda";
import {
  type Shot,
  type Lab,
  fieldExplanation,
  labValue,
  type Alert,
  type Device,
  type Round,
  grade,
  metrics,
  scoreLabel,
} from "./model";
import { shiftWeek, weekAt } from "./monitor";

const statusLabel = {
  open: "افت تأییدشده",
  waiting: "منتظر تأیید",
  improved: "بهبود مشاهده شد",
  unconfirmed: "تأیید نشد",
  weak: "عملکرد ضعیف",
} as const;
type Status = keyof typeof statusLabel;
type Row = {
  page: string;
  device: Device;
  url: string;
  shot: string;
  at: string;
  state: Status;
  detail: string;
  confirmation?: string;
};
const fa = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 4 });
const metric = (m: string) =>
  m === "score" ? "امتیاز عملکرد" : m.toUpperCase();
const value = (m: string, v: number) =>
  fa(v) + (m === "lcp" || m === "inp" ? " میلی‌ثانیه" : "");
const date = (at: string) =>
  new Date(at).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" });
const rank = { open: 0, waiting: 1, weak: 2, improved: 3, unconfirmed: 4 };
function describeAlert(a: Alert) {
  if (a.metric === "crux")
    return (
      "CrUX · " +
      (a.origin ? "مبدأ سایت" : "صفحه") +
      " · از قبول به رد · " +
      a.previous +
      " تا " +
      a.period +
      (a.recovered ? " · بازگشت به قبول در " + date(a.recovered) : "")
    );
  const m = a.metric;
  return [
    metric(m),
    "میانهٔ قبلی " + value(m, a.base),
    "نتیجهٔ هفته " + value(m, a.value),
    (a.value > a.base ? "افزایش " : "کاهش ") +
      value(m, Math.abs(a.value - a.base)),
    a.confirm === undefined ? "" : "بازآزمایی " + value(m, a.confirm),
    a.recovered ? "بهبود تا هفتهٔ " + date(a.recovered) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
type Source = {
  alerts: Alert[];
  rounds: Round[];
  lastLab: Record<string, string>;
  lastField: Record<string, string>;
  settings: { zone: string };
};
export function summaryIds(v: Source) {
  return [
    ...Object.values(v.lastLab),
    ...Object.values(v.lastField),
    ...v.alerts.map((a) => a.reading),
    ...(v.rounds[0]?.slots ?? []),
  ];
}
function psiReading(l: Lab) {
  return [
    "PageSpeed",
    l.device === "mobile" ? "موبایل" : "دسکتاپ",
    l.url,
    date(l.at),
    "امتیاز عملکرد " + fa(l.score) + " از ۱۰۰",
    ...(["lcp", "cls", "fcp", "tbt", "si"] as const).map(
      (m) => m.toUpperCase() + " " + (l[m] === null ? "—" : labValue(m, l[m])),
    ),
  ].join(" · ");
}
function measured(source: Source, index: Map<string, Shot>) {
  const totals: string[] = [];
  for (const device of ["mobile", "desktop"]) {
    const labs = Object.values(source.lastLab).flatMap((id) => {
      const lab = index.get(id)?.lab;
      return lab && lab.device === device ? [lab] : [];
    });
    if (!labs.length) continue;
    const samples = labs.filter((l) => l.engine === "psi");
    totals.push(...samples.map(psiReading));
    if (labs.length === 1 && samples.length) continue;
    const stats = metrics.flatMap((m) => {
      const points = labs.flatMap((l) => (l[m] === null ? [] : [l[m]]));
      if (!points.length) return [];
      points.sort((a, b) => a - b);
      const mid = (points.length - 1) / 2;
      return [
        metric(m) +
          " " +
          value(m, (points[Math.floor(mid)] + points[Math.ceil(mid)]) / 2),
      ];
    });
    totals.push(
      "میانهٔ نتایج شبیه‌سازی‌شدهٔ " +
        (device === "mobile" ? "موبایل" : "دسکتاپ") +
        " در " +
        fa(labs.length) +
        " صفحه · " +
        stats.join(" · "),
    );
  }
  const seen = new Set<string>();
  const fields = [...new Set(Object.values(source.lastField))].flatMap(
    (id) => index.get(id)?.field ?? [],
  );
  for (const f of sort(fields, (a, b) => b.at.localeCompare(a.at))) {
    const key = [f.scope, f.url, f.device].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const stats = (["lcp", "inp", "cls"] as const).map((m) => {
      const result = f[m];
      return (
        metric(m) +
        " " +
        (result === null
          ? "نمونهٔ ناکافی"
          : value(m, result) + " (" + grade(result, m) + ")")
      );
    });
    totals.push(
      [
        "CrUX",
        f.device === "mobile" ? "موبایل" : "دسکتاپ",
        f.scope === "page" ? "صفحه" : "کل سایت",
        f.url,
        date(f.start) + " تا " + date(f.end),
        fieldExplanation(f.lcp),
        ...stats,
      ].join(" · "),
    );
  }
  return totals;
}
export function summarize(v: Source, shots: Shot[], now: number) {
  const index = new Map(shots.map((s) => [s.id, s]));
  const rows: Row[] = [];
  const covered = new Set<string>();
  const cutoff = shiftWeek(weekAt(now, v.settings.zone), -7);
  for (const a of v.alerts) {
    const shot = index.get(a.reading);
    if (
      !shot ||
      ((a.state === "improved" || a.state === "unconfirmed") &&
        (a.recovered ?? a.week) < cutoff)
    )
      continue;
    if (a.state === "open" || a.state === "waiting")
      covered.add([a.origin ?? a.page, a.device, a.metric].join("|"));
    rows.push({
      page: a.page,
      device: a.device,
      url: a.origin ?? shot.page.url,
      shot: a.reading,
      at: a.baselineLab?.at ?? shot.field?.at ?? a.at,
      state: a.state,
      detail: describeAlert(a),
      confirmation: a.confirmation,
    });
  }
  for (const id of new Set(Object.values(v.lastLab))) {
    const shot = index.get(id),
      lab = shot?.lab;
    if (!shot || !lab) continue;
    const weak = metrics.flatMap((m) => {
      const n = lab[m];
      return n !== null &&
        (m === "score" ? scoreLabel(n) : grade(n, m)) === "ضعیف" &&
        !covered.has([shot.page.id, shot.device, m].join("|"))
        ? [metric(m) + " " + value(m, n)]
        : [];
    });
    if (weak.length)
      rows.push({
        page: shot.page.id,
        url: shot.page.url,
        device: shot.device,
        shot: id,
        at: lab.at,
        state: "weak",
        detail: "بارگذاری شبیه‌سازی‌شده · " + weak.join(" · "),
      });
  }
  const lastFields = new Set(Object.values(v.lastField));
  const origins = new Set<string>();
  for (const shot of shots) {
    const f = shot.field;
    if (!f || !lastFields.has(shot.id)) continue;
    const key = [
      f.scope === "origin" ? f.url : shot.page.id,
      f.device,
      "crux",
    ].join("|");
    if (covered.has(key) || origins.has(key)) continue;
    origins.add(key);
    const weak = (["lcp", "cls", "inp"] as const).flatMap((m) =>
      grade(f[m], m) === "ضعیف" ? [metric(m) + " " + value(m, f[m]!)] : [],
    );
    if (weak.length)
      rows.push({
        page: shot.page.id,
        url: f.url,
        device: f.device,
        shot: shot.id,
        at: f.at,
        state: "weak",
        detail:
          "CrUX · " +
          (f.scope === "origin" ? "مبدأ سایت" : "صفحه") +
          " · " +
          f.start +
          " / " +
          f.end +
          " · " +
          weak.join(" · "),
      });
  }
  const w = v.rounds[0];
  const count = (s: Status) => rows.filter((r) => r.state === s).length;
  const lab = new Set(
    Object.values(v.lastLab).filter((id) => index.get(id)?.lab),
  ).size;
  const field = new Set(
    Object.values(v.lastField)
      .filter((id) => index.get(id)?.field)
      .map((id) => {
        const f = index.get(id)!.field!;
        return f.scope + "|" + f.url + "|" + f.device;
      }),
  ).size;
  if (!lab && !field && !rows.length && !w) return null;
  const open = count("open"),
    waiting = count("waiting"),
    weak = count("weak"),
    improved = count("improved");
  const headline =
    fa(open) +
    " افت تأییدشده · " +
    fa(waiting) +
    " منتظر تأیید · " +
    fa(weak) +
    " نتیجهٔ ضعیف · " +
    fa(improved) +
    " بهبود";
  const phases = w?.slots.map((id) => index.get(id)?.phase) ?? [];
  const phase = (name: Shot["phase"]) =>
    fa(phases.filter((p) => p === name).length);
  const weekly = w
    ? "هفتهٔ " +
      date(w.week) +
      " · " +
      fa(w.pages.length) +
      " صفحه · " +
      phase("complete") +
      " کامل · " +
      phase("partial") +
      " ناقص · " +
      phase("failed") +
      " ناموفق · " +
      phase("cancelled") +
      " لغو شده · " +
      fa(phases.filter((p) => !p || p === "queued" || p === "running").length) +
      " در انتظار"
    : "";
  const dates = [
    ...Object.values(v.lastLab).map((id) => index.get(id)?.lab?.at),
    ...Array.from(lastFields, (id) => index.get(id)?.field?.at),
  ].filter((at): at is string => !!at && Number.isFinite(Date.parse(at)));
  dates.sort();
  const latest = dates.at(-1) ?? null;
  const quality =
    !lab && !field
      ? "دادهٔ معتبر برای ارزیابی سرعت موجود نیست."
      : "آخرین نتایج موفق · " +
        fa(lab) +
        " تست صفحه و دستگاه · " +
        fa(field) +
        " محدوده و دستگاه با دادهٔ واقعی" +
        (latest ? " · آخرین سنجش " + date(latest) : "");
  return {
    readings: measured(v, index),
    latest,
    open,
    waiting,
    weak,
    improved,
    headline,
    quality,
    weekly,
    asOf: date(new Date(now).toISOString()),
    rows: sort(
      rows,
      (a, b) => rank[a.state] - rank[b.state] || b.at.localeCompare(a.at),
    ),
  };
}
export type SlowSummary = NonNullable<ReturnType<typeof summarize>> & {
  plans?: { url: string; lab: Lab }[];
};
export const speedTitle = "گزارش هشدار کندی";
export const caveat =
  "نتیجهٔ ضعیف به‌تنهایی نشانهٔ افت نیست. هشدارهای باز و وضعیت‌های پایان‌یافتهٔ هشت هفتهٔ اخیر نمایش داده می‌شوند. از این داده‌ها نمی‌توان علت تغییر رتبه یا کلیک را تعیین کرد.";
export const rowLabel = (r: Row) =>
  [
    statusLabel[r.state],
    r.device === "mobile" ? "موبایل" : "دسکتاپ",
    date(r.at),
  ].join(" · ");
export function summaryRows(s: SlowSummary) {
  return [
    [speedTitle + " · تا " + s.asOf, s.headline],
    ["پوشش پایش", [s.quality, s.weekly, caveat].filter(Boolean).join(" · ")],
    ...s.readings.map((line) => ["نتایج سرعت", line]),
    ...s.rows.map((r) => [rowLabel(r), r.detail + " · " + r.url]),
  ];
}
