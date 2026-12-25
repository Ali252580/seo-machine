import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { Link } from "@tanstack/react-router";
import { BarChart3, ListChecks, Network } from "lucide-react";
import type { SamTask } from "@/shared/samTasks";

const options = [
  {
    task: "search-console",
    title: "بررسی افت کلیک",
    detail: "صفحات افت‌کرده و قدم بعد برای بررسی",
    icon: BarChart3,
  },
  {
    task: "priorities",
    title: "اولویت‌های سئوی سایت",
    detail: "حداکثر سه اقدام بر اساس دادهٔ پروژه",
    icon: ListChecks,
  },
  {
    task: "clusters",
    title: "پیلار و لینک‌سازی داخلی",
    detail: "بررسی ارتباط صفحه‌ها و فرصت لینک داخلی",
    icon: Network,
  },
] as const;

export function SamStartPanel({
  projectId,
  onPick,
  busy,
}: {
  projectId: string;
  onPick: (task: SamTask) => void;
  busy?: boolean;
}) {
  return (
    <section aria-labelledby="sam-start-title" className="space-y-4">
      <div className="space-y-1">
        <WorkspaceTitle
          kind="chat"
          id="sam-start-title"
          detail="یک کار انتخاب کنید تا درخواست را پیش از ارسال ببینید."
        >
          دستیار سئوی پروژه
        </WorkspaceTitle>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map(({ task, title, detail, icon: Icon }) => (
          <button
            key={task}
            type="button"
            disabled={busy}
            onClick={() => onPick(task)}
            className="flex min-w-0 items-start gap-2 rounded-2xl bg-base-100 transition-colors border border-base-300 p-4 text-start hover:border-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
          >
            <Icon
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span className="space-y-1">
              <span className="block text-sm font-medium">{title}</span>
              <span className="block text-xs leading-5 text-base-content/70">
                {detail}
              </span>
            </span>
          </button>
        ))}
      </div>
      <nav
        aria-label="گزارش‌های پروژه"
        className="flex flex-wrap gap-x-4 gap-y-2 text-sm"
      >
        <Link
          className="link link-primary"
          to="/p/$projectId/search-performance"
          params={{ projectId }}
        >
          گزارش سرچ کنسول
        </Link>
        <Link
          className="link link-primary"
          to="/p/$projectId/recommendations"
          params={{ projectId }}
        >
          اقدام‌های خودکارسازی
        </Link>
        <Link
          className="link link-primary"
          to="/p/$projectId/clusters"
          params={{ projectId }}
        >
          نقشهٔ پیلار و کلاستر
        </Link>
      </nav>
    </section>
  );
}
