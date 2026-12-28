import { expect, it } from "vitest";
import {
  belongsTo,
  delta,
  measure,
  record,
  scope,
  matches,
  type Observation,
  type Target,
} from "./liveRank";
const t: Target = {
  country: "IR",
  city: "تهران",
  device: "mobile",
  locale: "fa-IR",
  depth: 100,
  query: "روف‌گاردن",
  target: "chekadbam.com",
  mode: "subdomains",
};
const url = "https://chekadbam.com/بام";
const now = new Date();
const o: Observation = {
  city: t.city,
  device: t.device,
  country: t.country,
  count: 100,
  confirmed: true,
  observedAt: now.toISOString(),
  evidence: { kind: "found", position: 4, url },
};
const live = { created: now.toISOString(), target: t, id: "a" };
it("keeps exact strings and prevents cross-site targets", () => {
  expect(scope({ ...t, query: "روف گاردن" })).not.toBe(scope(t));
  expect(belongsTo("aramax.ir", t)).toBe(false);
  expect(belongsTo("chekadbam.com", { ...t, mode: "exact", target: url })).toBe(
    true,
  );
  expect(matches(t, "https://www.chekadbam.com/")).toBe(true);
  expect(matches({ ...t, mode: "domain" }, "https://www.chekadbam.com/")).toBe(
    false,
  );
});
it.each([
  "https://fake-chekadbam.com",
  "https://chekadbam.com.example.org",
  "ftp://chekadbam.com",
  "https://fake@chekadbam.com",
  "javascript:alert(1)",
])("rejects %s", (v) => expect(matches(t, v)).toBe(false));
it("preserves encoded separators, case, Persian, IDN, parameters", () => {
  const target = { ...t, mode: "exact" as const, target: url + "/A%2fB?a=1" };
  expect(matches(target, encodeURI(url).toLowerCase() + "/A%2FB?a=1#x")).toBe(
    true,
  );
  for (const suffix of ["/A/B?a=1", "/a%2fB?a=1", "/A%2fB?a=2"])
    expect(matches(target, url + suffix)).toBe(false);
  expect(
    matches({ ...t, target: "مثال.ir" }, new URL("https://مثال.ir").href),
  ).toBe(true);
});
it("distinguishes partial from verified absence", () => {
  const m = { ...o, evidence: { kind: "missing" as const } };
  expect(measure(t, m)).toMatchObject({
    rank: null,
    state: "NOT_IN_OBSERVED_RANGE",
  });
  expect(measure(t, { ...m, count: 30 })).toMatchObject({
    rank: null,
    state: "PARTIAL",
  });
  expect(() => measure(t, { ...m, count: 0 })).toThrow();
});
it("counts only ordered organic matches", () => {
  const items = [
    { position: 2, url, type: "organic" as const },
    { position: 1, url, type: "ad" as const },
    { position: 1, url: "https://other.ir", type: "organic" as const },
    { position: 3, url: url + "/x", type: "organic" as const },
  ];
  const result = measure(t, {
    ...o,
    count: 3,
    evidence: { kind: "list", items },
  });
  expect(result.rank).toBe(2);
  expect(result.hits).toHaveLength(2);
  expect(JSON.stringify(result)).not.toContain("other.ir");
  expect(() =>
    measure(t, {
      ...o,
      count: 2,
      evidence: { kind: "list", items: [items[0], items[0]] },
    }),
  ).toThrow();
});
it("rejects inconsistent attestation and old or future time", () => {
  expect(() => measure(t, { ...o, count: 3 })).toThrow();
  expect(() =>
    measure(t, {
      ...o,
      evidence: { kind: "found", url: "https://other.ir", position: 1 },
    }),
  ).toThrow();
  for (const ms of [-120000, 120000])
    expect(() =>
      record(
        live,
        { ...o, observedAt: new Date(now.getTime() + ms).toISOString() },
        now,
      ),
    ).toThrow();
});
it("compares only complete observations under identical conditions", () => {
  const a = record(live, o),
    b = record(live, { ...o, evidence: { kind: "found", position: 8, url } });
  expect(delta(a, b)).toBe(4);
  expect(delta(b, a)).toBe(-4);
  for (const change of [
    { device: "desktop" as const },
    { city: "کرج" },
    { count: 30 },
    { country: "TR" },
  ])
    expect(delta(a, record(live, { ...o, ...change }))).toBeNull();
  expect(delta(a, { ...b, target: { ...t, query: "دیوار" } })).toBeNull();
  expect(() => record(a, o)).toThrow();
});
