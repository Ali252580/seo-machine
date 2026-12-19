import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  executionError,
  reviewRequest,
  useKeywordExecution,
  type ExecutionRef,
} from "./useKeywordExecution";
import { useKeywordPlans } from "./KeywordPlans";
import { normalizeTopicText } from "@/shared/contentClusters";

type Props = {
  projectId: string;
  workflow: ExecutionRef;
  keyword: string;
  title: string;
  target?: string;
  content: string;
  busy: boolean;
  valid: boolean;
  reviewed: boolean;
  onResearch: () => void;
};
export function QueueDraftReview({
  projectId,
  workflow,
  keyword,
  title,
  target,
  content,
  busy,
  valid,
  reviewed,
  onResearch,
}: Props) {
  const query = useKeywordPlans(projectId);
  const plan = query.data?.plans.find(
    (item) => item.id === workflow.id && item.createdAt === workflow.createdAt,
  );
  const run = plan?.execution;
  const entry = plan && run ? plan.pages[run.history.length] : undefined;
  const current =
    !!entry &&
    !!run?.active &&
    run.revision === workflow.revision &&
    run.active.target === target &&
    query.data?.canManage;
  const same =
    current &&
    normalizeTopicText(keyword) === normalizeTopicText(entry.keyword);
  const client = useQueryClient();
  const navigate = useNavigate();
  const advance = useKeywordExecution(projectId, workflow);
  useEffect(() => {
    if (!current || busy || !keyword.trim() || !title.trim()) return;
    const key = reviewRequest(projectId, workflow);
    const request = client.getQueryData<{
      keyword: string;
      title: string;
      target?: string;
      at: number;
    }>(key);
    if (!request) return;
    client.removeQueries({ queryKey: key, exact: true });
    // A reload, old URL, or restored draft with a different topic never initiates a request.
    if (
      !reviewed &&
      request.keyword === keyword &&
      request.title === title &&
      target === request.target &&
      Date.now() - request.at < 60000 &&
      keyword.trim().length >= 2 &&
      title.trim().length >= 5
    )
      onResearch();
  }, [
    current,
    client,
    workflow,
    projectId,
    keyword,
    title,
    target,
    busy,
    reviewed,
    onResearch,
  ]);
  return (
    <section className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <strong>صف تولید محتوا {entry && "· " + entry.keyword}</strong>
        <Link
          className="link link-primary"
          to="/p/$projectId/recommendations"
          params={{ projectId }}
          hash={"plan-" + workflow.id}
        >
          بازگشت به صف
        </Link>
      </div>
      {query.isPending ? (
        <p>در حال بررسی مرحله…</p>
      ) : !current ? (
        <p>
          این مرحله دیگر فعال نیست یا دسترسی تأیید ندارید. وضعیت را در صف بررسی
          کنید.
        </p>
      ) : !same ? (
        <p>
          عبارت این پیش‌نویس با موضوع صف متفاوت است. برای تأیید، کلمهٔ همان
          مرحله را وارد کنید.
        </p>
      ) : (
        <>
          <p className="text-xs leading-6">
            موضوع را بررسی کنید، طرح را تأیید کنید و سپس متن را بازبینی کنید.
            متن برای بررسی به سرور فرستاده می‌شود. در صف، عنوان و وضعیت تأیید
            ذخیره می‌شود و پیش‌نویس در همین مرورگر می‌ماند.
          </p>
          <button
            type="button"
            className="btn btn-sm btn-primary h-auto py-2"
            disabled={
              !valid ||
              !reviewed ||
              busy ||
              advance.isPending ||
              title.trim().length < 5 ||
              content.length > 250000
            }
            onClick={() => {
              if (
                !window.confirm(
                  "پیش‌نویس «" +
                    keyword +
                    "» را بررسی و تأیید کرده‌اید؟ مرحلهٔ بعد باز می‌شود و چیزی منتشر نمی‌شود.",
                )
              )
                return;
              advance.mutate(
                { type: "approve", keyword, title, content, target },
                {
                  onSuccess: () =>
                    void navigate({
                      to: "/p/$projectId/recommendations",
                      params: { projectId },
                      hash: "plan-" + workflow.id,
                    }),
                },
              );
            }}
          >
            تأیید پیش‌نویس و رفتن به مرحلهٔ بعد
          </button>
          {!reviewed ? (
            <p className="text-xs">ابتدا «بررسی موضوع» را کامل کنید.</p>
          ) : (
            !valid && (
              <p className="text-xs">
                پیش‌نویس باید دست‌کم ۱۸۰ کلمه، دو عنوان بخش متفاوت و قالب معتبر
                داشته باشد.
              </p>
            )
          )}
        </>
      )}
      {advance.isError && (
        <p className="text-error" role="alert">
          {executionError(advance.error)}
        </p>
      )}
    </section>
  );
}
