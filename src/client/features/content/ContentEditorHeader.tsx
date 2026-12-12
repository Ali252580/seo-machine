import { Link } from "@tanstack/react-router";
import { Feather, MessagesSquare, Network } from "lucide-react";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";

export function ContentEditorHeader({
  projectId,
  targetPage,
  blog = false,
}: {
  projectId: string;
  targetPage?: string;
  blog?: boolean;
}) {
  const project = useProjectMarket(projectId);
  return (
    <>
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-linear-to-l from-primary/10 via-base-100 to-base-100 p-3 sm:gap-4 sm:rounded-2xl sm:p-6">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <h1 className="flex items-center gap-2 text-base font-bold sm:gap-3 sm:text-2xl">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-content sm:size-10">
              <Feather className="size-4 sm:size-5" aria-hidden="true" />
            </span>
            مقالات و صفحات خدمات
          </h1>
          {project && (
            <dl className="mt-2 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs sm:text-sm">
              <div className="flex min-w-0 items-baseline gap-2">
                <dt className="sr-only">پروژه</dt>
                <dd
                  className="min-w-0 truncate font-medium"
                  dir="auto"
                  title={project.name}
                >
                  {project.name || "پروژهٔ جاری"}
                </dd>
              </div>
              {project.domain && (
                <div className="flex min-w-0 items-baseline gap-2">
                  <dt className="sr-only">سایت</dt>
                  <dd
                    className="min-w-0 truncate text-base-content/65"
                    dir="ltr"
                    title={project.domain}
                  >
                    {project.domain}
                  </dd>
                </div>
              )}
            </dl>
          )}
          <p className="mt-2 hidden text-sm leading-7 text-base-content/75 sm:block">
            {blog
              ? "موضوع مقاله را انتخاب کنید، پیش‌نویس بسازید و آن را بازبینی کنید."
              : targetPage
                ? "صفحهٔ موجود را با داده‌های جست‌وجو و مهارت‌های SAM بررسی و پیش‌نویس بهبود را بازبینی کنید."
                : "برای موضوع تازه مقاله یا صفحه بسازید، محتوای فعلی سایت را بهبود دهید یا نگارش یک پیش‌نویس را ادامه دهید."}
          </p>
        </div>
        <nav
          aria-label="ابزارهای مرتبط با محتوا"
          className="flex max-w-full gap-2 overflow-x-auto [&>a]:shrink-0 [&>a]:whitespace-nowrap sm:flex-wrap"
        >
          <Link
            to="/p/$projectId/clusters"
            params={{ projectId }}
            className="btn btn-sm btn-outline"
          >
            <Network size={15} aria-hidden="true" />
            نقشهٔ پیلار و کلاستر
          </Link>
          <Link
            to="/p/$projectId/sam"
            params={{ projectId }}
            className="btn btn-outline btn-sm shrink-0"
          >
            <MessagesSquare size={15} aria-hidden="true" />
            گفت‌وگو با SAM
          </Link>
        </nav>
      </header>
      {targetPage && (
        <aside className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-info/25 bg-info/10 px-3 py-2 text-xs sm:text-sm">
          <span>پیش‌نویس بهبود صفحهٔ موجود</span>
          <a
            href={targetPage}
            target="_blank"
            rel="noreferrer"
            className="link"
            dir="ltr"
          >
            مشاهدهٔ صفحه
          </a>
        </aside>
      )}
    </>
  );
}
