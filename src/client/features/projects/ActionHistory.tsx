import { useQuery } from "@tanstack/react-query";
import { getDecisions } from "@/serverFunctions/decisions";
import { DecisionActions, labels } from "./DecisionActions";
import { ExternalUrlCell } from "@/client/components/table/url";
export function ActionHistory({
  projectId,
  manage,
}: {
  projectId: string;
  manage: boolean;
}) {
  const query = useQuery({
    queryKey: ["decisions", projectId],
    queryFn: () => getDecisions({ data: { projectId } }),
  });
  if (query.isError)
    return <p role="alert">تاریخچهٔ تصمیم‌ها در دسترس نیست.</p>;
  if (!query.data?.length) return null;
  return (
    <details className="mb-3 rounded-xl border border-base-300 p-3 text-sm leading-7">
      <summary className="cursor-pointer font-semibold">
        پیگیری تصمیم‌ها · {query.data.length.toLocaleString("fa")}
      </summary>
      {query.data.map((r) => (
        <section
          className="space-y-2 border-t border-base-300 py-3 [overflow-wrap:anywhere]"
          key={r.id}
        >
          <b>
            {r.title || r.brief} · {labels[r.state]}
          </b>
          <ExternalUrlCell value={r.page} />
          <p>
            {r.kpi === "technical"
              ? "شاهد فنی"
              : r.kpi === "clicks"
                ? "کلیک"
                : "نرخ کلیک"}{" "}
            ·{" "}
            {r.log
              .map(
                (e) =>
                  labels[e.state] +
                  " " +
                  new Date(e.at).toLocaleDateString("fa-IR"),
              )
              .join(" ← ")}
          </p>
          {r.observation && <p>{r.observation}</p>}
          {r.state === "verifying" && r.earliest && (
            <p>
              اولین زمان سنجش ·{" "}
              {new Date(r.earliest).toLocaleDateString("fa-IR")}
            </p>
          )}
          {manage &&
            ["assigned", "approved", "verifying"].includes(r.state) && (
              <DecisionActions
                key={r.revision}
                projectId={projectId}
                decision={r.state}
                id={r.id}
                snapshot={r.id}
                revision={r.revision}
                technical={r.kpi === "technical"}
              />
            )}
        </section>
      ))}
    </details>
  );
}
