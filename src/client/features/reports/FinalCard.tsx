import { FinalComparison } from "./FinalComparison";
import { formatPersianDate } from "@/shared/format";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ClipboardList, ArrowLeft } from "lucide-react";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { createFinalReport } from "@/serverFunctions/reports";
import { reportsQueryKey } from "./shared";
export function FinalCard({
  projectId,
  latest,
  owner,
}: {
  owner?: boolean;
  projectId: string;
  latest?: { id: string; createdAt: string };
}) {
  const [goal, choose] = useState<"engaged" | "events" | undefined>();
  const [fresh, setFresh] = useState(false);
  const cache = useQueryClient();
  const create = useMutation({
    mutationFn: () =>
      createFinalReport({
        data: { projectId, fresh, goal: fresh && owner ? goal : undefined },
      }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: reportsQueryKey(projectId) });
    },
  });
  return (
    <section
      id="final-seo"
      aria-labelledby="final-title"
      className="scroll-mt-20 space-y-2 rounded-box border border-primary/30 bg-base-100 p-4 sm:px-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2">
          <h2
            id="final-title"
            className="flex items-center gap-2 text-lg font-bold"
          >
            <ClipboardList size={22} className="text-primary" aria-hidden />
            گزارش نهایی سئو
          </h2>
          <p className="text-sm text-base-content/75">
            {latest ? (
              <>
                آخرین نسخه ·{" "}
                <time dateTime={latest.createdAt}>
                  {formatPersianDate(latest.createdAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </>
            ) : (
              "خلاصهٔ عملکرد، سرعت و اولویت‌های اصلاح سایت"
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {latest && (
            <Link
              className="btn btn-primary min-h-11 grow"
              to="/p/$projectId/reports/$reportId"
              params={{ projectId, reportId: latest.id }}
            >
              آخرین گزارش <ArrowLeft size={16} aria-hidden />
            </Link>
          )}
          <button
            className={
              "btn grow min-h-11 " + (latest ? "btn-outline" : "btn-primary")
            }
            type="button"
            disabled={create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending
              ? "در حال تهیهٔ گزارش…"
              : latest
                ? "ساخت نسخهٔ جدید"
                : "ساخت گزارش نهایی"}
          </button>
        </div>
      </div>
      <p className="text-xs leading-6 text-base-content/70">
        نسخهٔ جدید خصوصی است و از داده‌های پروژه استفاده می‌کند.
      </p>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm leading-7">
        <input
          className="checkbox checkbox-primary shrink-0"
          type="checkbox"
          checked={fresh}
          disabled={create.isPending}
          onChange={(e) => {
            setFresh(e.target.checked);
            create.reset();
          }}
        />
        به‌روزرسانی آمار ۲۸ روز اخیر گوگل
      </label>
      {owner && fresh && (
        <label className="flex items-center gap-3 flex-wrap text-sm">
          هدف این گزارش
          <select
            className="select min-h-11"
            value={goal ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              choose(v === "engaged" || v === "events" ? v : undefined);
              create.reset();
            }}
            disabled={create.isPending}
          >
            <option value="">بدون هدف تجاری</option>
            <option value="engaged">نشست تعاملی</option>
            <option value="events">رویداد کلیدی ثبت‌شده در GA4</option>
          </select>
        </label>
      )}
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-base-200 px-3 text-sm leading-7 empty:hidden"
      >
        {create.isError ? (
          getStandardErrorMessage(
            create.error,
            "ساخت گزارش ممکن نشد. دسترسی پروژه و ظرفیت گزارش‌ها را بررسی کنید.",
          )
        ) : create.data ? (
          <>
            <span>
              {create.data.existing
                ? "گزارش امروز با همین داده‌ها موجود است."
                : "گزارش در فهرست پروژه ذخیره شد."}
            </span>
            <Link
              className="btn btn-ghost min-h-11 text-primary"
              to="/p/$projectId/reports/$reportId"
              params={{ projectId, reportId: create.data.reportId }}
            >
              مشاهدهٔ گزارش <ArrowLeft size={16} aria-hidden />
            </Link>
          </>
        ) : null}
      </div>
      <FinalComparison projectId={projectId} />
    </section>
  );
}
