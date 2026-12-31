import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  getOperationalIssues,
  changeOperationalIssue,
} from "@/serverFunctions/admin-billing";
const actions = {
  assigned: "پیگیری با من",
  snooze: "یادآوری فردا",
  resolved: "بررسی شد",
  open: "بازگشایی",
};
export function Today({ accountId }: { accountId: string | undefined }) {
  const alerts = useQuery({
    queryKey: ["owner-alerts", accountId],
    queryFn: () => getOperationalIssues(),
    gcTime: 0,
    retry: false,
  });
  const [deferred, setDeferred] = useState(false),
    [page, setPage] = useState(0);
  const change = useMutation({
    mutationFn: (data: {
      id: string;
      version: string | null;
      reason: string;
      action: keyof typeof actions;
    }) => changeOperationalIssue({ data }),
    onSuccess: () => alerts.refetch(),
  });
  if (alerts.isPending) return <p>در حال بررسی هشدارها…</p>;
  if (!alerts.data) return <p role="alert">فهرست هشدارها دریافت نشد.</p>;
  const rows = alerts.data.filter((r) => Boolean(r.until) === deferred);
  const start =
    Math.min(page, Math.max(0, Math.ceil(rows.length / 10) - 1)) * 10;
  return (
    <section
      className="space-y-2 text-sm rounded-xl border border-base-300 p-3"
      data-ph-mask=""
    >
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">
          پیگیری امروز · {rows.length.toLocaleString("fa")}
        </h2>
        <button
          className="btn btn-sm"
          onClick={() => {
            setPage(0);
            setDeferred(!deferred);
          }}
        >
          {deferred ? "فعال" : "موکول‌شده"}
        </button>
        <button className="btn btn-sm" onClick={() => void alerts.refetch()}>
          تازه‌سازی
        </button>
      </header>
      {change.isError && <p role="alert">وضعیت ثبت نشد. فهرست را تازه کنید.</p>}
      {deferred && (
        <p>اگر علت برطرف نشده باشد، هشدار پس از ۲۴ ساعت برمی‌گردد.</p>
      )}
      {rows.slice(start, start + 10).map((row) => (
        <details
          className="border-t border-base-200 py-2 wrap-anywhere"
          key={row.id}
        >
          <summary className="cursor-pointer">
            {row.urgent && <strong className="text-error">فوری · </strong>}
            {row.message} · {row.name} <bdi>{row.id.slice(-8)}</bdi>
          </summary>
          <p className="py-2">
            <bdi className="select-all">{row.id}</bdi>{" "}
            {row.state === "assigned" && " · مسئول " + row.actor}{" "}
            {row.until &&
              " · تا " + new Date(row.until).toLocaleString("fa-IR")}
          </p>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-sm btn-primary" href={"#" + row.link}>
              مشاهدهٔ بخش
            </a>
            {(["assigned", "open", "resolved", "snooze"] as const).map(
              (action) => (
                <button
                  key={action}
                  className="btn btn-sm"
                  disabled={change.isPending}
                  onClick={() => {
                    const reason = window.prompt("دلیل تغییر وضعیت هشدار");
                    if (reason)
                      change.mutate({
                        id: row.id,
                        action,
                        reason,
                        version: row.version,
                      });
                  }}
                >
                  {actions[action]}
                </button>
              ),
            )}
          </div>
        </details>
      ))}
      {rows.length > 10 && (
        <div className="flex gap-2">
          <button
            className="btn btn-sm"
            disabled={!start}
            onClick={() => setPage(start / 10 - 1)}
          >
            قبلی
          </button>
          <button
            className="btn btn-sm"
            disabled={start + 10 >= rows.length}
            onClick={() => setPage(start / 10 + 1)}
          >
            بعدی
          </button>
        </div>
      )}
    </section>
  );
}
