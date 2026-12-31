import { summaryIds, summarize } from "@/shared/speed/summary";
import type { Shot } from "@/shared/speed/model";
import { digest } from "../sam/auditValidity";
import { scopeFor, load, shots, type Scope, type Control } from "./storage";
import { catalog } from "./inventory";
export async function projectSummary(projectId: string) {
  const s = await scopeFor(projectId);
  const v = await load(s);
  const ids = summaryIds(v);

  const [data, inv] = await Promise.all([shots(s, ids), catalog(s, v)]);
  return combinedSummary(s, v, data, inv);
}
export function combinedSummary(
  s: Scope,
  v: Control,
  data: Shot[],
  inv: Awaited<ReturnType<typeof catalog>>,
) {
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
  return summarize({ ...v, lastLab }, visible, Date.now());
}
