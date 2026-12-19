import { Link } from "@tanstack/react-router";
import type { useKeywordPlans } from "@/client/features/content/KeywordPlans";
export function SavedPlanHeader({
  projectId,
  plans,
  selectedCount,
  isFetching,
  startPlan,
}: {
  projectId: string;
  plans: ReturnType<typeof useKeywordPlans>;
  selectedCount: number;
  isFetching: boolean;
  startPlan: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-3 justify-between items-center rounded-xl border border-primary/20 p-3 bg-base-100">
      <div className="space-y-1">
        <h2 className="font-semibold">از کلمه تا برنامهٔ محتوا</h2>
        <p className="text-sm leading-6 text-base-content/75">
          {plans.data && !plans.data.canManage
            ? "برای ساخت برنامه به دسترسی مدیریت پروژه نیاز دارید."
            : "از جدول تا ۵۰ عبارت هم‌موضوع انتخاب کنید و پیلار و صفحات پشتیبان را بچینید."}
        </p>
      </div>
      <div className="flex gap-2 flex-wrap">
        {plans.data?.canManage && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!selectedCount || isFetching}
            onClick={startPlan}
          >
            ساخت پیلار و کلاستر{" "}
            {selectedCount
              ? "(" + selectedCount.toLocaleString("fa-IR") + ")"
              : ""}
          </button>
        )}
        {plans.isError && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void plans.refetch()}
          >
            دریافت دوبارهٔ برنامه‌ها
          </button>
        )}
        <Link
          className="btn btn-outline btn-sm"
          to="/p/$projectId/clusters"
          params={{ projectId }}
        >
          مشاهدهٔ نقشه{" "}
          {plans.data?.plans.length
            ? "(" + plans.data.plans.length.toLocaleString("fa-IR") + ")"
            : ""}
        </Link>
      </div>
    </div>
  );
}
