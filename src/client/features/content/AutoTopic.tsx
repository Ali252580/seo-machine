import { ExternalUrlCell } from "@/client/components/table/url";
import { formatPersianDate } from "@/shared/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { BookOpen, Search } from "lucide-react";
import { getArticleTopicAutomation } from "@/serverFunctions/automation";
import { generateWritingTopic } from "@/serverFunctions/contentResearch";
import {
  topicDemandLabel,
  topicMessages,
  type WritingTopic,
} from "@/shared/writingTopic";
import { getErrorCode } from "@/client/lib/error-messages";

export function AutoTopic({
  projectId,
  blog,
  onChoose,
  onManual,
}: {
  projectId: string;
  blog: boolean;
  onManual?: (title: string) => void;
  onChoose: (title: string, keyword: string, brief: string) => void;
}) {
  const [title, setTitle] = useState("");
  const params = { projectId };
  const automated = useQuery({
    queryKey: ["scheduledWritingTopic", projectId],
    queryFn: () => getArticleTopicAutomation({ data: params }),
    enabled: blog,
    refetchInterval: (query) => (query.state.data?.enabled ? 60_000 : false),
  });
  const generate = useMutation({
    mutationFn: () => generateWritingTopic({ data: { projectId, blog } }),
  });
  const scheduled = blog ? automated.data : undefined;
  const topic = generate.data ?? scheduled?.topic;
  const date =
    !generate.data && scheduled?.updatedAt
      ? formatPersianDate(scheduled.updatedAt)
      : null;

  return (
    <section
      id="topic-research"
      aria-labelledby="topic-research-title"
      className="scroll-mt-4 space-y-2 border-t border-base-300 pt-3"
    >
      <h3 id="topic-research-title" className="font-semibold">
        موضوع پیش‌نویس
      </h3>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          if (generate.isPending) return;
          if (title.trim() && onManual) {
            onManual(title.trim());
            return;
          }
          generate.mutate(undefined, {
            onSuccess: (value) => {
              if (
                value.status === "ready" &&
                onManual &&
                !form.closest("[hidden]")
              )
                onChoose(value.title, value.keyword, value.angle);
            },
          });
        }}
      >
        {onManual && (
          <input
            className="input h-12 rounded-xl bg-base-200/40 w-full min-w-0 sm:flex-1"
            aria-label="موضوع محتوای جدید"
            placeholder="موضوع دلخواه (اختیاری)"
            value={title}
            maxLength={180}
            disabled={generate.isPending}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
        <button
          type="submit"
          className="btn btn-primary h-12 rounded-xl px-5"
          disabled={generate.isPending}
        >
          <Search size={16} aria-hidden />
          {generate.isPending
            ? "در حال تحقیق…"
            : title.trim()
              ? "شروع پیش‌نویس"
              : onManual
                ? "شروع خودکار پیش‌نویس"
                : "پیدا کردن موضوع"}
        </button>
      </form>
      <p className="text-xs leading-5 text-base-content/70">
        با خالی گذاشتن موضوع، تحقیق با اعتبار پروژه انجام می‌شود.
        {blog && (
          <>
            {" "}
            <Link
              to="/p/$projectId/recommendations"
              params={params}
              hash="seo-skills"
              className="link link-primary"
            >
              {scheduled?.enabled
                ? "مدیریت تحقیق خودکار"
                : "تنظیم اجرای خودکار مهارت‌ها"}
            </Link>
          </>
        )}
      </p>
      {generate.isPending && (
        <p role="status" className="text-sm">
          موضوع‌های مرتبط و تداخل با صفحات موجود بررسی می‌شوند…
        </p>
      )}
      {generate.isError && (
        <p role="alert" className="text-sm text-error">
          {getErrorCode(generate.error) === "INSUFFICIENT_CREDITS"
            ? "اعتبار پروژه برای تحقیق کافی نیست."
            : "تحقیق کامل نشد. دسترسی سرویس تحقیق کلمات را بررسی و دوباره تلاش کنید."}
        </p>
      )}
      {blog && automated.isError && (
        <p role="alert" className="text-sm">
          دریافت نتیجهٔ زمان‌بندی‌شده ممکن نشد.{" "}
          <button className="link" onClick={() => void automated.refetch()}>
            دریافت دوباره
          </button>
        </p>
      )}
      {scheduled?.enabled && !topic && !generate.isPending && (
        <p role="status" className="text-sm">
          {scheduled.failed
            ? "آخرین اجرای خودکار تحقیق کلمات کامل نشد."
            : "اجرای خودکار فعال است. نتیجه پس از نوبت تحقیق کلمات همین‌جا می‌آید."}
        </p>
      )}
      {topic && (
        <div
          className="space-y-3 rounded-lg bg-base-200/60 p-4"
          aria-live="polite"
        >
          {date && (
            <p className="text-xs text-base-content/70">
              تحقیق خودکار · {date}
            </p>
          )}
          {topic.status === "ready" ? (
            <>
              <h4 className="text-lg font-semibold leading-relaxed">
                {topic.title}
              </h4>
              <p className="text-sm leading-5">{topic.angle}</p>
              <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-base-content/70">کلمهٔ هدف</dt>
                  <dd className="mt-1 font-medium" dir="auto">
                    {topic.keyword}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-base-content/70">شاهد تقاضا</dt>
                  <dd className="mt-1 font-medium">
                    {topicDemandLabel(topic.demand)}
                  </dd>
                </div>
              </dl>
              <details className="text-sm">
                <summary className="cursor-pointer py-2 font-medium">
                  منابع تحقیق و بررسی تداخل
                </summary>
                <p className="leading-7">
                  عبارت پایه «{topic.seed}» بود. در{" "}
                  {[
                    topic.sources.discovery && "صفحات شناسایی‌شدهٔ سایت",
                    topic.sources.wordpress && "وردپرس",
                    topic.sources.searchConsole && "سرچ کنسول",
                  ]
                    .filter(Boolean)
                    .join("، ")}{" "}
                  صفحهٔ مشابهی پیدا نشد.{" "}
                  {topic.results.length > 0 &&
                    "نمونه‌های نتایج گوگل در ادامه آمده است."}
                </p>
                {topic.results.length > 0 && (
                  <ul className="space-y-1 py-2">
                    {topic.results.map((item) => (
                      <li key={item.url}>
                        <ExternalUrlCell
                          wrap
                          value={item.url}
                          label={item.title}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </details>
              <button
                className="btn btn-sm btn-primary"
                onClick={() =>
                  onChoose(topic.title, topic.keyword, topic.angle)
                }
              >
                <BookOpen size={16} aria-hidden="true" /> بررسی و نگارش
              </button>
            </>
          ) : (
            <TopicFinding topic={topic} projectId={projectId} />
          )}
        </div>
      )}
    </section>
  );
}

function TopicFinding({
  topic,
  projectId,
}: {
  topic: Exclude<WritingTopic, { status: "ready" }>;
  projectId: string;
}) {
  return (
    <>
      <p className="text-sm leading-5">{topicMessages[topic.status]}</p>
      {topic.status === "no_context" && (
        <Link
          className="link link-primary text-sm"
          to="/p/$projectId/context"
          params={{ projectId }}
        >
          تکمیل زمینهٔ پروژه
        </Link>
      )}
      {topic.status === "covered" && (
        <ul className="space-y-2 text-sm">
          {topic.pages.map((page) => (
            <li key={page.url}>
              <ExternalUrlCell wrap value={page.url} label={page.title} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
