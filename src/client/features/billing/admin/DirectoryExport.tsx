import { useMutation, useQuery } from "@tanstack/react-query";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import {
  queueDirectoryExport,
  fetchDirectoryExport,
} from "@/serverFunctions/teamAdmin";
import { viewFilters } from "@/shared/growth";

export function DirectoryExport({ data }: { data: DirectoryResult }) {
  const { directory: d, range } = data;
  const queue = useMutation({
    mutationFn: () =>
      queueDirectoryExport({ data: { range, filters: viewFilters.parse(d) } }),
  });
  const id = queue.data;
  const job = useQuery({
    queryKey: ["directory-export", id],
    enabled: !!id,
    queryFn: () => fetchDirectoryExport({ data: { id: id! } }),
    gcTime: 0,
    retry: false,
    refetchInterval: (q) => (q.state.data?.status === "queued" ? 1500 : false),
  });
  const download = useMutation({
    mutationFn: async () => {
      if (!id || job.data?.status !== "ready") throw new Error();
      const parts = ["\uFEFF"];
      for (let part = 0; part < job.data.count; part++) {
        const row = await fetchDirectoryExport({ data: { id, part } });
        parts.push(row.body);
      }
      const url = URL.createObjectURL(
        new Blob(parts, { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = d.view + "-" + range.from + "-" + range.to + ".csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
  });
  const loading =
    queue.isPending ||
    (!!id &&
      (job.isPending || (job.data?.status === "queued" && !job.isError)));
  return (
    <details className="min-w-0 px-2 sm:px-3 open:pb-3 bg-base-100 rounded-xl border border-base-300 text-sm">
      <summary className="cursor-pointer font-medium">خروجی آماری CSV</summary>
      <p className="my-3 text-xs">
        همهٔ نتایج فیلتر فعلی در تمام صفحات، بدون نام، ایمیل، دامنه و شناسه.
        ساخت فایل در تاریخچه ثبت می‌شود. فایل تا ۱۵ دقیقه در همین صفحه قابل
        دریافت است.
      </p>
      <div className="flex flex-wrap gap-3 items-center">
        <button
          className="btn btn-sm btn-outline"
          disabled={loading || download.isPending || !d.total}
          onClick={() => {
            download.reset();
            queue.mutate();
          }}
        >
          {loading
            ? "در حال ساخت فایل…"
            : "ساخت خروجی از " + d.total.toLocaleString("fa-IR") + " ردیف"}
        </button>
        {job.data?.status === "ready" && (
          <>
            <span role="status">
              {job.data.total.toLocaleString("fa-IR")} ردیف آماده است
            </span>
            <button
              className="btn btn-sm btn-primary"
              disabled={download.isPending}
              onClick={() => download.mutate()}
            >
              دانلود CSV
            </button>
          </>
        )}
        {download.isSuccess && (
          <span role="status">فایل برای دانلود ارسال شد.</span>
        )}
        {(queue.isError ||
          job.isError ||
          job.data?.status === "failed" ||
          download.isError) && (
          <span role="alert">
            فایل در دسترس نیست یا منقضی شده. دوباره خروجی بگیرید.
          </span>
        )}
      </div>
    </details>
  );
}
