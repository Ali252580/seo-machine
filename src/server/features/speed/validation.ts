import { z } from "zod";
import { devices, schedule, type Shot } from "@/shared/speed/model";
import type { Control, Bucket } from "./storage";
const str = z.string(),
  opt = str.optional(),
  n = z.number(),
  metric = n.nullable(),
  flag = z.boolean(),
  strings = z.array(str);
const device = z.enum(devices);
const rule = z.enum(["lazy", "image", "blocking", "js", "shift", "cache"]);
const page = z.object({
  id: str,
  url: str,
  source: z.enum(["key", "audit", "gsc", "home", "history"]),
  clicks: n.optional(),
  impressions: n.optional(),
  template: opt,
  audit: opt,
});
const lab = z.object({
  url: str,
  device,
  engine: z.enum(["psi", "audit"]),
  at: str,
  version: str.nullable(),
  score: n.min(0).max(100),
  lcp: metric,
  cls: metric,
  fcp: metric,
  tbt: metric,
  si: metric,
  audit: opt,
  passed: z.array(rule),
  findings: z.array(
    z.object({
      id: str,
      rule,
      resource: str,
      proof: str,
      bytes: metric,
      ms: metric,
      priority: n,
      auditKey: str,
    }),
  ),
});
const field = z.object({
  scope: z.enum(["page", "origin"]),
  url: str,
  device,
  at: str,
  start: str,
  end: str,
  lcp: metric,
  cls: metric,
  inp: metric,
});
const probe = z.object({ at: str, ms: n, download: n, bytes: n, redirects: n });
const job = z.object({
  quick: flag.optional(),
  id: str,
  page,
  device,
  kind: z.enum(["manual", "weekly", "confirm"]),
  week: opt,
  at: str,
  phase: z.enum([
    "queued",
    "running",
    "complete",
    "partial",
    "failed",
    "cancelled",
  ]),
});
const issue = z.object({
  code: z.enum([
    "credit",
    "quota",
    "unconfigured",
    "forbidden",
    "invalid",
    "missing",
    "timeout",
    "temporary",
    "blocked",
    "cancelled",
    "expired",
    "disabled",
    "cooldown",
  ]),
  retry: opt,
});
export const sampleSchema: z.ZodType<Shot> = job.extend({
  charged: n.optional(),
  probe: probe.optional(),
  lab: lab.optional(),
  field: field.optional(),
  labError: issue.optional(),
  fieldError: issue.optional(),
  cached: flag.optional(),
  fieldCached: flag.optional(),
});
const map = z.record(str, str);
export const controlSchema: z.ZodType<Control> = z.object({
  scope: str,
  probes: z
    .array(probe.extend({ page: str }))
    .max(30)
    .optional(),
  probeAfter: n.optional(),
  settings: schedule,
  owner: str,
  next: str.nullable(),
  version: n,
  rounds: z.array(
    z.object({
      week: str,
      at: str,
      zone: str,
      pages: z.array(
        page.extend({ why: z.enum(["pin", "key", "audit", "gsc", "home"]) }),
      ),
      mode: z.enum(["mobile", "desktop", "both"]),
      slots: strings,
      confirm: strings,
      note: str,
    }),
  ),
  jobs: z.array(
    job.extend({
      actor: str,
      explicit: flag,
      due: n,
      lease: opt,
      expires: n.optional(),
      tries: n,
      request: opt,
      revision: n,
    }),
  ),
  alerts: z.array(
    z.object({
      id: str,
      page: str,
      device,
      metric: z.enum(["score", "lcp", "cls", "crux"]),
      state: z.enum(["waiting", "unconfirmed", "open", "improved"]),
      base: n,
      value: n,
      at: str,
      week: str,
      reading: str,
      seen: flag,
      baselineLab: lab.optional(),
      confirm: n.optional(),
      confirmation: opt,
      hasInp: flag.optional(),
      recovery: opt,
      recovered: opt,
      origin: opt,
      period: opt,
      previous: opt,
      previousAt: opt,
    }),
  ),
  preview: z.array(page),
  previewAt: opt,
  note: str,
  confirmed: strings,
  latest: map,
  recent: z.record(str, strings),
  lastLab: map,
  lastField: map,
  requests: map,
  fieldCache: z.record(
    str,
    z.object({ at: str, field: field.optional(), missing: flag.optional() }),
  ),
});
export const quotaSchema: z.ZodType<Bucket> = z.object({
  day: str,
  minute: n,
  psiTimes: z.array(n).optional(),
  psi: n,
  crux: n,
  gsc: n,
  projects: z.record(str, n),
  until: z.record(str, n),
});
