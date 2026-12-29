import { buildCsv } from "@/client/lib/csv";
import { report } from "./audits";
import { append } from "./store";
import { AppError } from "@/server/lib/errors";
import type { Scope } from "./scope";
import { guidance, states, severity } from "@/shared/visibility/messages";
import { filterRows, type Filters } from "@/shared/visibility/filters";
import { sha256Hex } from "@/server/lib/audit/ids";
export async function exportReport(c: Scope, id: string, f: Filters) {
  if (!c.manage) throw new AppError("FORBIDDEN");
  const r = await report(c, id);
  const run = r.runs.find((x) => x.agent === f.agent);
  if (!run) throw new AppError("VALIDATION_ERROR");
  const rows = filterRows(r, f);
  const csv = buildCsv(
    [
      "تاریخ UTC",
      "عامل",
      "نسخه",
      "تعداد نمونه",
      "امتیاز",
      "پوشش",
      "مسیر",
      "قاعده",
      "وضعیت",
      "شدت",
      "شاهد",
      "اقدام",
    ],
    rows.map((x) => [
      r.at,
      f.agent,
      r.version,
      r.urls.length,
      run.score ?? "—",
      run.coverage ?? "—",
      x.url,
      "R" + x.rule,
      states[x.state],
      severity[x.severity],
      x.evidence.trim(),
      x.state === "fail" ? guidance[x.rule - 1][2] : "",
    ]),
  );
  await append(
    c,
    "export",
    "export:" + crypto.randomUUID(),
    { audit: id, count: rows.length, hash: await sha256Hex(csv) },
    1,
  );
  return csv;
}
