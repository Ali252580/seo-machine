import { ExternalUrlCell } from "@/client/components/table/url";
import type { SkillRun } from "@/shared/automaticSkills";
export function ReadDiagnostics({ current }: { current: SkillRun }) {
  if (!current.diagnostics?.length) return null;
  return (
    <details
      className="text-sm"
      open={current.diagnostics.every((d) => d.reason !== "خوانده شد")}
    >
      <summary className="cursor-pointer">جزئیات دریافت صفحات</summary>
      <ul className="divide-y divide-base-300">
        {current.diagnostics.map((d) => (
          <li key={d.url} className="py-2 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-1">
              <ExternalUrlCell value={d.url} />
              {d.url !== d.finalUrl && (
                <>
                  <span>به</span>
                  <ExternalUrlCell value={d.finalUrl} />
                </>
              )}
            </div>
            {d.reason} · {d.status && <bdi>HTTP {d.status} · </bdi>}
            {d.ms.toLocaleString("fa")} میلی‌ثانیه
          </li>
        ))}
      </ul>
    </details>
  );
}
