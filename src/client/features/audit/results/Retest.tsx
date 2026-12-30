import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ExternalUrlCell } from "@/client/components/table/url";
import { auditIssueCopy } from "@/shared/auditIssueCopy";
import { retestAudit } from "@/serverFunctions/retestAudit";
export function Retest({
  projectId,
  auditId,
}: {
  projectId: string;
  auditId: string;
}) {
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof retestAudit>>["rows"]
  >([]);
  const [offset, setOffset] = useState<number | null>(0);
  const check = useMutation({
    mutationFn: () =>
      retestAudit({ data: { projectId, auditId, offset: offset ?? 0 } }),
    onSuccess: (r) => {
      setRows((old) => [...old, ...r.rows]);
      setOffset(r.next);
    },
  });
  return (
    <section className="space-y-2 rounded-xl border border-base-300 p-4 text-sm leading-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          در هر نوبت حداکثر ۳ صفحه از آخرین مقایسه خوانده می‌شود. نتیجهٔ ممیزی
          قبلی محفوظ می‌ماند.
        </span>
        {offset !== null && (
          <button
            className="btn btn-outline btn-primary min-h-11"
            type="button"
            disabled={check.isPending}
            onClick={() => check.mutate()}
          >
            {check.isPending
              ? "در حال بازآزمایی…"
              : offset
                ? "بررسی صفحات بعدی"
                : "بازآزمایی موارد قدیمی"}
          </button>
        )}
      </div>
      {check.error && (
        <p role="alert">
          آخرین ممیزی تکمیل‌شده، مجوز و دسترسی سایت را بررسی کنید.
        </p>
      )}
      {rows.length > 0 && (
        <details open>
          <summary className="cursor-pointer">
            نتیجهٔ موقت · {rows.length.toLocaleString("fa")} مورد
          </summary>
          {rows.map((r, i) => (
            <div key={i} className="grid gap-1 py-2 sm:grid-cols-3">
              <ExternalUrlCell value={r.url} />
              <span>{auditIssueCopy(r.type)[0]}</span>
              <strong>
                {r.status === "persistent"
                  ? "دوباره دیده شد"
                  : r.status === "absent"
                    ? "در این نمونه دیده نشد"
                    : "نیازمند بررسی بیشتر"}
              </strong>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
