import { useRef } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FilePenLine } from "lucide-react";
import { getKeywordOpportunities } from "@/serverFunctions/contentResearch";
import { shortPageLabel } from "@/client/components/table/url";
import { contentTopicSearch } from "./contentWorkspaceData";
import type { Target } from "@/shared/keywordTarget";
import { pageIdentity } from "@/shared/urlEscapes";
export function SavedTarget({
  projectId,
  row,
}: {
  projectId: string;
  row: { id?: string; keyword: string };
}) {
  const topic = row.id ? undefined : row.keyword.trim().slice(0, 100);
  const q = useQuery({
    queryKey: topic
      ? ["keywordOpportunities", projectId, topic]
      : ["keywordOpportunities", projectId],
    queryFn: () => getKeywordOpportunities({ data: { projectId, topic } }),
    retry: false,
    staleTime: 300000,
  });
  const entry = q.data?.rows.find((r) =>
    row.id ? r.keywordId === row.id : r.keyword === row.keyword,
  );
  return (
    <TopicTarget
      projectId={projectId}
      keyword={row.keyword.trim()}
      keywordId={row.id}
      target={entry?.target}
      reason={entry?.reason}
      loading={q.isPending}
    />
  );
}
export function TopicTarget({
  projectId,
  keyword,
  keywordId,
  target,
  reason,
  loading,
}: {
  projectId: string;
  keyword: string;
  keywordId?: string;
  target?: Target;
  reason?: string;
  loading?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = loading
    ? "بررسی صفحات…"
    : target?.page
      ? target.status === "MULTIPLE_CANDIDATES"
        ? "مقایسهٔ صفحات"
        : "بررسی همین صفحه"
      : "بررسی پوشش موضوع";
  const search = (url?: string) => ({
    ...contentTopicSearch(keyword, url),
    keywordId,
    brief: reason,
    targetId: url ? pageIdentity(url) : undefined,
    briefId: keywordId ? "saved-" + keywordId : undefined,
  });
  return (
    <>
      <button
        type="button"
        aria-label={label + " برای " + keyword}
        aria-haspopup="dialog"
        className="btn btn-sm btn-soft btn-primary min-h-10 rounded-lg gap-1.5"
        onClick={(e) => {
          e.stopPropagation();
          ref.current?.showModal();
        }}
      >
        <FilePenLine size={16} aria-hidden />
        {label}
      </button>
      <dialog
        ref={ref}
        className="modal text-start whitespace-normal"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-box flex flex-col max-h-[90dvh] max-w-md gap-3 overflow-hidden p-4 sm:p-6 text-sm leading-6">
          <h3 className="font-bold text-lg break-words">{keyword}</h3>
          {loading ? (
            <p role="status">در حال تطبیق با صفحات پروژه…</p>
          ) : target?.page ? (
            <p>
              پیش از ساخت مقاله، این{" "}
              {target.status === "MULTIPLE_CANDIDATES"
                ? "صفحه‌ها را مقایسه کنید."
                : "صفحه را بررسی کنید."}
            </p>
          ) : (
            <p>
              {target?.status === "NO_MATCH_IN_COVERED_INVENTORY"
                ? "در نمونهٔ بررسی‌شده صفحهٔ مشابهی پیدا نشد."
                : "برای تعیین صفحهٔ هدف شواهد کافی در دسترس نیست."}
            </p>
          )}
          {target?.options.length ? (
            <div className="min-h-0 overflow-y-auto overscroll-contain space-y-2 pe-1">
              {target.options.map((item, i) => (
                <Link
                  key={item.url}
                  className={
                    "block rounded-xl border p-3 hover:bg-base-200 " +
                    (i === 0 && target.status === "EXISTING_APPROPRIATE"
                      ? "border-primary bg-primary/5"
                      : "border-base-300")
                  }
                  to="/p/$projectId/content"
                  params={{ projectId }}
                  search={search(item.url)}
                  onClick={() => ref.current?.close()}
                >
                  {i === 0 && target.status === "EXISTING_APPROPRIATE" && (
                    <span className="block text-primary text-xs font-medium">
                      صفحهٔ پیشنهادی
                    </span>
                  )}
                  <bdi className="block truncate" title={item.url}>
                    {shortPageLabel(item.url)}
                  </bdi>
                  <span className="text-xs">
                    {item.source} ·{" "}
                    <span className="text-primary">بررسی صفحه</span>
                  </span>
                </Link>
              ))}
            </div>
          ) : null}
          <p className="border-t border-base-300 pt-2 text-xs leading-6">
            برای جلوگیری از هم‌پوشانی با صفحات فعلی، مقالهٔ جدید باید هدف
            متفاوتی داشته باشد.
          </p>
          <div className="flex gap-2 flex-wrap">
            <Link
              className="btn btn-outline min-h-11 px-2 text-sm"
              to="/p/$projectId/content"
              params={{ projectId }}
              search={search()}
              onClick={() => ref.current?.close()}
            >
              ایجاد مقالهٔ جدید
            </Link>
            <button
              type="button"
              className="btn btn-ghost min-h-11 px-2"
              onClick={() => ref.current?.close()}
            >
              بستن
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
