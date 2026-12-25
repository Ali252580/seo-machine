import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useLocation } from "@tanstack/react-router";
import type { z } from "zod";
import {
  BookOpen,
  Check,
  FilePenLine,
  Files,
  FolderOpen,
  PanelsTopLeft,
  Search,
} from "lucide-react";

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
import { PreviousDrafts } from "./PreviousDrafts";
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
  const hash = useLocation({ select: (l) => l.hash });
  const view = [
    "existing-pages",
    "previous-drafts",
    "opportunities",
    "brand",
  ].includes(hash)
    ? hash
    : "new-content";
  const [drafts, setDrafts] = useState<ReturnType<typeof workspaceDrafts>>([]);
  const [storageError, setStorageError] = useState(false);
  const keywords = useQuery({
    queryKey: ["articleKeywords", projectId],
    enabled: !search.page && !search.draft && view === "opportunities",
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
      <div className="mx-auto max-w-7xl space-y-4">
        <ContentEditorHeader projectId={projectId} />
        <nav
          aria-label="زیرمنوی محتوا"
          className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-1 rounded-2xl bg-base-200 p-1.5"
        >
          {(
            [
              ["new-content", "محتوای تازه", FilePenLine],
              ["existing-pages", "بهبود صفحات", Files],
              [
                "previous-drafts",
                "پیش‌نویس‌ها (" + drafts.length.toLocaleString("fa") + ")",
                FolderOpen,
              ],
              ["opportunities", "فرصت‌های نگارش", Search],
              ["brand", "اطلاعات و لحن برند", BookOpen],
            ] as const
          ).map(([id, label, Icon]) => (
            <Link
              key={id}
              to={to}
              params={{ projectId }}
              search={{ mode }}
              hash={id}
              hashScrollIntoView={false}
              aria-current={view === id ? "page" : undefined}
              className={
                "inline-flex gap-1.5 items-center justify-center rounded-xl text-xs sm:text-sm px-1 py-3 last:col-span-2 sm:last:col-span-1 " +
                (view === id
                  ? "bg-base-100 shadow-sm text-primary font-bold"
                  : "hover:bg-base-100/70")
              }
            >
              <Icon size={16} aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <div id="brand" hidden={view !== "brand"}>
          <BrandBrain key={projectId} projectId={projectId} brain={brain} />
        </div>
        <section
          id="new-content"
          hidden={view !== "new-content"}
          className="scroll-mt-4 space-y-3 rounded-xl border border-base-300 bg-base-100 p-3 sm:p-4"
        >
          <fieldset className="space-y-2">
            <legend className="mb-1 text-lg font-bold">
              چه محتوایی می‌نویسید؟
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {(["article", "page"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  className={`flex min-w-0 flex-col sm:flex-row items-center gap-2 rounded-xl border px-1 sm:px-3 py-2 text-start focus-visible:outline-2 focus-visible:outline-primary ${mode === value ? "border-primary bg-primary/5" : "border-base-300 hover:bg-base-200/50"}`}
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
                    <strong className="block text-center sm:text-start text-xs sm:text-sm">
                      {value === "article"
                        ? "مقالهٔ وبلاگ"
                        : "صفحهٔ خدمات، محصول یا مرجع"}
                    </strong>
                    <span className="hidden sm:block text-xs leading-5 text-base-content/70">
                      {value === "article"
                        ? "آموزش، مقایسه یا پاسخ به یک پرسش"
                        : "معرفی خدمت، محصول یا راهنمای مرجع"}
                    </span>
                  </span>
                  {mode === value && (
                    <Check
                      size={18}
                      className="hidden sm:block shrink-0 text-primary"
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
            onManual={(title) => start(title)}
          />
        </section>
        {view === "opportunities" && (
          <section id="opportunities" className="space-y-4">
            <KeywordOpportunities projectId={projectId} />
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
                  با انتخاب هر کلمه، پیش‌نویس مرتبط باز می‌شود.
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
                    کلمه‌ای ذخیره نشده است.{" "}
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
                    ۵۰ کلمهٔ اخیر. فهرست کامل در «کلمات ذخیره‌شده» است.
                  </p>
                )}
              </section>
            </div>
          </section>
        )}
        {view === "existing-pages" && (
          <div id="existing-pages" className="scroll-mt-4">
            <WritingPagePicker projectId={projectId} />
          </div>
        )}
        <div hidden={view !== "previous-drafts"}>
          <PreviousDrafts
            projectId={projectId}
            drafts={drafts}
            storageError={storageError}
          />
        </div>
      </div>
    </main>
  );
}
