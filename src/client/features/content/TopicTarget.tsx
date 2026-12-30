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
  const label = target?.page
    ? target.options.length > 1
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
        <div className="modal-box max-w-md space-y-4 text-sm leading-7">
          <h3 className="font-bold text-lg break-words">{keyword}</h3>
          {loading ? (
            <p role="status">در حال تطبیق با صفحات پروژه…</p>
          ) : target?.page ? (
            <p>
              پیش از ساخت مقاله، این{" "}
              {target.options.length > 1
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
          {target?.options.map((item) => (
            <Link
              key={item.url}
              className="block rounded-xl border border-base-300 p-3 hover:bg-base-200"
              to="/p/$projectId/content"
              params={{ projectId }}
              search={search(item.url)}
              onClick={() => ref.current?.close()}
            >
              <bdi className="block truncate" title={item.url}>
                {shortPageLabel(item.url)}
              </bdi>
              <span className="text-xs">
                {item.source} · <span className="text-primary">بررسی صفحه</span>
              </span>
            </Link>
          ))}
          <p className="border-t border-base-300 pt-3">
            مقالهٔ جدید ممکن است با محتوای فعلی هم‌پوشانی داشته باشد. برای آن
            هدف جست‌وجوی متفاوتی انتخاب کنید.
          </p>
          <div className="flex gap-2 flex-wrap">
            <Link
              className="btn btn-outline min-h-11"
              to="/p/$projectId/content"
              params={{ projectId }}
              search={search()}
              onClick={() => ref.current?.close()}
            >
              ایجاد مقالهٔ جدید
            </Link>
            <button
              type="button"
              className="btn btn-ghost min-h-11"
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
