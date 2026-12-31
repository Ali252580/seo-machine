import {
  type SlowSummary,
  summaryIds,
  summarize,
} from "@/shared/speed/summary";
import type { Shot } from "@/shared/speed/model";
import { digest } from "../sam/auditValidity";
import { scopeFor, load, shots, type Scope, type Control } from "./storage";
import { catalog } from "./inventory";
const fa = (n: number) => n.toLocaleString("fa-IR");
export async function projectSummary(projectId: string, includePlans = false) {
  const s = await scopeFor(projectId);
  const v = await load(s);
  const ids = summaryIds(v);

  const [data, inv] = await Promise.all([shots(s, ids), catalog(s, v)]);
  return combinedSummary(s, v, data, inv, includePlans);
}
export function combinedSummary(
  s: Scope,
  v: Control,
  data: Shot[],
  inv: Awaited<ReturnType<typeof catalog>>,
  includePlans = false,
): SlowSummary | null {
  const visible = data.filter((x) => !inv.denied.has(x.page.id));
  const byId = new Map(visible.map((x) => [x.id, x]));
  const pages = new Map(inv.pages.map((p) => [p.id, p]));
  const lastLab = { ...v.lastLab };
  for (const [key, { lab }] of inv.stored) {
    const page = pages.get(key.split(":")[0]);
    const prev = byId.get(lastLab[key])?.lab;
    if (!page || (prev && prev.at >= lab.at)) continue;
    const id = digest([s.stamp, page.id, lab.device, lab.audit]);
    visible.push({
      page,
      lab,
      device: lab.device,
      at: lab.at,
      id,
      kind: "manual",
      phase: "partial",
      cached: true,
    });
    lastLab[key] = id;
  }
  const summary: SlowSummary | null = summarize(
    { ...v, lastLab },
    visible,
    Date.now(),
  );
  if (includePlans && summary) {
    const index = new Map(visible.map((x) => [x.id, x]));
    summary.plans = [...new Set(Object.values(lastLab))].flatMap((id) => {
      const shot = index.get(id);
      return shot?.lab ? [{ url: shot.page.url, lab: shot.lab }] : [];
    });
  }
  const latest = v.probes?.find(
    (p) => pages.has(p.page) && !inv.denied.has(p.page),
  );
  if (!latest) return summary;
  const measuredUrl = pages.get(latest.page)!.url;
  const { pathname: path, origin } = new URL(measuredUrl);
  const coverage = (["mobile", "desktop"] as const).flatMap((device) => {
    const page = v.fieldCache[digest([measuredUrl, device])];
    const site = v.fieldCache[digest([origin, device])];
    if (
      !page?.missing ||
      !site?.missing ||
      Math.min(Date.parse(page.at), Date.parse(site.at)) <
        Date.parse(latest.at) - 86400000
    )
      return [];
    return [
      "پوشش CrUX · " +
        (device === "mobile" ? "موبایل" : "دسکتاپ") +
        " · " +
        new Date(page.at).toLocaleDateString("fa-IR", {
          timeZone: "Asia/Tehran",
        }) +
        " · گوگل برای این صفحه و کل سایت نمونهٔ کافی از کاربران منتشر نکرده است.",
    ];
  });
  const title = path === "/" ? "صفحهٔ اصلی" : path;
  const label =
    "سنجش مستقیم " +
    title +
    " · زمان پاسخ " +
    fa(latest.ms) +
    " میلی‌ثانیه · دریافت HTML " +
    fa(latest.download) +
    " میلی‌ثانیه · " +
    new Date(latest.at).toLocaleDateString("fa-IR", {
      timeZone: "Asia/Tehran",
    });
  if (summary)
    return {
      ...summary,
      latest:
        !summary.latest || latest.at > summary.latest
          ? latest.at
          : summary.latest,
      readings: [...summary.readings, label, ...coverage],
    };
  return {
    headline: "سنجش مستقیم پاسخ سرور",
    quality: label,
    latest: latest.at,
    asOf: new Date().toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" }),
    weekly: "",
    rows: [],
    readings: [
      ...coverage,
      "سنجش از سرور SEO Machine انجام شد. این عدد زمان بارگذاری کامل در مرورگر کاربران نیست.",
    ],
    open: 0,
    waiting: 0,
    weak: 0,
    improved: 0,
  };
}
