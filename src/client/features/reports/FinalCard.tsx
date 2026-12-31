import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ClipboardList, ArrowLeft } from "lucide-react";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { createFinalReport } from "@/serverFunctions/reports";
import { reportsQueryKey } from "./shared";
export function FinalCard({ projectId }: { projectId: string }) {
  const [fresh, setFresh] = useState(false);
  const cache = useQueryClient();
  const create = useMutation({
    mutationFn: () => createFinalReport({ data: { projectId, fresh } }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: reportsQueryKey(projectId) });
    },
  });
  return (
    <section
      id="final-seo"
      aria-labelledby="final-title"
      className="scroll-mt-20 space-y-3 rounded-box border border-primary/30 bg-base-100 p-4 sm:p-6"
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
          <p className="max-w-2xl text-sm leading-7">
            اولویت‌های رسیدگی، هشدار کندی، عملکرد گوگل، رتبه، ممیزی فنی، محتوا،
            رقبا، لینک‌ها، سئوی محلی، هوش مصنوعی و وضعیت اصلاحات
          </p>
          <p className="text-xs leading-6 text-base-content/75">
            بر اساس آخرین داده‌های ذخیره‌شدهٔ پروژه · خصوصی · بدون کسر از شارژ
            اکانت
          </p>
        </div>
        <button
          className="btn btn-primary min-h-12 shrink-0"
          type="button"
          disabled={create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending ? "در حال تهیهٔ گزارش…" : "ساخت گزارش نهایی"}
        </button>
      </div>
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
        آمار تازهٔ ۲۸ روزه از سرچ کنسول و Google Analytics هم دریافت شود (در
        صورت اتصال)
      </label>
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
    </section>
  );
}
