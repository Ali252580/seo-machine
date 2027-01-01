import { secondaryAction } from "./actions";
import { useMutation } from "@tanstack/react-query";
import { visibilityTools } from "@/serverFunctions/visibility";
import { changedLines } from "@/shared/visibility/compare";
import { useState } from "react";
function FilePreview({ name, body }: { name: string; body: string }) {
  const [existing, replace] = useState("");
  const [status, set] = useState("");
  return (
    <details className="p-3 border rounded-lg border-base-300">
      <summary className="cursor-pointer">
        <bdi>{name}</bdi>
        {name === "llms.txt" ? " · آزمایشی" : ""}
      </summary>
      <pre dir="ltr" className="whitespace-pre-wrap break-all p-3">
        {body}
      </pre>
      {name === "llms.txt" && (
        <label className="block">
          مقایسهٔ خط‌به‌خط با فایل فعلی (فقط در مرورگر)
          <textarea
            dir="ltr"
            className="textarea w-full"
            maxLength={50000}
            value={existing}
            onChange={(event) => replace(event.target.value)}
            placeholder="متن فعلی llms.txt"
          />
          {existing && (
            <pre dir="ltr" className="whitespace-pre-wrap break-all">
              {changedLines(existing, body) || "تفاوتی ندارد"}
            </pre>
          )}
        </label>
      )}
      <button
        className={secondaryAction + " btn-sm me-2"}
        onClick={() =>
          void navigator.clipboard.writeText(body).then(
            () => set("کپی شد"),
            () => set("کپی دستی از پیش‌نمایش"),
          )
        }
      >
        کپی
      </button>
      <button
        className={secondaryAction + " btn-sm me-2"}
        onClick={() => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob([body], { type: "text/plain;charset=utf-8" }),
          );
          a.download = name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}
      >
        دانلود فایل
      </button>
      <span role="status">{status}</span>
    </details>
  );
}
export function Tools({ projectId, id }: { projectId: string; id: string }) {
  const files = useMutation({
    mutationFn: () => visibilityTools({ data: { projectId, id } }),
  });
  return (
    <section className="space-y-3 rounded-2xl border border-base-300 bg-base-100 p-4">
      <h2 className="font-bold">فایل‌های معرفی برند</h2>
      <p className="text-sm text-base-content/75">
        فقط پیش‌نویس ساخته می‌شود. چیزی روی سایت نصب نمی‌شود.
      </p>
      <button
        className={secondaryAction}
        disabled={files.isPending}
        onClick={() => files.mutate()}
      >
        {files.isPending
          ? "در حال آماده‌سازی…"
          : files.data
            ? "ساخت دوبارهٔ پیش‌نویس‌ها"
            : "ساخت پیش‌نویس‌ها"}
      </button>
      {files.isError && (
        <p role="alert">مجوز یا نسخهٔ برند را دوباره بررسی کنید.</p>
      )}
      {files.data?.length === 0 && (
        <p role="status">
          هنوز صفحهٔ مجاز یا پاسخ تأییدشده‌ای برای ساخت فایل پیدا نشد.
        </p>
      )}
      {files.data?.map((f) => (
        <FilePreview key={f.name} {...f} />
      ))}
    </section>
  );
}
