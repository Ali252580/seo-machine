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
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/20 bg-linear-to-l from-primary/10 via-base-100 to-base-100 p-5 sm:p-6">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <h1 className="flex items-center gap-3 text-xl font-bold sm:text-2xl">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-content">
              <Feather size={22} aria-hidden="true" />
            </span>
            مقالات و صفحات خدمات
          </h1>
          {project && (
            <dl className="my-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <div className="flex min-w-0 items-baseline gap-2">
                <dt className="shrink-0 text-base-content/60">پروژه:</dt>
                <dd className="min-w-0 break-words font-medium" dir="auto">
                  {project.name || "پروژهٔ جاری"}
                </dd>
              </div>
              {project.domain && (
                <div className="flex min-w-0 items-baseline gap-2">
                  <dt className="shrink-0 text-base-content/60">سایت:</dt>
                  <dd className="min-w-0 break-all font-medium" dir="ltr">
                    {project.domain}
                  </dd>
                </div>
              )}
            </dl>
          )}
          <p className="mt-2 text-sm leading-7 text-base-content/75">
            {blog
              ? "موضوع مقاله را انتخاب کنید، پیش‌نویس بسازید و آن را بازبینی کنید."
              : targetPage
                ? "صفحهٔ موجود را با داده‌های جست‌وجو و مهارت‌های SAM بررسی و پیش‌نویس بهبود را بازبینی کنید."
                : "برای موضوع تازه مقاله یا صفحه بسازید، محتوای فعلی سایت را بهبود دهید یا نگارش یک پیش‌نویس را ادامه دهید."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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
        </div>
      </header>
      {targetPage && (
        <p className="alert alert-info text-sm">
          این پیشنهاد برای بهبود یک صفحهٔ موجود است. SAM شواهد و متن همان صفحه
          را بررسی می‌کند و پیش‌نویس ویرایش می‌سازد؛ صفحهٔ تازه در وردپرس ایجاد
          نمی‌شود.
          <a
            href={targetPage}
            target="_blank"
            rel="noreferrer"
            className="link"
            dir="ltr"
          >
            مشاهدهٔ صفحه
          </a>
        </p>
      )}
    </>
  );
}
