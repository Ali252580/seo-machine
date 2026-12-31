import { sort } from "remeda";
type Usage = {
  calls?: number;
  provider: string;
  projectId: string | null;
  organizationId: string;
  chargedCredits: number;
  rawCostMicros: number;
  createdAt: string;
};
type Project = {
  id: string;
  organizationId: string;
  domain: string | null;
  name: string;
};
export function openAIProjects(usage: Usage[], projects: Project[]) {
  const names = new Map(projects.map((p) => [p.id, p]));
  const groups = new Map<
    string,
    {
      name: string;
      domain: string | null;
      calls: number;
      micros: number;
      credits: number;
      last: string;
    }
  >();
  for (const row of usage) {
    if (row.provider !== "openai") continue;
    const project = row.projectId ? names.get(row.projectId) : undefined;
    const found =
      project?.organizationId === row.organizationId ? project : undefined;
    const key = found?.id ?? "unassigned";
    const group = groups.get(key) ?? {
      name: found?.name ?? "بدون پروژهٔ فعال یا مشخص",
      domain: found?.domain ?? null,
      calls: 0,
      micros: 0,
      credits: 0,
      last: row.createdAt,
    };
    group.calls += row.calls ?? 1;
    group.micros += row.rawCostMicros;
    group.credits += row.chargedCredits;
    if (row.createdAt > group.last) group.last = row.createdAt;
    groups.set(key, group);
  }
  return sort(
    [...groups].map(([id, row]) => ({ id, ...row })),
    (a, b) => b.micros - a.micros,
  );
}
