import { z } from "zod";
export const filtersSchema = z.object({
  agent: z.string(),
  path: z.string().max(512),
  state: z.enum(["", "fail", "pass", "unknown", "na"]),
  level: z.enum(["", "critical", "warning", "info"]),
});
import type { Report } from "@/server/features/visibility/audits";
export type Filters = {
  agent: string;
  state: string;
  level: string;
  path: string;
};
export function filterRows(report: Report, f: Filters) {
  return report.runs
    .filter((run) => run.agent === f.agent)
    .flatMap((run) => run.rows)
    .filter(
      (row) =>
        (!f.state || f.state === row.state) &&
        (!f.level || f.level === row.severity) &&
        row.url.includes(f.path),
    );
}
