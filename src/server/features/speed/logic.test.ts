import { expect, it, vi } from "vitest";
import {
  grade,
  verdict,
  scoreLabel,
  defaults,
  type Shot,
  type Lab,
  type Alert,
  type Field,
} from "@/shared/speed/model";
import {
  shiftWeek,
  weekAt,
  nextSlot,
  fieldDrop,
  dropped,
  observe,
  baseline,
  selectPages,
  sharedIssues,
  comparable,
} from "@/shared/speed/monitor";
import { parseLab, parseField, publicPage } from "./evidence";
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
const root = "https://example.org/";
const lhr = (score: unknown) => ({
  categories: { performance: { score } },
  configSettings: { formFactor: "mobile" },
  fetchTime: "2026-12-01T15:23:00Z",
  finalUrl: root,
  lighthouseVersion: "13.1.0",
  audits: {
    "largest-contentful-paint": { numericValue: 2555, displayValue: "1 s" },
    "total-blocking-time": { numericValue: 990 },
    "cumulative-layout-shift": { numericValue: 0 },
  },
});
const parse = (v: object) =>
  parseLab({ lighthouseResult: v }, "example.org", "mobile");
const base = parse(lhr(0.72))!;
it("uses score 0, never infers INP and ignores localized display strings", () => {
  expect(parse(lhr(0))).toMatchObject({
    score: 0,
    lcp: 2555,
    cls: 0,
    tbt: 990,
  });
  expect(base).not.toHaveProperty("inp");
  for (const n of [null, undefined, -1, "0.2", 1.01, Infinity])
    expect(parse(lhr(n))).toBeNull();
  for (const overrides of [
    { runtimeError: {} },
    { finalUrl: "https://elsewhere.org/" },
    { configSettings: { formFactor: "desktop" } },
    { fetchTime: "invalid" },
  ])
    expect(parse({ ...lhr(1), ...overrides })).toBeNull();
  expect([0, 49, 50, 89, 90, 100].map(scoreLabel)).toEqual([
    "ضعیف",
    "ضعیف",
    "نیازمند بهبود",
    "نیازمند بهبود",
    "خوب",
    "خوب",
  ]);
});
it.each([
  ["lcp", 2500, 4000],
  ["cls", 0.1, 0.25],
  ["inp", 200, 500],
] as const)("grades unrounded %s", (m, a, b) => {
  expect(
    [null, 0, a, a + 0.0001, b, b + 0.0001].map((v) => grade(v, m)),
  ).toEqual(["نامشخص", "خوب", "خوب", "نیازمند بهبود", "نیازمند بهبود", "ضعیف"]);
});
it("accepts only the same form and scope, handles string CLS and missing INP", () => {
  const record = {
    key: { url: root, formFactor: "PHONE" },
    collectionPeriod: {
      firstDate: { year: 2026, month: 1, day: 1 },
      lastDate: { year: 2026, month: 1, day: 28 },
    },
    metrics: {
      cumulative_layout_shift: { percentiles: { p75: "0.10001" } },
      largest_contentful_paint: { percentiles: { p75: 2200 } },
    },
  };
  const r = parseField({ record }, root, "mobile", "page", base.at)!;
  expect(r).toMatchObject({ cls: 0.10001, inp: null, lcp: 2200 });
  expect(verdict(r)).toBe("رد");
  expect(verdict({ ...r, cls: 0 })).toBe("قبول");
  expect(verdict({ ...r, cls: null })).toBe("نامشخص");
  expect(verdict({ ...r, lcp: null })).toBe("نامشخص");
  expect(parseField({ record }, root, "desktop", "page", base.at)).toBeNull();
  const last: Field = { ...r, cls: 0.05 },
    now = { ...r, start: "2026-02-01", end: "2026-02-28" };
  expect(fieldDrop(last, now)).toBe(true);
  for (const x of [
    { start: "2026-01-28", end: "2026-02-24" },
    { inp: 225 },
    { scope: "origin" as const },
    { device: "desktop" as const },
    { end: "2026-02-27" },
  ])
    expect(fieldDrop(last, { ...now, ...x })).toBe(false);
});
it("rejects credentials, sensitive targets, private routes and off-project hosts", () => {
  for (const url of [
    "http://127.0.0.1",
    "http://localhost/",
    "https://other.org/",
    "https://foo:pass@example.org/",
    "https://example.org/?token=xx",
    root + "reset/123",
    root + "wp-admin/",
    root + "%74oken/secret",
    "file:///etc/hosts",
    "https://example.org:8000/",
  ])
    expect(publicPage(url, "example.org")).toBeNull();
  expect(publicPage(root + "news", "example.org")).toBe(root + "news");
});
const fail = (items: unknown[]) => ({ score: 0, details: { items } });
function withRules() {
  const file = {
    url: root + "img.jpg?token=never-keep-this",
    wastedBytes: 2230,
  };
  return parse({
    ...lhr(0.49),
    audits: {
      "lcp-discovery-insight": fail([
        {
          node: {
            snippet: '<img src="/hero.jpg" loading="lazy" alt="not retained"/>',
          },
        },
      ]),
      "image-delivery-insight": fail([
        file,
        { url: root + "ok.png", wastedBytes: 0 },
      ]),
      "uses-optimized-images": fail([file]),
      "render-blocking-resources": fail([
        { url: root + "render.css", wastedMs: 230 },
      ]),
      "unused-javascript": fail([{ url: root + "main.js", wastedBytes: 155 }]),
      "layout-shifts": fail([{ node: { selector: "section#hero > img" } }]),
      "use-cache-insight": fail([
        { url: root + "static.png", cacheLifetimeMs: 1350 },
      ]),
      "largest-contentful-paint": { numericValue: 4001 },
    },
  })!;
}
it("requires direct, sanitized, failed evidence for all six rules and deduplicates aliases", () => {
  const l = withRules();
  expect(l.findings).toHaveLength(6);
  expect(l.findings[0].priority).toBe(2);
  expect(JSON.stringify(l)).not.toMatch(/never-keep|not retained|<img|ok.png/);
  expect(
    parse({
      ...lhr(0.12),
      audits: {
        "unused-javascript": { score: 1 },
        "lcp-discovery-insight": fail([{ url: root + "ok.jpg" }]),
      },
    }),
  ).toMatchObject({ findings: [], passed: ["js"] });
});
const week = "2026-12-05";
const sample = (
  score: number,
  offset = 0,
  overrides: Partial<Lab> = {},
): Shot => ({
  at: base.at,
  id: "test" + offset,
  kind: "weekly",
  phase: "complete",
  page: { url: root, id: "p", source: "key" },
  device: "mobile",
  week: shiftWeek(week, offset),
  lab: { ...base, score, ...overrides },
});
const previous = [sample(70, -1), sample(74, -2)];
it("keeps a fixed median across repeat drops and requires consecutive healthy weeks", () => {
  const alerts: Alert[] = [];
  expect(baseline("score", base, week, previous)).toBe(72);
  expect(observe(alerts, sample(62), previous, week)).toBe(true);
  expect(alerts[0].state).toBe("waiting");
  const confirmation = (score: number) => ({
    ...sample(score, 0, { at: "2026-12-01T15:28:00Z" }),
    kind: "confirm" as const,
  });
  const copy = structuredClone(alerts);
  observe(copy, confirmation(63), previous, week);
  expect(copy[0].state).toBe("unconfirmed");
  observe(alerts, confirmation(61), previous, week);
  expect(alerts[0]).toMatchObject({ base: 72, state: "open", confirm: 61 });
  observe(alerts, sample(56, 1), [], shiftWeek(week, 1));
  expect(alerts).toHaveLength(1);
  for (const n of [2, 4, 5])
    observe(alerts, sample(70, n), [], shiftWeek(week, n));
  expect(alerts[0]).toMatchObject({
    state: "improved",
    recovered: shiftWeek(week, 5),
  });
});
it("does not count duplicate, missing, manual or incompatible samples", () => {
  for (const overrides of [
    { device: "desktop" as const },
    { version: "12.1" },
    { version: null },
    { engine: "audit" as const },
    { url: "https://example.org/page" },
  ])
    expect(comparable(base, { ...base, ...overrides })).toBe(false);
  expect(
    baseline("score", base, week, [
      ...previous.slice(1),
      sample(60, -2),
      sample(70, -5),
      { ...sample(59, -1), kind: "manual" },
    ]),
  ).toBeNull();
  expect(dropped("lcp", 0, 600)).toBe(false);
  expect(dropped("lcp", 2500, 3000)).toBe(true);
  expect(dropped("lcp", 2501, 3001)).toBe(false);
  expect(dropped("lcp", 1200, 1500)).toBe(false);
  expect(dropped("cls", 0.2, 0.3)).toBe(true);
});
it("chooses pins, GSC and unique fallback pages, and groups only a matching device, rule and asset", () => {
  const a = sample(66),
    b = sample(62);
  a.lab = b.lab = withRules();
  b.page = { ...b.page, id: "other", url: root + "other" };
  expect(sharedIssues([a, b, a])).toHaveLength(6);
  expect(sharedIssues([a, { ...b, device: "desktop" }])).toEqual([]);
  const pages = [
    a.page,
    { ...b.page, clicks: 8, impressions: 5 },
    { ...b.page, id: "third", url: root + "third", clicks: 8, impressions: 10 },
  ];
  expect(
    selectPages(pages, { ...defaults, pins: ["p"] }).map((p) => p.id),
  ).toEqual(["p", "third", "other"]);
  expect(selectPages([a.page, a.page], defaults)).toHaveLength(1);
});
it("converts Tehran Saturday and DST with a local week key", () => {
  const s = { ...defaults, enabled: true };
  expect(nextSlot(s, Date.parse("2026-12-04T12:00Z"))).toBe(
    "2026-12-05T05:30:00.000Z",
  );
  expect(weekAt(Date.parse("2026-12-04T22:00Z"), s.zone)).toBe(week);
  expect(
    nextSlot(
      { ...s, zone: "America/New_York", day: 0 },
      Date.parse("2026-03-07T10:00Z"),
    ),
  ).toBe("2026-03-08T13:00:00.000Z");
});

