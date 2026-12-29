import { sort } from "remeda";
import { z } from "zod";
import { normalizeEscapes } from "./urlEscapes";

const hasControls = (v: string) =>
  Array.from(v).some((c) => c.charCodeAt(0) < 32);
const city = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine((v) => !hasControls(v));
const device = z.enum(["mobile", "desktop"]);
const country = z.string().regex(/^[A-Z]{2}$/);
const place = z.object({ city, country, device });
export const targetSchema = place.extend({
  query: z
    .string()
    .min(1)
    .max(200)
    .refine((q) => !!q.trim() && !hasControls(q)),
  locale: z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/),
  depth: z.union([z.literal(10), z.literal(30), z.literal(50), z.literal(100)]),
  mode: z.enum(["domain", "subdomains", "exact"]),
  target: z.string().min(1).max(2048),
});
export type Target = z.infer<typeof targetSchema>;
export function webUrl(raw: string) {
  if (
    !/^https?:\/\//i.test(raw) ||
    /[\s\\]/.test(raw) ||
    hasControls(raw) ||
    !URL.canParse(raw)
  )
    return;
  const u = new URL(raw);
  if (
    u.username ||
    u.password ||
    !u.hostname.includes(".") ||
    u.hostname.endsWith(".")
  )
    return;
  u.hash = "";
  return u;
}
function domainName(s: string) {
  if (/[/?#:]/.test(s)) return "";
  const u = webUrl("https://" + s);
  return u &&
    u.host === u.hostname &&
    u.pathname === "/" &&
    !u.search &&
    !s.includes("#")
    ? u.hostname
    : "";
}
export function belongsTo(domain: string, t: Target) {
  const root = domainName(domain).replace(/^www\./, "");
  const h =
    t.mode === "exact" ? webUrl(t.target)?.hostname : domainName(t.target);
  return Boolean(root && h && (h === root || h.endsWith("." + root)));
}
export function matches(t: Target, url: string) {
  const u = webUrl(url);
  if (!u) return false;
  if (t.mode === "exact")
    return (
      normalizeEscapes(u.href) ===
      normalizeEscapes(webUrl(t.target)?.href ?? "")
    );
  const h = domainName(t.target);
  return Boolean(
    h &&
    (u.hostname === h ||
      (t.mode === "subdomains" && u.hostname.endsWith("." + h))),
  );
}
const position = z.number().int().min(1).max(100);
const link = z
  .string()
  .max(2048)
  .refine((v) => !!webUrl(v));
const item = z.object({
  position,
  url: link,
  type: z.enum(["organic", "ad", "local_pack", "other"]),
});
export const observationSchema = place.extend({
  observedAt: z.string().datetime(),
  confirmed: z.literal(true),
  count: position,
  evidence: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("list"), items: z.array(item).min(1).max(150) }),
    z.object({ kind: z.literal("found"), position, url: link }),
    z.object({ kind: z.literal("missing") }),
  ]),
});
export type Observation = z.infer<typeof observationSchema>;
export function measure(t: Target, input: Observation) {
  const o = observationSchema.parse(input);
  if (o.count > t.depth) throw Error("تعداد نتایج از عمق انتخابی بیشتر است.");
  const e = o.evidence;
  const items =
    e.kind === "list"
      ? sort(
          e.items.filter((r) => r.type === "organic"),
          (a, b) => a.position - b.position,
        )
      : [];
  if (
    e.kind === "list" &&
    (items.length !== o.count || items.some((r, i) => r.position !== i + 1))
  )
    throw Error(
      "رتبه‌های ارگانیک باید از یک تا تعداد مشاهده‌شده، بدون تکرار باشند.",
    );
  if (e.kind === "found" && (e.position > o.count || !matches(t, e.url)))
    throw Error("رتبه یا نشانی با هدف و تعداد مشاهده‌شده سازگار نیست.");
  const hits =
    e.kind === "found"
      ? [{ position: e.position, url: e.url }]
      : items
          .filter((r) => matches(t, r.url))
          .map((r) => ({ position: r.position, url: r.url }));
  const complete = o.count === t.depth;
  const state = hits.length
    ? "FOUND"
    : complete
      ? "NOT_IN_OBSERVED_RANGE"
      : "PARTIAL";
  return {
    state,
    rank: hits.at(0)?.position ?? null,
    url: hits.at(0)?.url ?? null,
    hits,
    complete,
    count: o.count,
    observedAt: o.observedAt,
    city: o.city,
    device: o.device,
    country: o.country,
    evidence: e.kind,
    source: "USER_CONFIRMED" as const,
    version: 1,
    locationVerification: "SELF_REPORTED" as const,
  };
}
export type Snapshot = Omit<
  ReturnType<typeof measure>,
  "source" | "locationVerification"
> & {
  source: "IRAN_VPS" | "USER_CONFIRMED";
  locationVerification: "BROWSER_TARGET" | "SELF_REPORTED";
};
export type Run = {
  id: string;
  target: Target;
  created: string;
  finished?: string;
  started?: string;
  lease?: string;
  retryAt?: number;
  retried?: boolean;
  error?:
    | "GOOGLE_RATE_LIMIT"
    | "GOOGLE_CHALLENGE"
    | "TIMEOUT"
    | "UNREADABLE"
    | "BROWSER_ERROR";
  snapshot?: Snapshot;
};
export function scope(t: Target) {
  return JSON.stringify([
    t.query,
    t.mode,
    t.target,
    t.locale,
    t.country,
    t.city,
    t.device,
    t.depth,
  ]);
}
export function comparable(a: Run, b: Run) {
  const x = a.snapshot,
    y = b.snapshot;
  return !!(
    x &&
    y &&
    scope(a.target) === scope(b.target) &&
    x.country === y.country &&
    x.city === y.city &&
    x.device === y.device &&
    x.source === y.source &&
    x.version === y.version
  );
}
export function delta(a: Run, b?: Run) {
  const x = a.snapshot,
    y = b?.snapshot;
  return b && comparable(a, b) && x?.complete && y?.complete && x.rank && y.rank
    ? y.rank - x.rank
    : null;
}
export function record(run: Run, input: Observation, now = new Date()) {
  const time = Date.parse(input.observedAt);
  if (
    run.snapshot ||
    time < Date.parse(run.created) - 60000 ||
    time > now.getTime() + 60000
  )
    throw Error("زمان مشاهده معتبر نیست یا بررسی قبلاً ثبت شده است.");
  return {
    ...run,
    snapshot: measure(run.target, input),
    finished: now.toISOString(),
  };
}
