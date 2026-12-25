import { PageName } from "@/client/components/table/PageName";
import { useState } from "react";

import { Link } from "@tanstack/react-router";

import { ArrowLeft, FilePenLine, HardDrive, Search } from "lucide-react";
import { normalizeTopicText } from "@/shared/contentClusters";

import type { workspaceDrafts } from "./contentWorkspaceData";
export function PreviousDrafts({
  projectId,
  drafts,
  storageError,
}: {
  projectId: string;
  drafts: ReturnType<typeof workspaceDrafts>;
  storageError: boolean;
}) {
  const to = "/p/$projectId/content";
  const [draftQuery, setDraftQuery] = useState("");
  const [draftMode, setDraftMode] = useState("all");
  const term = normalizeTopicText(draftQuery);
  const visibleDrafts = drafts.filter(
    (draft) =>
      (draftMode === "all" || draft.mode === draftMode) &&
      normalizeTopicText(
        [draft.title, draft.keyword, draft.page].join(" "),
      ).includes(term),
  );
  return (
    <section
      id="previous-drafts"
      className="overflow-hidden rounded-xl border border-base-300 bg-base-100"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 p-3 sm:p-4">
        <div className="space-y-2">
          <h2 className="text-lg font-bold sm:text-xl">پیش‌نویس‌های قبلی</h2>
        </div>
        <span className="badge badge-outline h-auto shrink-0 border-base-300 px-3 py-2 text-xs">
          {drafts.length.toLocaleString("fa-IR")} پیش‌نویس
        </span>
      </header>
      <div className="flex items-start gap-2 border-y border-base-300 bg-base-200/60 px-5 py-3 text-xs leading-6 text-base-content/75 sm:px-6">
        <HardDrive size={16} aria-hidden="true" className="mt-1 shrink-0" />
        <p>ذخیره در همین مرورگر · وضعیت انتشار نامشخص</p>
      </div>
      {storageError && (
        <p
          role="alert"
          className="m-5 rounded-lg border border-error/40 p-4 text-sm"
        >
          دسترسی به ذخیره‌سازی مرورگر ممکن نشد؛ پیش‌نویس‌ها حذف نشده‌اند.
        </p>
      )}
      {!drafts.length && !storageError && (
        <div className="space-y-2 p-8 text-center">
          <FilePenLine
            size={28}
            aria-hidden="true"
            className="mx-auto mb-3 text-base-content/60"
          />
          <p className="font-medium">پیش‌نویس قبلی در این مرورگر پیدا نشد.</p>
        </div>
      )}
      {drafts.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 px-5 pt-4 sm:px-6">
          <label className="input input-bordered w-full min-w-0 sm:max-w-sm">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="min-w-0"
              aria-label="جست‌وجو در پیش‌نویس‌ها"
              placeholder="جست‌وجوی عنوان، کلمه یا نشانی"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.target.value)}
            />
          </label>
          <select
            className="select select-bordered w-auto max-w-full"
            aria-label="فیلتر نوع پیش‌نویس"
            value={draftMode}
            onChange={(event) => setDraftMode(event.target.value)}
          >
            <option value="all">همهٔ محتواها</option>
            <option value="article">مقاله‌های وبلاگ</option>
            <option value="page">بخش صفحات خدمات</option>
          </select>
          <span role="status" className="text-xs text-base-content/70">
            {visibleDrafts.length.toLocaleString("fa-IR")} نتیجه
          </span>
          {!visibleDrafts.length && (
            <div className="flex w-full flex-wrap items-center gap-2 pb-4 text-sm">
              پیش‌نویسی با این مشخصات پیدا نشد.
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setDraftQuery("");
                  setDraftMode("all");
                }}
              >
                پاک‌کردن فیلترها
              </button>
            </div>
          )}
        </div>
      )}
      <ul className="divide-y divide-base-300">
        {visibleDrafts.map((draft, index) => (
          <li key={`${draft.mode}:${draft.page ?? draft.draft}-${index}`}>
            <Link
              className="group flex min-w-0 flex-col gap-3 px-5 py-2.5 transition-colors hover:bg-base-200/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:flex-row sm:items-center sm:gap-5 sm:px-6"
              to={to}
              params={{ projectId }}
              search={{ ...draft, title: draft.title.slice(0, 180) }}
            >
              <FilePenLine
                size={20}
                aria-hidden="true"
                className="hidden shrink-0 text-base-content/60 sm:block"
              />
              <span className="min-w-0 flex-1 space-y-0.5">
                <span
                  className="block break-words text-sm font-semibold leading-6"
                  title={draft.page ?? undefined}
                >
                  {draft.page ? (
                    <PageName url={draft.page} title={draft.title} />
                  ) : (
                    draft.title
                  )}
                </span>
                {!draft.page && (
                  <span className="block text-xs leading-5 text-base-content/70">
                    {draft.mode === "article"
                      ? "مقالهٔ وبلاگ"
                      : "محتوای بخش صفحات"}{" "}
                    · بدون صفحهٔ مقصد
                  </span>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-2 self-start rounded-lg border border-base-300 px-3 py-2.5 text-xs font-medium group-hover:border-primary group-hover:text-primary sm:self-center">
                ادامهٔ ویرایش
                <ArrowLeft size={15} aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {!!drafts.length && (
        <p className="border-t border-base-300 px-5 py-3 text-xs leading-6 text-base-content/75 sm:px-6">
          برای بررسی لینک‌های داخلیِ متن قدیمی، پیش‌نویس را باز کنید و «نگارش
          مجدد با بررسی لینک‌های داخلی» را بزنید.
        </p>
      )}
    </section>
  );
}
