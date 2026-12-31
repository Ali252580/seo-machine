import { getOptionalEnvValue as env } from "@/server/lib/runtime-env";
import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { parseLab, parseField, obj } from "./evidence";
import {
  type Job,
  type Control,
  type Scope,
  type Caps,
  quota,
  load,
  update,
} from "./storage";
import {
  type Outcome,
  type Issue,
  type Device,
  type Field,
} from "@/shared/speed/model";
import { digest } from "../sam/auditValidity";
import { storedLimits } from "./limits";
import { day } from "@/shared/speed/monitor";
export async function config() {
  const number = async (name: string, d: number) => {
    const v = Number(await env("SPEED_" + name));
    return Number.isSafeInteger(v) && v >= 0 ? v : d;
  };
  const [
    psi,
    crux,
    enabled,
    project,
    total,
    minute,
    gsc,
    ttl,
    interval,
    limits,
  ] = await Promise.all([
    env("PSI_API_KEY"),
    env("CRUX_API_KEY"),
    env("SPEED_ENABLED"),
    number("PROJECT_DAILY", 20),
    number("PSI_DAILY", 200),
    number("CRUX_MINUTE", 120),
    number("GSC_MINUTE", 30),
    number("CACHE_HOURS", 24),
    number("TICK_MINUTES", 1440),
    storedLimits(),
  ]);
  return {
    psi,
    crux,
    enabled: enabled !== "false" && enabled !== "0",
    fromAdmin: !!limits,
    caps: {
      psiMinute: limits?.psiMinute ?? 25,
      project: limits?.project ?? Math.min(project, total, 25000),
      psi: limits?.psi ?? Math.min(total, 25000),
      crux: Math.min(minute, 150),
      gsc,
    },
    ttl: ttl * 3600000,
    interval,
  };
}
export type Config = Awaited<ReturnType<typeof config>>;
type RequestContext = { id: string; caps: Caps; alive: () => Promise<boolean> };
type Result<T> = { data: T; error?: never } | { error: Issue; data?: never };
function retryAt(h: string | null, now: number) {
  if (!h) return now + 60000;
  const n = /^\d+$/.test(h) ? now + Number(h) * 1000 : Date.parse(h);
  return Number.isFinite(n) && n > now && n < 8.64e15 ? n : now + 60000;
}
async function ask<T>(
  ctx: RequestContext,
  provider: "crux" | "psi",
  url: URL,
  request: { body?: object; apiKey: string } | null,
  parse: (json: unknown) => T | null,
): Promise<Result<T>> {
  const body = request?.body;
  if (!(await ctx.alive())) return { error: { code: "blocked" } };
  const limit = await quota(ctx.id, provider, ctx.caps);
  if (limit)
    return { error: { code: "quota", retry: new Date(limit).toISOString() } };
  const signal = AbortSignal.timeout(provider === "psi" ? 65000 : 9500);
  try {
    const r = await fetch(url, {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(request?.apiKey ? { "X-Goog-Api-Key": request.apiKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429) {
      const retry = retryAt(r.headers.get("Retry-After"), Date.now());
      await quota(ctx.id, provider, ctx.caps, retry);
      return { error: { code: "quota", retry: new Date(retry).toISOString() } };
    }
    if (r.status === 403 || r.status === 401)
      return { error: { code: "forbidden" } };
    if (r.status >= 500) return { error: { code: "temporary" } };
    const json: unknown = await r.json();
    if (
      provider === "crux" &&
      r.status === 404 &&
      obj(obj(json).error).status === "NOT_FOUND"
    )
      return { error: { code: "missing" } };
    if (!r.ok) return { error: { code: "invalid" } };
    const value = parse(json);
    return value ? { data: value } : { error: { code: "invalid" } };
  } catch (e) {
    return {
      error: {
        code:
          signal.aborted ||
          (e instanceof Error &&
            ["TimeoutError", "AbortError"].includes(e.name))
            ? "timeout"
            : e instanceof SyntaxError
              ? "invalid"
              : "temporary",
      },
    };
  }
}
export function labRequest(ctx: RequestContext, c: Config, s: Scope, j: Job) {
  const endpoint = new URL(
    "https://www.googleapis.com/pagespeedonline/v5/runPagespeed",
  );
  endpoint.search = new URLSearchParams({
    url: j.page.url,
    strategy: j.device,
    category: "performance",
  }).toString();
  return ask(
    ctx,
    "psi",
    endpoint,
    c.psi ? { apiKey: c.psi.trim() } : null,
    (data) => parseLab(data, s.domain, j.device),
  );
}
const fieldKey = (url: string, d: Device) => digest([url, d]);
export async function fieldRequest(
  ctx: RequestContext,
  c: Config,
  s: Scope,
  j: Job,
): Promise<Outcome> {
  if (!c.crux) return { fieldError: { code: "unconfigured" } };
  const endpoint = new URL(
    "https://chromeuxreport.googleapis.com/v1/records:queryRecord",
  );
  for (const scope of ["page", "origin"] as const) {
    const url = scope === "page" ? j.page.url : new URL(j.page.url).origin,
      key = fieldKey(url, j.device);
    const state = await load(s);
    const cached = state.fieldCache[key];
    if (cached && Date.now() - Date.parse(cached.at) < day) {
      if (cached.field) return { field: cached.field, fieldCached: true };
      if (cached.missing) continue;
    }
    const at = new Date().toISOString();
    const data = await ask<Field>(
      ctx,
      "crux",
      endpoint,
      {
        apiKey: c.crux.trim(),
        body: {
          [scope === "page" ? "url" : "origin"]: url,
          formFactor: j.device === "mobile" ? "PHONE" : "DESKTOP",
          metrics: [
            "largest_contentful_paint",
            "interaction_to_next_paint",
            "cumulative_layout_shift",
          ],
        },
      },
      (json) => parseField(json, url, j.device, scope, at),
    );
    if (data.error && data.error.code !== "missing")
      return { fieldError: data.error };
    await update(s, (v) => {
      v.fieldCache[key] = { at, field: data.data, missing: !data.data };
      pruneCache(v, Date.now());
    });
    if (data.data) return { field: data.data };
  }
  return { fieldError: { code: "missing" } };
}
function pruneCache(v: Control, now: number) {
  for (const [key, row] of Object.entries(v.fieldCache))
    if (now - Date.parse(row.at) > day) delete v.fieldCache[key];
}
export async function destination(url: string) {
  try {
    if (process.env.VERCEL === "1" || process.env.AUDIT_RUNNER === "node") {
      const [{ lookup }, { isPublicCrawlAddress }] = await Promise.all([
        import("node:dns/promises"),
        import("@/server/lib/audit/node-fetch"),
      ]);
      const list = await lookup(new URL(url).hostname, { all: true });
      return (
        list.length > 0 &&
        list.every((item) => isPublicCrawlAddress(item.address))
      );
    }
    return (await normalizeAndValidateStartUrl(url)) === url;
  } catch {
    return false;
  }
}
export function retryable(e?: Issue) {
  return e?.code === "temporary" || e?.code === "timeout";
}
