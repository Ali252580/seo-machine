import { formText } from "@/client/lib/formText";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { pairRankWorker } from "@/serverFunctions/liveRank";
import type { Data } from "./Domains";
import { Server } from "lucide-react";
import type { Run } from "@/shared/liveRank";
export const failures = {
  GOOGLE_RATE_LIMIT:
    "گوگل پس از تلاش مجدد هنوز درخواست‌ها را محدود می‌کند. رتبه‌ای ثبت نشد.",
  GOOGLE_CHALLENGE:
    "گوگل درخواست کپچا داد. بررسی‌ها ۱۵ دقیقه متوقف می‌شوند. رتبه‌ای ثبت نشد.",
  TIMEOUT: "مهلت دریافت نتیجه تمام شد. رتبه‌ای ثبت نشد.",
  UNREADABLE: "نتایج ارگانیک گوگل قابل تأیید نبود. رتبه‌ای ثبت نشد.",
  BROWSER_ERROR: "مرورگر سرور ایران نتوانست جست‌وجو را انجام دهد.",
};
export function WorkerPanel({
  projectId,
  data,
}: {
  projectId: string;
  data: Data;
}) {
  const client = useQueryClient();
  const pair = useMutation({
    mutationFn: (fingerprint: string | null) =>
      pairRankWorker({ data: { projectId, fingerprint } }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["personal-live-rank", projectId] }),
  });
  const w = data.worker;
  const limited = data.runs.find((r) => r.retryAt && r.retryAt > Date.now());
  const block = data.runs.find(
    (r) =>
      r.error === "GOOGLE_CHALLENGE" &&
      r.finished &&
      Date.parse(r.finished) + 900000 > Date.now(),
  );
  return (
    <section className="card bg-base-100 border border-base-300 p-4 text-xs space-y-2 leading-6">
      <div className="flex items-center gap-2 flex-wrap">
        <Server className="size-4" />
        <strong>سرور ایران</strong>
        <span
          className={
            "badge badge-sm " + (w.online ? "badge-success" : "badge-warning")
          }
        >
          {!w.paired ? "متصل نشده" : w.online ? "متصل" : "آفلاین"}
        </span>
        {w.lastSeen && (
          <span>
            آخرین ارتباط {new Date(w.lastSeen).toLocaleString("fa-IR")}
          </span>
        )}
        {limited?.retryAt && (
          <strong role="status">
            محدودیت درخواست گوگل تا{" "}
            {new Date(limited.retryAt).toLocaleTimeString("fa-IR")}
          </strong>
        )}{" "}
        {block?.finished && (
          <strong role="status">
            توقف به علت کپچا تا{" "}
            {new Date(Date.parse(block.finished) + 900000).toLocaleTimeString(
              "fa-IR",
            )}
          </strong>
        )}
      </div>
      <p>
        {!w.online ? "بررسی‌ها تا اتصال سرور در صف می‌مانند. " : ""}دریافت
        خودکار با مرورگر سرور ایران · بدون مصرف اعتبار · هدف جغرافیایی تهران و
        دستگاه شبیه‌سازی‌شده است.
      </p>
      {data.editable && (
        <details>
          <summary className="cursor-pointer text-primary">
            تنظیم اتصال سرور
          </summary>
          <p>
            شناسه پروژه <bdi>{projectId}</bdi>
          </p>
          {w.paired ? (
            <button
              className="btn btn-sm btn-outline"
              disabled={pair.isPending}
              onClick={() => {
                if (window.confirm("اتصال سرور این حساب قطع شود؟"))
                  pair.mutate(null);
              }}
            >
              قطع اتصال
            </button>
          ) : (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                pair.mutate(
                  formText(new FormData(e.currentTarget), "fingerprint").trim(),
                );
              }}
            >
              <label className="flex-1">
                اثر انگشت عمومی برنامهٔ ردیاب روی سرور{" "}
                <input
                  required
                  dir="ltr"
                  name="fingerprint"
                  className="input input-sm w-full"
                  pattern="[0-9a-f]{64}"
                  placeholder="SHA-256"
                />
              </label>
              <button
                disabled={pair.isPending}
                className="btn btn-sm btn-primary self-end"
              >
                اتصال
              </button>
            </form>
          )}
          {pair.isError && <p role="alert">ثبت تنظیمات انجام نشد.</p>}
        </details>
      )}
    </section>
  );
}
export function outstanding(runs: Run[]) {
  const seen = new Set<string>();
  return runs.filter((r) => {
    const key = r.target.query;
    if (seen.has(key)) return false;
    seen.add(key);
    return !!r.error;
  });
}