it("treats origin CrUX separately and only recovers with comparable, non-overlapping field data", () => {
  const alerts: Alert[] = [];
  const f: Field = {
    scope: "origin",
    device: "mobile",
    url: "https://example.org",
    at: base.at,
    start: "2026-01-01",
    end: "2026-01-28",
    lcp: 1200,
    cls: 0.05,
    inp: null,
  };
  const old = { ...sample(80, -1), field: f };
  const current = {
    ...sample(81),
    field: { ...f, lcp: 5300, start: "2026-01-29", end: "2026-02-25" },
  };
  observe(alerts, current, [old], week);
  expect(alerts[0]?.state).toBe("open");
  const later = { ...f, start: "2026-02-26", end: "2026-03-25" };
  for (const field of [
    { ...later, inp: 23 },
    { ...later, scope: "page" as const },
    { ...later, start: "2026-02-25", end: "2026-03-24" },
  ]) {
    observe(
      alerts,
      { ...sample(81, 1), field },
      [old, current],
      shiftWeek(week, 1),
    );
    expect(alerts[0].state).toBe("open");
  }
  observe(
    alerts,
    { ...sample(81, 4), field: later },
    [old, current],
    shiftWeek(week, 4),
  );
  expect(alerts[0].state).toBe("improved");
});
