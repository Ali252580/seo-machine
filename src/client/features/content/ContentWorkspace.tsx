import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { z } from "zod";
import {
  ArrowLeft,
  BookOpen,
  Check,
  FilePenLine,
  Files,
  FolderOpen,
  HardDrive,
  PanelsTopLeft,
  Search,
} from "lucide-react";
import { normalizeTopicText } from "@/shared/contentClusters";
import { getSavedKeywords } from "@/serverFunctions/keywords";
import { ContentEditorHeader } from "./ContentEditorHeader";
import { WritingPagePicker } from "./WritingPagePicker";
import { KeywordGap } from "./KeywordGap";
import { BrandBrain, useBrandBrain } from "./BrandBrain";
import { KeywordOpportunities } from "./KeywordOpportunities";
import { AutoTopic } from "./AutoTopic";
import { ProjectContentEditor } from "./ProjectContentEditor";
import {
  workspaceDrafts,
  topicDraftKey,
  type contentWorkspaceSearch,
} from "./contentWorkspaceData";

export function ContentWorkspace({
  projectId,
  search,
}: {
  projectId: string;
  search: z.infer<typeof contentWorkspaceSearch>;
}) {
  const navigate = useNavigate();
  const brain = useBrandBrain(projectId);
  const mode = search.mode ?? "page";
  const blog = mode === "article";
  const to = "/p/$projectId/content";
  const [topic, setTopic] = useState("");
  const [drafts, setDrafts] = useState<ReturnType<typeof workspaceDrafts>>([]);
  const [storageError, setStorageError] = useState(false);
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
  const keywords = useQuery({
    queryKey: ["articleKeywords", projectId],
    enabled: !search.page && !search.draft,
    queryFn: () =>
      getSavedKeywords({
        data: {
          projectId,
          page: 1,
          pageSize: 50,
          sort: "createdAt",
          order: "desc",
        },
      }),
  });
  useEffect(() => {
    try {
      setDrafts(workspaceDrafts(localStorage, projectId));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [projectId, search.draft, search.page]);
  const start = (title: string, keyword?: string, brief?: string) => {
    const topicKey = keyword && topicDraftKey(keyword);
    const existing = topicKey
      ? drafts.find(
          (draft) =>
            !draft.page &&
            topicDraftKey(draft.keyword || draft.title) === topicKey,
        )
      : undefined;
    void navigate({
      to,
      params: { projectId },
      search: {
        mode: existing?.mode ?? mode,
        draft: existing?.draft ?? (topicKey || crypto.randomUUID()),
        title: title.slice(0, 180),
        keyword,
        brief,
      },
    });
  };
  if (search.page || search.draft)
    return (
      <ProjectContentEditor
        key={`${projectId}:${search.page ?? search.draft}:${blog}`}
        projectId={projectId}
        targetPage={search.page}
        suggestedTitle={search.title}
        suggestedKeyword={search.keyword}
        suggestedBrief={search.brief}
        workflow={
          search.workflow && search.revision && search.planDate
            ? {
                id: search.workflow,
                revision: search.revision,
                createdAt: search.planDate,
              }
            : undefined
        }
        blog={blog}
        draftId={search.draft === "legacy" ? undefined : search.draft}
      />
    );
  return (
    <main
      className="h-full min-w-0 overflow-auto p-3 md:px-6 md:py-4"
      dir="rtl"
    >
      <div className="mx-auto max-w-6xl space-y-3">
        <ContentEditorHeader projectId={projectId} />
        <BrandBrain key={projectId} projectId={projectId} brain={brain} />
        <KeywordOpportunities projectId={projectId} />
        <nav
          aria-label="زیرمنوی محتوا"
          className="flex max-w-full gap-2 overflow-x-auto [&>a]:shrink-0 [&>a]:whitespace-nowrap sm:flex-wrap"
        >
          <a href="#new-content" className="btn btn-outline btn-sm">
            <FilePenLine size={15} aria-hidden="true" /> محتوای تازه
          </a>
          <a href="#existing-pages" className="btn btn-outline btn-sm">
            <Files size={15} aria-hidden="true" /> بهبود صفحات سایت
          </a>
          <a href="#previous-drafts" className="btn btn-outline btn-sm">
            <FolderOpen size={15} aria-hidden="true" /> پیش‌نویس‌های قبلی (
            {drafts.length.toLocaleString("fa-IR")})
          </a>
        </nav>
        <section
          id="new-content"
          className="scroll-mt-4 space-y-3 rounded-xl border border-base-300 bg-base-100 p-3 sm:p-4"
        >
          <fieldset className="space-y-2">
            <legend className="mb-1 text-lg font-bold">
              چه محتوایی می‌نویسید؟
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["article", "page"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-start focus-visible:outline-2 focus-visible:outline-primary ${mode === value ? "border-primary bg-primary/5" : "border-base-300 hover:bg-base-200/50"}`}
                  onClick={() =>
                    void navigate({
                      to,
                      params: { projectId },
                      search: { mode: value },
                    })
                  }
                >
                  <span className="rounded-lg bg-base-200 p-2 text-primary">
                    {value === "article" ? (
                      <BookOpen size={20} aria-hidden="true" />
                    ) : (
                      <PanelsTopLeft size={20} aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm">
                      {value === "article"
                        ? "مقالهٔ وبلاگ"
                        : "صفحهٔ خدمات، محصول یا مرجع"}
                    </strong>
                    <span className="block text-xs leading-5 text-base-content/70">
                      {value === "article"
                        ? "آموزش، مقایسه یا پاسخ به یک پرسش"
                        : "معرفی خدمت، محصول یا راهنمای مرجع"}
                    </span>
                  </span>
                  {mode === value && (
                    <Check
                      size={18}
                      className="shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}
            </div>
          </fieldset>
          <AutoTopic
            key={`${projectId}:${blog}`}
            projectId={projectId}
            blog={blog}
            onChoose={start}
          />
          <label htmlFor="manual-content-topic" className="block font-semibold">
            شروع با موضوع دلخواه
          </label>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              if (topic.trim()) start(topic.trim());
            }}
          >
            <input
              id="manual-content-topic"
              className="input input-bordered w-full min-w-0 sm:flex-1"
              aria-label="موضوع محتوای جدید"
              value={topic}
              maxLength={180}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="موضوع یا عنوان جدید"
            />
            <button className="btn btn-primary" disabled={!topic.trim()}>
              شروع پیش‌نویس تازه
            </button>
          </form>
          <details className="rounded-lg border border-base-300 bg-base-200/40 p-4">
            <summary className="cursor-pointer font-medium">
              فرصت‌های رقبا و کلمات کلیدی ذخیره‌شده
            </summary>
            <div className="mt-4 space-y-4">
              <KeywordGap
                projectId={projectId}
                onChoose={(phrase) => start(phrase, phrase)}
              />
              <section className="space-y-3 rounded-lg border border-base-300 bg-base-100 p-4">
                <h3 className="font-semibold">
                  نگارش از کلمات کلیدی ذخیره‌شده
                </h3>
                <p className="text-sm">
                  این کلمات نامزد بررسی‌اند؛ گپ نسبت به رقبا و نبود محتوای مشابه
                  هنوز تأیید نشده است. هنگام نگارش، شواهد و محتوای مشابه بررسی
                  می‌شوند.
                </p>
                {keywords.isLoading && <p>در حال دریافت کلمات کلیدی…</p>}
                {keywords.isError && (
                  <p role="alert">
                    دریافت کلمات ممکن نشد.{" "}
                    <button
                      className="btn btn-sm"
                      onClick={() => void keywords.refetch()}
                    >
                      تلاش مجدد
                    </button>
                  </p>
                )}
                {keywords.data && !keywords.data.rows.length && (
                  <p>
                    هنوز کلمه‌ای ذخیره نشده است. در بخش تحقیق کلمات کلیدی، موضوع
                    کسب‌وکار را جست‌وجو و کلمات موردنظر را ذخیره کنید؛ داشتن
                    صفحهٔ قبلی لازم نیست.{" "}
                    <Link
                      className="link link-primary"
                      to="/p/$projectId/keywords"
                      params={{ projectId }}
                      search={{}}
                    >
                      تحقیق کلمات کلیدی
                    </Link>
                  </p>
                )}
                <ul className="max-h-80 space-y-2 overflow-y-auto">
                  {keywords.data?.rows.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-base-200 p-3"
                    >
                      <span>
                        {row.keyword}
                        {row.searchVolume != null && (
                          <span className="ms-2 text-xs">
                            حجم جست‌وجو:{" "}
                            {row.searchVolume.toLocaleString("fa-IR")}
                          </span>
                        )}
                      </span>
                      <button
                        className="btn btn-sm"
                        onClick={() => start(row.keyword, row.keyword)}
                      >
                        بررسی و نگارش
                      </button>
                    </li>
                  ))}
                </ul>
                {(keywords.data?.totalCount ?? 0) > 50 && (
                  <p className="text-xs">
                    ۵۰ کلمهٔ اخیر نمایش داده می‌شود؛ برای دیدن سایر کلمات به
                    فهرست کلمات ذخیره‌شده بروید.
                  </p>
                )}
              </section>
            </div>
          </details>
        </section>
        <div id="existing-pages" className="scroll-mt-4">
          <WritingPagePicker projectId={projectId} />
        </div>
        <section
          id="previous-drafts"
          className="overflow-hidden rounded-xl border border-base-300 bg-base-100"
        >
          <header className="flex flex-wrap items-start justify-between gap-3 p-3 sm:p-4">
            <div className="space-y-2">
              <h2 className="text-lg font-bold sm:text-xl">
                پیش‌نویس‌های قبلی
              </h2>
              <p className="text-sm leading-6 text-base-content/75">
                از جایی که متوقف شدید ادامه دهید؛ پیش‌نویس را برای بازبینی و
                ویرایش باز کنید.
              </p>
            </div>
            <span className="badge badge-outline h-auto shrink-0 border-base-300 px-3 py-2 text-xs">
              {drafts.length.toLocaleString("fa-IR")} پیش‌نویس
            </span>
          </header>
          <div className="flex items-start gap-2 border-y border-base-300 bg-base-200/60 px-5 py-3 text-xs leading-6 text-base-content/75 sm:px-6">
            <HardDrive size={16} aria-hidden="true" className="mt-1 shrink-0" />
            <p>
              ذخیره‌شده در همین مرورگر؛ وضعیت انتشار در سایت از این فهرست مشخص
              نیست.
            </p>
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
              <p className="font-medium">
                پیش‌نویس قبلی در این مرورگر پیدا نشد.
              </p>
              <p className="text-sm text-base-content/75">
                با شروع نگارش، پیش‌نویس شما در این بخش قرار می‌گیرد.
              </p>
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
                    <span className="block break-words text-sm font-semibold leading-6">
                      {draft.title}
                    </span>
                    {draft.page ? (
                      <span
                        dir="ltr"
                        title={draft.page}
                        className="block truncate text-right text-xs leading-5 text-base-content/70"
                      >
                        {draft.page}
                      </span>
                    ) : (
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
              برای بررسی لینک‌های داخلیِ متن قدیمی، پیش‌نویس را باز کنید و
              «نگارش مجدد با بررسی لینک‌های داخلی» را بزنید.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
